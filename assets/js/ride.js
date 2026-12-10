/*
 * The ride: the map that stays on screen, the bike that follows the scroll,
 * the light of the day and the rain.
 *
 * What goes where
 *   index.md                     the text. Each <section class="stop" data-stop="KEY"> is one stop.
 *   assets/data/route.json       where each stop is, the way there, what the map frames, the light.
 *   assets/data/story_data.json  the numbers (blocks marked "placeholder": true are stand-ins).
 *   assets/js/charts.js          the chart of each stop (<div class="chart" data-chart="NAME">).
 *
 * How scrolling drives the page
 *   - While a stop's section travels from the bottom of the screen to the reading line, the bike
 *     rides from the previous stop to this one and the map glides to the stop's view.
 *   - When the section crosses the reading line the stop becomes active: the light changes and
 *     the map takes the look called MAP_STATES[KEY] below.
 *   - Inside a stop, any element with data-map="KEY-ARG" (for example data-map="flow-evening")
 *     switches the map when it crosses the reading line.
 *   Everything is computed from the scroll position, so it is the same forwards and backwards.
 *
 * Reduced motion (the system setting, or ?motion=reduce in the address): the bike and the map
 * jump from stop to stop, nothing pulses and it does not rain.
 */
(function () {
  "use strict";

  const BASE = window.SITE_BASEURL || "";
  const SEQUENTIAL = ["#cce3fd", "#84b9f3", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"]; // one hue, light to dark
  const MOBILE = window.matchMedia("(max-width: 899px)");
  const MOTION = window.matchMedia("(prefers-reduced-motion: reduce)");
  const FORCE_REDUCED = /[?&]motion=reduce\b/.test(window.location.search);
  let reduced = FORCE_REDUCED || MOTION.matches;
  document.documentElement.classList.toggle("reduced", reduced);

  const stage = document.querySelector("[data-ride-stage]");
  if (!stage || !window.d3) {
    if (stage) fail("The map could not be loaded (the d3 library is missing).");
    return;
  }
  const d3 = window.d3;
  const tipEl = document.querySelector("[data-ride-tip]");
  const legendEl = stage.querySelector("[data-ride-legend]");
  const timeEl = stage.querySelector("[data-ride-time]");
  const placeEl = stage.querySelector("[data-ride-place]");
  const kmEl = stage.querySelector("[data-ride-km]");
  const navEl = stage.querySelector("[data-ride-nav]");

  function fail(message) {
    const p = document.createElement("p");
    p.className = "map-error";
    p.textContent = message;
    stage.appendChild(p);
  }

  const json = (file) => d3.json(`${BASE}/assets/data/${file}`);
  const routeRequest = stage.dataset.rideRoute ? d3.json(stage.dataset.rideRoute) : json("route.json");
  const storyExtras = stage.dataset.rideData ? d3.json(stage.dataset.rideData) : null;
  Promise.all([json("community_areas.geojson"), routeRequest, json("story_data.json"), json("stations.json"), storyExtras])
    .then(([geo, route, data, stations, extras]) => start(geo, route, { ...data, ...extras }, stations))
    .catch((err) => {
      console.error("Could not start the ride", err);
      fail("The map could not be loaded.");
    });

  // ---------------------------------------------------------------- small helpers

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const cssVar = (name) => getComputedStyle(document.body).getPropertyValue(name).trim();
  const fmt = {
    pct: (v) => (v < 0.005 ? "<1%" : `${Math.round(v * 100)}%`),
    pct1: (v) => `${(v * 100).toFixed(1)}%`,
    usd: (v) => `$${Math.round(v / 1000)}k`,
    int: d3.format(","),
    clock: (minutes) => {
      const m = Math.round(minutes);
      return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    },
  };
  const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const tip = {
    show(html, event) {
      tipEl.innerHTML = html;
      tipEl.classList.add("is-on");
      const pad = 14;
      const r = tipEl.getBoundingClientRect();
      let x = event.clientX + pad;
      let y = event.clientY + pad;
      if (x + r.width > window.innerWidth - 8) x = event.clientX - r.width - pad;
      if (y + r.height > window.innerHeight - 8) y = event.clientY - r.height - pad;
      tipEl.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
    },
    hide() { tipEl.classList.remove("is-on"); },
  };

  // ---------------------------------------------------------------- start

  function start(geo, route, data, stationRows) {
    const areaData = new Map(data.areas.map((a) => [a.id, a]));
    const areas = new Map(); // id -> { id, name, feature, data, centroid }
    const projection = d3.geoMercator().fitSize([1000, 1000], geo);
    const path = d3.geoPath(projection);
    geo.features.forEach((f) => {
      const id = +f.properties.area_id;
      const d = areaData.get(id) || null;
      areas.set(id, {
        id, feature: f, data: d,
        name: d ? d.name : f.properties.area_name,
        hasTrips: !!d,
        centroid: path.centroid(f),
        bounds: path.bounds(f),
      });
    });
    const displayName = (id) => (id === 32 ? "The Loop" : areas.get(id) ? areas.get(id).name : "");
    const stations = stationRows.map(([lon, lat, areaId, name]) => ({ lon, lat, areaId, name, xy: projection([lon, lat]) }));

    // one kilometre in map units, at the latitude of the Loop
    const ref = [-87.63, 41.88];
    const unitsPerKm = Math.abs(projection([ref[0] + 1 / (111.32 * Math.cos((ref[1] * Math.PI) / 180)), ref[1]])[0] - projection(ref)[0]);

    // ---------------------------------------------------------------- drawing

    const svg = d3.select(stage).select("svg.map");
    const cam = svg.append("g").attr("class", "cam");
    const areaSel = cam.append("g").selectAll("path")
      .data(Array.from(areas.values()))
      .join("path")
      .attr("class", (d) => `area ${d.hasTrips ? "has-trips" : "no-trips"}`)
      .attr("d", (d) => path(d.feature));
    const stationPath = cam.append("path").attr("class", "stations")
      .attr("d", stations.map((s) => `M${s.xy[0].toFixed(2)},${s.xy[1].toFixed(2)}l0.001,0`).join(""));
    const dockRadius = cam.append("circle").attr("class", "dock-radius dock-layer");
    const ghost = cam.append("path").attr("class", "route-ghost");
    const done = cam.append("path").attr("class", "route-done");

    const overlay = svg.append("g").attr("class", "overlay");
    const dockLayer = overlay.append("g").attr("class", "dock-layer");
    const stopDots = overlay.append("g");
    const labelLayer = overlay.append("g");
    const bike = overlay.append("g").attr("class", "bike");
    bike.append("circle").attr("class", "bike__halo").attr("r", 13);
    bike.append("circle").attr("class", "bike__dot").attr("r", 6.5);

    // ---------------------------------------------------------------- the route

    // Each leg (previous stop -> ride points -> this stop) is a smooth curve. We measure it once
    // and keep points every ~0.6 map units, with the kilometres ridden and the area underneath.
    const samples = [];
    const stopSample = []; // index in samples where each route stop sits
    (function buildRoute() {
      const line = d3.line().curve(d3.curveCatmullRom.alpha(0.5));
      const probe = cam.append("path").attr("fill", "none").attr("stroke", "none");
      let km = 0;
      let lastLL = null;
      let lastArea = null;
      const push = (x, y) => {
        const ll = projection.invert([x, y]);
        if (lastLL) km += d3.geoDistance(lastLL, ll) * 6371;
        lastLL = ll;
        let areaId = null;
        if (lastArea != null && d3.geoContains(areas.get(lastArea).feature, ll)) areaId = lastArea;
        else for (const a of areas.values()) if (d3.geoContains(a.feature, ll)) { areaId = a.id; break; }
        if (areaId == null) areaId = lastArea; // on the shoreline, just outside the simplified boundary
        lastArea = areaId;
        samples.push({ x, y, km, areaId });
      };
      route.stops.forEach((stop, i) => {
        const at = projection(stop.at);
        if (i === 0) { push(at[0], at[1]); stopSample.push(0); return; }
        const pts = [projection(route.stops[i - 1].at), ...(stop.ride || []).map((p) => projection(p)), at];
        probe.attr("d", line(pts));
        const node = probe.node();
        const total = node.getTotalLength();
        const n = Math.max(2, Math.ceil(total / 0.6));
        for (let j = 1; j <= n; j++) {
          const p = node.getPointAtLength((total * j) / n);
          push(p.x, p.y);
        }
        stopSample.push(samples.length - 1);
      });
      probe.remove();
      ghost.attr("d", "M" + samples.map((s) => `${s.x.toFixed(2)},${s.y.toFixed(2)}`).join("L"));
    })();
    const totalKm = samples[samples.length - 1].km;

    function pointAt(pos) { // pos: fractional index into samples
      const i = clamp(Math.floor(pos), 0, samples.length - 1);
      const j = Math.min(samples.length - 1, i + 1);
      const t = pos - i;
      const a = samples[i], b = samples[j];
      return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), km: lerp(a.km, b.km, t), areaId: (t > 0.5 ? b : a).areaId, i };
    }

    // ---------------------------------------------------------------- stops in the page

    const stops = []; // route stops that have a section in the page, in route order
    route.stops.forEach((stop, routeIndex) => {
      const el = document.querySelector(`.stop[data-stop="${stop.key}"]`);
      if (!el) { console.warn(`route.json has a stop "${stop.key}" but index.md has no section with data-stop="${stop.key}".`); return; }
      if (!el.id) el.id = stop.key;
      const [h, m] = stop.time.split(":").map(Number);
      stops.push({ ...stop, el, routeIndex, pos: stopSample[routeIndex], minutes: h * 60 + m, subs: Array.from(el.querySelectorAll("[data-map]")) });
    });
    document.querySelectorAll(".stop[data-stop]").forEach((el) => {
      if (!route.stops.some((s) => s.key === el.dataset.stop)) console.warn(`index.md has a stop "${el.dataset.stop}" that is not in route.json.`);
    });
    if (!stops.length) { fail("No stops found."); return; }

    stops.forEach((s, i) => {
      // "07:30 · Lincoln Park" above each stop, from route.json
      const when = document.createElement("p");
      when.className = "stop__when";
      when.textContent = `${s.time} · ${s.place}`;
      s.el.insertBefore(when, s.el.firstChild);
      const a = document.createElement("a");
      a.href = `#${s.el.id}`;
      a.innerHTML = `<span>${escapeHtml(s.time)} · ${escapeHtml(s.place)}</span>`;
      a.setAttribute("aria-label", `${i === 0 ? "Start" : i === stops.length - 1 ? "End" : "Stop " + i}: ${s.time}, ${s.place}`);
      navEl.appendChild(a);
      s.nav = a;
    });
    const dotSel = stopDots.selectAll("circle").data(stops).join("circle").attr("class", "stop-dot").attr("r", 4);

    // ---------------------------------------------------------------- the stop-7 illustration

    const dock = (function () {
      const cfg = route.dock || {};
      const full = stations.find((s) => s.name === cfg.station);
      if (!full) return null;
      const radius = cfg.radiusMeters || 500;
      const near = stations.filter((s) => s !== full && d3.geoDistance([s.lon, s.lat], [full.lon, full.lat]) * 6371000 <= radius);
      dockRadius.attr("cx", full.xy[0]).attr("cy", full.xy[1]).attr("r", (radius / 1000) * unitsPerKm);
      const nearSel = dockLayer.selectAll("circle").data(near).join("circle").attr("class", "dock-near").attr("r", 6.5);
      const fullSel = dockLayer.append("rect").attr("class", "dock-full").attr("width", 28).attr("height", 28).attr("rx", 6);
      return { full, near, radius, nearSel, fullSel };
    })();

    // ---------------------------------------------------------------- map looks, one per stop

    const seq = d3.interpolateRgbBasis(SEQUENTIAL);
    const groupNames = data.groupNames || {};
    const groupName = (g) => groupNames[g] || `Group ${g}`;
    const ids = (list) => new Set((list || []).map(Number));

    /*
     * Each look returns what the map should show:
     *   fill(id)     a color for the area, or null for the default (filled if it has trips, empty if not)
     *   labels       [{ id | at: [lon, lat], text, value }]  names written on the map, most important first
     *   outline      [ids] drawn with a dark border
     *   stations     true to show the station dots
     *   legend       HTML for the bottom-left corner
     *   tip(id)      extra line in the tooltip of an area
     */
    const stopsByKey = new Map(stops.map((stop) => [stop.key, stop]));
    const focusAreas = (key, fallback) => stopsByKey.get(key)?.highlight || fallback;
    const defaultGroup = stopsByKey.get("groups")?.group || "A";
    const stationFocus = (key, fallback) => {
      const ids = focusAreas(key, fallback);
      return { stations: true, outline: ids, labels: ids.map((id) => ({ id })), legend: "" };
    };

    const MAP_STATES = {
      hero: () => ({ stations: false, legend: "" }),

      unlock: () => ({
        stations: true,
        labels: focusAreas("unlock", [7]).map((id) => ({ id })),
        legend: `<div class="legend-items">
          <span class="legend-item"><span class="legend-swatch is-land"></span>${data.trips.areasWithTrips} areas with trips</span>
          <span class="legend-item"><span class="legend-swatch is-empty"></span>${data.trips.areasTotal - data.trips.areasWithTrips} without</span>
          <span class="legend-item"><span class="legend-swatch is-dot"></span>station</span></div>`,
      }),

      rhythms: (arg, params) => {
        const series = data.rhythm.areas;
        const hour = params && params.hour != null ? params.hour : 104; // Friday 08:00
        const land = cssVar("--land");
        const tint = (v) => d3.interpolateRgb(land, cssVar(v >= 0 ? "--blue" : "--orange"))(clamp(Math.abs(v) / 0.5, 0, 1));
        return {
          stations: false,
          fill: (id) => (series[id] ? tint(series[id][hour]) : null),
          labels: Object.keys(series).map((id) => ({ id: +id })),
          legend: `<div class="legend-items">
            <span class="legend-item"><span class="legend-swatch is-blue"></span>more bikes arriving</span>
            <span class="legend-item"><span class="legend-swatch is-orange"></span>more bikes leaving</span></div>
            ${data.rhythm.placeholder ? '<p class="legend-note">Placeholder curves, not our results yet.</p>' : ""}`,
        };
      },

      flow: (arg, params) => {
        const win = arg || "morning";
        const year = params && params.year && params.year !== "all" ? String(params.year) : null;
        const w = data.flow.windows[win];
        const byYear = (data.flow.byYear || {})[win] || {};
        const share = year ? byYear[year] : w && w.share;
        const title = `Long-run share · ${w ? w.label.toLowerCase() : win}${year ? `, ${year}` : ""}`;
        if (!share) {
          return { stations: false, legend: `<div class="legend-title">${title}</div><p class="legend-note">Not exported from the notebook yet.</p>` };
        }
        const top = Object.entries(share).sort((a, b) => b[1] - a[1]);
        const max = 0.45;
        const missing = data.trips.areasWithTrips - top.length;
        return {
          stations: false,
          fill: (id) => (share[id] != null ? seq(clamp(share[id] / max, 0, 1)) : null),
          labels: top.slice(0, 4).map(([id, v]) => ({ id: +id, value: fmt.pct(v) })),
          tip: (id) => (share[id] != null ? `${fmt.pct1(share[id])} of bikes in the long run` : areas.get(id).hasTrips ? "Share not exported yet" : null),
          legend: `<div class="legend-title">${title}</div>
            <div class="legend-ramp" style="background:linear-gradient(to right, ${d3.range(0, 1.01, 0.1).map(seq).join(",")})"></div>
            <div class="legend-ticks"><span>0%</span><span>45% of bikes</span></div>
            ${missing > 0 ? `<p class="legend-note">Shown for the ${top.length} areas we have exported; ${missing} more to come.</p>` : ""}`,
        };
      },

      groups: (arg) => {
        const g = arg || defaultGroup;
        const members = data.areas.filter((a) => a.group === g);
        const priority = [32, 7, 29, 3, 24, 28, 27, 41, 6, 8];
        const rank = (a) => { const i = priority.indexOf(a.id); return i < 0 ? 99 : i; };
        return {
          stations: false,
          fill: (id) => (areaData.get(id) && areaData.get(id).group === g ? cssVar("--blue") : null),
          labels: members.slice().sort((a, b) => rank(a) - rank(b) || b.population - a.population).map((a) => ({ id: a.id })),
          tip: (id) => (areaData.get(id) ? groupName(areaData.get(id).group) : null),
          legend: `<div class="legend-items"><span class="legend-item"><span class="legend-swatch is-blue"></span><strong>${groupName(g)}</strong>&nbsp;· ${members.length} areas</span></div>`,
        };
      },

      income: () => {
        const max = d3.max(data.areas, (a) => a.income);
        return {
          stations: false,
          fill: (id) => (areaData.get(id) ? seq(clamp(areaData.get(id).income / 120000, 0, 1)) : null),
          labels: focusAreas("income", [32, 28, 27]).map((id) => ({ id, value: fmt.usd(areaData.get(id).income) })),
          tip: (id) => (areaData.get(id) ? `${fmt.usd(areaData.get(id).income)} household income · ${fmt.int(areaData.get(id).population)} residents` : null),
          legend: `<div class="legend-title">Household income</div>
            <div class="legend-ramp" style="background:linear-gradient(to right, ${d3.range(0, 1.01, 0.1).map(seq).join(",")})"></div>
            <div class="legend-ticks"><span>$0</span><span>$${Math.ceil(max / 20000) * 20}k</span></div>`,
        };
      },

      trips: () => stationFocus("trips", [41]),

      rain: () => stationFocus("rain", [33]),

      stations: () => ({
        stations: true,
        dock: true,
        labels: dock ? [{ at: [dock.full.lon, dock.full.lat], text: "Full dock", dy: -30 }] : [],
        legend: dock ? `<div class="legend-items">
          <span class="legend-item"><span class="legend-swatch is-dock"></span>the full dock</span>
          <span class="legend-item"><span class="legend-swatch is-blue" style="border-radius:50%"></span>${dock.near.length} stations within ${dock.radius} m</span></div>
          <p class="legend-note">An illustration: the stations are real, the full dock is part of the story.</p>` : "",
      }),

      lockup: () => ({ stations: true, legend: "" }),
    };

    let look = {};          // what the map currently shows
    let lookKey = "";       // e.g. "flow-evening"
    let lookParams = null;
    let labels = [];        // [{ x, y (map units), text, value, el, dy }]

    function applyLook(key, params) {
      const [base, ...rest] = key.split("-");
      const arg = rest.join("-") || null;
      const stop = stops.find((s) => s.key === base);
      let next;
      if (MAP_STATES[base]) next = MAP_STATES[base](arg, params) || {};
      else {
        // a stop added by a teammate with no look of its own: highlight what route.json asks for
        const hi = ids(stop && stop.highlight);
        next = { stations: true, fill: (id) => (hi.has(id) ? cssVar("--blue") : null), labels: Array.from(hi).map((id) => ({ id })) };
      }
      look = next;
      lookKey = key;
      lookParams = params || null;
      svg.attr("data-state", base);
      const outline = ids(next.outline);
      areaSel
        .style("fill", (d) => (next.fill ? next.fill(d.id) : null) || null)
        .classed("is-outlined", (d) => outline.has(d.id));
      areaSel.filter((d) => outline.has(d.id)).raise();
      stationPath.style("opacity", next.stations ? cssVar("--station-opacity") : 0);
      dockRadius.classed("is-on", !!next.dock);
      dockLayer.classed("is-on", !!next.dock);
      if (legendEl.dataset.html !== (next.legend || "")) {
        legendEl.dataset.html = next.legend || "";
        legendEl.innerHTML = next.legend || "";
      }
      labels = (next.labels || []).map((l) => {
        const xy = l.at ? projection(l.at) : areas.get(l.id).centroid;
        return { x: xy[0], y: xy[1], text: l.text || displayName(l.id), value: l.value || "", dy: l.dy || 0 };
      });
      const sel = labelLayer.selectAll("text").data(labels).join("text").attr("class", "map-label");
      sel.each(function (d) {
        const t = d3.select(this);
        t.text(d.text);
        if (d.value) t.append("tspan").attr("class", "value").text(` ${d.value}`);
        d.el = this;
        d.w = (d.text.length + (d.value ? d.value.length + 1 : 0)) * 6.9 + 8;
      });
      drawFrame(true);
      listeners.forEach((fn) => fn(key, lookParams));
    }

    // tooltips on the map
    areaSel
      .on("pointermove", (event, d) => {
        const extra = look.tip ? look.tip(d.id) : null;
        const none = d.hasTrips ? "" : "No trips in our data";
        tip.show(`<strong>${escapeHtml(displayName(d.id))}</strong>${extra || none ? `<br>${escapeHtml(extra || none)}` : ""}`, event);
      })
      .on("pointerleave", tip.hide);

    // ---------------------------------------------------------------- camera

    let size = { w: 1, h: 1 };
    let views = [];        // per stop: [cx, cy, width in map units]
    let heroView = null;
    let zooms = new Map();
    let camNow = { k: 1, tx: 0, ty: 0 };

    function pads() {
      return MOBILE.matches ? { t: 50, r: 14, b: 34, l: 14 } : { t: 88, r: 52, b: 78, l: 32 };
    }
    function viewOf(v) {
      let b;
      if (v && v.areas) {
        const bs = v.areas.map((id) => areas.get(+id)).filter(Boolean).map((a) => a.bounds);
        b = [[d3.min(bs, (x) => x[0][0]), d3.min(bs, (x) => x[0][1])], [d3.max(bs, (x) => x[1][0]), d3.max(bs, (x) => x[1][1])]];
      } else if (v && v.center) {
        const c = projection(v.center);
        const half = ((v.km || 2) * unitsPerKm) / 2;
        b = [[c[0] - half, c[1] - half], [c[0] + half, c[1] + half]];
      } else b = path.bounds(geo);
      const p = pads();
      const availW = Math.max(40, size.w - p.l - p.r);
      const availH = Math.max(40, size.h - p.t - p.b);
      const margin = v && v.center ? 1 : 1.08;
      const bw = (b[1][0] - b[0][0]) * margin;
      const bh = (b[1][1] - b[0][1]) * margin;
      return [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2, Math.max(bw, (bh * availW) / availH)];
    }
    function cameraFor(view) {
      const p = pads();
      const availW = Math.max(40, size.w - p.l - p.r);
      const availH = Math.max(40, size.h - p.t - p.b);
      const k = availW / view[2];
      return { k, tx: p.l + availW / 2 - view[0] * k, ty: p.t + availH / 2 - view[1] * k };
    }
    function measure() {
      const r = stage.getBoundingClientRect();
      size = { w: r.width, h: r.height };
      heroView = viewOf("city");
      views = stops.map((s) => viewOf(s.view));
      zooms = new Map();
    }
    function zoomBetween(i, j) { // i, j: stop indexes, -1 = before the first stop
      const key = `${i}>${j}`;
      if (!zooms.has(key)) zooms.set(key, d3.interpolateZoom(i < 0 ? heroView : views[i], j < 0 ? heroView : views[j]));
      return zooms.get(key);
    }

    // ---------------------------------------------------------------- one frame

    let frame = { pos: 0, view: null, minutes: 0 };

    function drawFrame(force) {
      if (!frame.view) return;
      const c = cameraFor(frame.view);
      camNow = c;
      cam.attr("transform", `translate(${c.tx},${c.ty}) scale(${c.k})`);
      const sx = (x) => x * c.k + c.tx;
      const sy = (y) => y * c.k + c.ty;

      // the part of the route already ridden
      const p = pointAt(frame.pos);
      let d = "";
      const step = c.k > 3 ? 1 : c.k > 1.5 ? 2 : 4; // fewer points when zoomed out
      for (let i = 0; i <= p.i; i += step) d += `${i ? "L" : "M"}${samples[i].x.toFixed(1)},${samples[i].y.toFixed(1)}`;
      d += `${d ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      if (p.i === 0 && frame.pos === 0) d += "l0.001,0";
      done.attr("d", d);

      bike.attr("transform", `translate(${sx(p.x)},${sy(p.y)})`);
      dotSel
        .attr("cx", (s) => sx(samples[s.pos].x)).attr("cy", (s) => sy(samples[s.pos].y))
        .classed("is-passed", (s) => s.pos <= frame.pos + 0.01);
      if (dock) {
        dock.nearSel.attr("cx", (s) => sx(s.xy[0])).attr("cy", (s) => sy(s.xy[1]));
        dock.fullSel.attr("x", sx(dock.full.xy[0]) - 14).attr("y", sy(dock.full.xy[1]) - 14);
      }

      // labels: most important first, skip the ones that would overlap or leave the map
      const bikeBox = { x0: sx(p.x) - 13, x1: sx(p.x) + 13, y0: sy(p.y) - 13, y1: sy(p.y) + 13 };
      const hits = (a, b) => !(a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1);
      const placed = [bikeBox];
      labels.forEach((l) => {
        const ax = sx(l.x);
        // keep a name on the map when its area is only partly in view
        const x = ax > 0 && ax < size.w ? clamp(ax, l.w / 2 + 6, size.w - l.w / 2 - 6) : ax;
        let y = sy(l.y) + l.dy;
        let box = { x0: x - l.w / 2, x1: x + l.w / 2, y0: y - 9, y1: y + 9 };
        if (hits(box, bikeBox)) { // the bike is parked on the name: write it just underneath
          y = bikeBox.y1 + 12;
          box = { x0: box.x0, x1: box.x1, y0: y - 9, y1: y + 9 };
        }
        const inside = box.x0 > 4 && box.x1 < size.w - 4 && box.y0 > 4 && box.y1 < size.h - 4;
        const free = placed.every((b) => !hits(box, b));
        const show = inside && free;
        if (show) placed.push(box);
        l.el.setAttribute("x", x.toFixed(1));
        l.el.setAttribute("y", (y + 4).toFixed(1));
        l.el.style.opacity = show ? 1 : 0;
      });

      // the bike computer
      timeEl.textContent = `${route.day || ""} ${fmt.clock(frame.minutes)}`.trim();
      placeEl.textContent = displayName(p.areaId) || stops[0].place;
      kmEl.textContent = `${p.km.toFixed(1)} km`;
    }

    // ---------------------------------------------------------------- scroll

    let active = -2;
    let scrollKey = "";
    const listeners = [];
    const activeListeners = [];
    const ease = d3.easeSinInOut;

    function readingLine() {
      const vh = window.innerHeight;
      if (!MOBILE.matches) return vh * 0.62;
      const sh = stage.getBoundingClientRect().height;
      return sh + (vh - sh) * 0.55;
    }

    function update() {
      const vh = window.innerHeight;
      const line = readingLine();
      let act = -1;
      let entering = -1;
      const tops = stops.map((s) => s.el.getBoundingClientRect().top);
      tops.forEach((t, i) => { if (t <= line) act = i; if (t < vh) entering = i; });

      let p = entering < 0 ? 0 : clamp((vh - tops[entering]) / (vh - line), 0, 1);
      if (reduced) p = p >= 1 ? 1 : 0;
      const e = ease(p);
      const from = Math.max(0, entering - 1);
      const to = Math.max(0, entering);
      frame = {
        pos: lerp(stops[from].pos, stops[to].pos, e),
        minutes: lerp(stops[from].minutes, stops[to].minutes, e),
        view: entering < 0 ? heroView : zoomBetween(entering - 1, entering)(e),
      };

      // which look: the stop's own, or the last data-map element that crossed the reading line
      let key = act < 0 ? "hero" : stops[act].key;
      if (act >= 0) stops[act].subs.forEach((el) => { if (el.getBoundingClientRect().top <= line) key = el.dataset.map; });

      if (act !== active) {
        active = act;
        document.body.dataset.light = act < 0 ? stops[0].light : stops[act].light;
        stops.forEach((s, i) => {
          s.nav.classList.toggle("is-passed", i < act);
          s.nav.classList.toggle("is-current", i === act);
          if (i === act) s.nav.setAttribute("aria-current", "step"); else s.nav.removeAttribute("aria-current");
          s.el.classList.toggle("is-active", i === act);
        });
        activeListeners.forEach((fn) => fn(act < 0 ? null : stops[act].key));
        rain.toggle(document.body.dataset.light === "rain");
        // colors come from the light, so wait for the new light before painting
        scrollKey = "";
      }
      if (key !== scrollKey) {
        scrollKey = key;
        applyLook(key, null);
      } else drawFrame();
    }

    // Scroll events arrive at most once per frame, so the page is updated right away:
    // nothing to catch up with if the browser is slow to give us an animation frame.
    const requestUpdate = update;
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", () => { measure(); requestUpdate(); });
    if (window.ResizeObserver) new ResizeObserver(() => { measure(); requestUpdate(); }).observe(stage);
    MOTION.addEventListener("change", (ev) => {
      reduced = FORCE_REDUCED || ev.matches;
      document.documentElement.classList.toggle("reduced", reduced);
      rain.toggle(document.body.dataset.light === "rain");
      requestUpdate();
    });

    // ---------------------------------------------------------------- rain

    const rain = (function () {
      const canvas = document.querySelector("[data-ride-rain]");
      const ctx = canvas && canvas.getContext("2d");
      let drops = [];
      let running = false;
      let raf = 0;
      let last = 0;
      function resize() {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = window.innerWidth * dpr;
        canvas.height = window.innerHeight * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const n = Math.round((window.innerWidth * window.innerHeight) / 9000);
        drops = d3.range(n).map(() => ({
          x: Math.random() * (window.innerWidth + 200) - 100, y: Math.random() * window.innerHeight,
          len: 10 + Math.random() * 16, speed: 520 + Math.random() * 380, a: 0.1 + Math.random() * 0.2,
        }));
      }
      function tick(now) {
        if (!running) return;
        const dt = Math.min(0.05, (now - last) / 1000 || 0);
        last = now;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        ctx.lineWidth = 1;
        ctx.lineCap = "round";
        const ink = cssVar("--ink") || "#161c28";
        ctx.strokeStyle = ink;
        drops.forEach((d) => {
          d.y += d.speed * dt;
          d.x -= d.speed * dt * 0.18;
          if (d.y > window.innerHeight + 20) { d.y = -20; d.x = Math.random() * (window.innerWidth + 200) - 100; }
          ctx.globalAlpha = d.a;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - d.len * 0.18, d.y + d.len);
          ctx.stroke();
        });
        raf = requestAnimationFrame(tick);
      }
      function toggle(on) {
        if (!ctx) return;
        const want = on && !reduced && !document.hidden;
        if (want === running) return;
        running = want;
        cancelAnimationFrame(raf);
        if (running) { resize(); last = performance.now(); raf = requestAnimationFrame(tick); }
        else setTimeout(() => { if (!running) ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); }, 1300);
      }
      window.addEventListener("resize", () => { if (running) resize(); });
      document.addEventListener("visibilitychange", () => toggle(document.body.dataset.light === "rain"));
      return { toggle };
    })();

    // ---------------------------------------------------------------- what the charts can use

    const api = {
      d3, data, route, geo, areas, areaData, stations, samples, stops, totalKm, dock, defaultGroup,
      fmt, tip, escapeHtml, displayName, groupName, cssVar,
      isReduced: () => reduced,
      isMobile: () => MOBILE.matches,
      /** Change the look of the map from a chart control. Ignored unless that stop is on screen. */
      setLook(key, params) {
        if (key.split("-")[0] !== scrollKey.split("-")[0]) return;
        applyLook(key, params || null);
      },
      /** fn(key, params) every time the map changes look. */
      onLook(fn) { listeners.push(fn); },
      /** fn(stopKey or null) every time another stop becomes the active one. */
      onActive(fn) { activeListeners.push(fn); },
      current: () => ({ key: lookKey, params: lookParams, stop: active < 0 ? null : stops[active].key }),
    };
    window.Ride = api;

    measure();
    document.querySelectorAll("[data-chart]").forEach((el) => {
      const make = (window.RideCharts || {})[el.dataset.chart];
      if (!make) { console.warn(`No chart called "${el.dataset.chart}" in charts.js.`); return; }
      try { make(el, api); } catch (err) { console.error(`Chart "${el.dataset.chart}" failed`, err); }
    });
    // charts change the height of the page, so measure again once they are in
    update();
    if (window.location.hash) {
      const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (target) target.scrollIntoView();
    }
    requestUpdate();
  }
})();
