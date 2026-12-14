/*
 * The ride: the map that stays on screen, the bike that follows the scroll,
 * the light of the day and the rain.
 *
 * What goes where
 *   index.md                     the text. Each <section class="stop" data-stop="KEY"> is one stop.
 *   assets/data/route.json       where each stop is, the way there, what the map frames, the light.
 *   assets/data/story_data.json  the exported notebook results.
 *   assets/js/charts.js          the chart of each stop (<div class="chart" data-chart="NAME">).
 *
 * How scrolling drives the page
 *   - Every leg uses the same scroll distance before the next stop reaches the reading line.
 *     The bike and camera move together, then hold their positions while you read.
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
  const mobileMenu = stage.querySelector("[data-ride-mobile-nav]");
  const mobileLinks = mobileMenu.querySelector("[data-ride-mobile-links]");

  function fail(message) {
    const p = document.createElement("p");
    p.className = "map-error";
    p.textContent = message;
    stage.appendChild(p);
  }

  const json = (file) => d3.json(`${BASE}/assets/data/${file}`);
  Promise.all([json("community_areas.geojson"), json("route.json"), json("story_data.json"), json("stations.json")])
    .then(([geo, route, data, stations]) => start(geo, route, data, stations))
    .catch((err) => {
      console.error("Could not start the ride", err);
      fail("The map could not be loaded.");
    });

  // ---------------------------------------------------------------- small helpers

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const cssVar = (name) => getComputedStyle(document.body).getPropertyValue(name).trim();
  const fmt = {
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
        name: f.properties.area_name,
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
    const ghost = cam.append("path").attr("class", "route-ghost");
    const done = cam.append("path").attr("class", "route-done");

    const overlay = svg.append("g").attr("class", "overlay");
    const balanceLayer = overlay.append("g").attr("class", "map-balance-layer").attr("aria-hidden", "true");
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
      const time = stop.time ? stop.time.split(":").map(Number) : null;
      const minutes = time ? time[0] * 60 + time[1] : null;
      stops.push({ ...stop, el, pos: stopSample[routeIndex], minutes, subs: Array.from(el.querySelectorAll("[data-map]")) });
    });
    document.querySelectorAll(".stop[data-stop]").forEach((el) => {
      if (!route.stops.some((s) => s.key === el.dataset.stop)) console.warn(`index.md has a stop "${el.dataset.stop}" that is not in route.json.`);
    });
    if (!stops.length) { fail("No stops found."); return; }

    stops.forEach((s, i) => {
      const when = document.createElement("p");
      when.className = "stop__when";
      when.textContent = [s.time, s.place].filter(Boolean).join(" · ");
      s.el.insertBefore(when, s.el.firstChild);
      const heading = s.el.querySelector("h2");
      const title = heading?.textContent || s.place;
      s.heading = heading;
      const a = document.createElement("a");
      a.href = `#${s.el.id}`;
      const label = document.createElement("span");
      label.textContent = `${i + 1}. ${title}`;
      a.appendChild(label);
      a.setAttribute("aria-label", `${label.textContent}, ${when.textContent}`);
      navEl.appendChild(a);

      const mobileLink = document.createElement("a");
      mobileLink.href = a.hash;
      const mobileTitle = document.createElement("strong");
      mobileTitle.textContent = title;
      const mobilePlace = document.createElement("small");
      mobilePlace.textContent = when.textContent;
      mobileLink.append(mobileTitle, mobilePlace);
      mobileLink.addEventListener("click", (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        mobileMenu.open = false;
        if (heading) {
          heading.tabIndex = -1;
          heading.focus({ preventScroll: true });
        }
      });
      mobileLinks.appendChild(mobileLink);
      s.nav = a;
      s.mobileLink = mobileLink;
    });
    mobileMenu.hidden = false;
    mobileMenu.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !mobileMenu.open) return;
      event.preventDefault();
      mobileMenu.open = false;
      mobileMenu.querySelector("summary").focus();
    });
    document.addEventListener("pointerdown", (event) => {
      if (mobileMenu.open && !mobileMenu.contains(event.target)) mobileMenu.open = false;
    });
    const dotSel = stopDots.selectAll("circle").data(stops).join("circle").attr("class", "stop-dot").attr("r", 4);

    // ---------------------------------------------------------------- map looks

    const seq = d3.interpolateRgbBasis(SEQUENTIAL);
    const ramp = d3.range(0, 1.01, 0.1).map(seq).join(",");
    function scaleLegend(title, min, max) {
      return `<div class="legend-title">${title}</div>
        <div class="legend-ramp" style="background:linear-gradient(to right, ${ramp})"></div>
        <div class="legend-ticks"><span>${min}</span><span>${max}</span></div>`;
    }

    const MAP_STATES = {
      hero: () => ({}),

      unlock: () => ({
        stations: true,
        legend: `<div class="legend-items">
          <span class="legend-item"><span class="legend-swatch is-land"></span>${data.trips.areasWithTrips} areas with trip starts</span>
          <span class="legend-item"><span class="legend-swatch is-empty"></span>${data.trips.areasTotal - data.trips.areasWithTrips} without</span>
          <span class="legend-item"><span class="legend-swatch is-dot"></span>station</span></div>`,
      }),

      rhythms: () => ({
        legend: `<div class="legend-items">
          <span class="legend-item"><span class="balance-legend" aria-hidden="true">→●←</span>More bikes arriving</span>
          <span class="legend-item"><span class="balance-legend" aria-hidden="true">←○→</span>More bikes leaving</span></div>`,
      }),

      flow: (arg) => {
        const period = arg === "evening" ? "evening" : "morning";
        const modeledShare = (row, time) => row[`model_${time}`];
        const topAreas = (time) => data.flow.slice()
          .sort((a, b) => modeledShare(b, time) - modeledShare(a, time)).slice(0, 3).map(({ id }) => id);
        const top = topAreas(period);
        const labels = [...new Set([...topAreas("morning"), ...topAreas("evening")])];
        const share = new Map(data.flow.map((row) => [row.id, modeledShare(row, period)]));
        const percent = (value) => `${value.toFixed(1)}%`;
        return {
          fill: (id) => share.has(id) ? seq(share.get(id) / 45) : null,
          labels: labels.map((id) => ({ id, value: percent(share.get(id)), visible: top.includes(id) })),
          tip: (id) => share.has(id) ? `${percent(share.get(id))} of bikes in the long run` : null,
          legend: scaleLegend(`Modeled bike share · ${period} rush`, "0%", "45%") +
            `<p class="legend-note">Six areas compared in the notebook.</p>`,
        };
      },

      income: () => {
        const max = Math.ceil(d3.max(data.areas, (area) => area.income) / 20000) * 20000;
        return {
          fill: (id) => areaData.has(id) ? seq(areaData.get(id).income / max) : null,
          tip: (id) => areaData.has(id)
            ? `${fmt.usd(areaData.get(id).income)} estimated household income · ${fmt.int(areaData.get(id).population)} residents`
            : null,
          legend: scaleLegend("Estimated household income", "$0", fmt.usd(max)),
        };
      },
    };

    // Each neighborhood shows its own balance. One animation follows the latest
    // selected hour so fast scrubbing never queues a transition for every hour.
    const rhythmSeries = data.rhythms.netFlow;
    let rhythmHour = 104;
    let rhythmPreview = false;
    let balanceActive = false;
    let balanceFrame = 0;
    let previousBalanceTime;
    const balances = Object.keys(rhythmSeries).map((key) => {
      const id = +key;
      return { id, point: areas.get(id).centroid, value: 0, target: 0 };
    });
    const balanceMarks = balanceLayer.selectAll("g").data(balances).join("g").attr("class", "map-balance");
    balanceMarks.each(function (balance) {
      const mark = d3.select(this);
      balance.halo = mark.append("circle").attr("class", "map-balance__halo");
      balance.mass = mark.append("circle").attr("class", "map-balance__mass");
      balance.arrows = mark.append("path").attr("class", "map-balance__arrows");
    });

    function paintBalances() {
      const mobile = MOBILE.matches;
      balances.forEach(({ value, halo, mass, arrows }) => {
        const strength = clamp((Math.abs(value) - 0.025) / 0.4, 0, 1);
        const gain = value > 0;
        const radius = (mobile ? 19 : 23) + strength * (mobile ? 6 : 9);
        const core = gain ? 5 + strength * radius * 0.48 : 5 + strength * radius * 0.4;
        const opacity = clamp(strength * 6, 0, 1);
        const inside = core + 3;
        const outside = radius + 1;
        const tail = gain ? outside : inside;
        const tip = gain ? inside : outside;
        const wing = tip + (gain ? 3 : -3);
        halo.attr("r", radius.toFixed(2)).style("opacity", opacity * (0.38 + strength * 0.5));
        mass.attr("r", core.toFixed(2)).classed("is-gaining", gain).style("opacity", opacity);
        arrows.attr("d",
          `M${tail},0H${tip}M${wing},-3L${tip},0L${wing},3` +
          `M${-tail},0H${-tip}M${-wing},-3L${-tip},0L${-wing},3`)
          .style("opacity", opacity);
      });
    }

    function stepBalances(now) {
      const elapsed = previousBalanceTime == null ? 16 : Math.max(0, now - previousBalanceTime);
      const blend = 1 - Math.exp(-elapsed / 63);
      previousBalanceTime = now;
      let moving = false;
      balances.forEach((balance) => {
        const value = lerp(balance.value, balance.target, blend);
        if (Math.abs(value - balance.target) < 0.003) balance.value = balance.target;
        else {
          balance.value = value;
          moving = true;
        }
      });
      paintBalances();
      balanceFrame = moving ? requestAnimationFrame(stepBalances) : 0;
      if (!moving) previousBalanceTime = undefined;
    }

    function updateBalances(active, immediate = false) {
      balanceLayer.classed("is-visible", active);
      legendEl.hidden = lookKey === "rhythms" && !active;
      balanceActive = active;
      if (!active || immediate || reduced) {
        cancelAnimationFrame(balanceFrame);
        balanceFrame = 0;
        previousBalanceTime = undefined;
      }
      if (!active) return;
      balances.forEach((balance) => {
        balance.target = rhythmSeries[balance.id][rhythmHour];
        if (immediate || reduced) balance.value = balance.target;
      });
      if (immediate || reduced) paintBalances();
      else if (!balanceFrame && balances.some(({ value, target }) => value !== target)) {
        balanceFrame = requestAnimationFrame(stepBalances);
      }
    }

    let look = {};          // what the map currently shows
    let lookKey = "";       // e.g. "flow-evening"
    let labels = [];        // [{ x, y (map units), text, value, el }]

    function applyLook(key) {
      const [base, ...rest] = key.split("-");
      const arg = rest.join("-") || null;
      const stop = stops.find((s) => s.key === base);
      const next = MAP_STATES[base]?.(arg) || {};
      const highlight = stop?.highlight || [];
      look = next;
      lookKey = key;
      const showBalances = base === "rhythms";
      updateBalances(showBalances && rhythmPreview, showBalances && !balanceActive);
      svg.attr("data-state", base);
      const outline = new Set(highlight);
      areaSel
        .style("fill", (d) => (next.fill ? next.fill(d.id) : null) || null)
        .classed("is-outlined", (d) => outline.has(d.id));
      areaSel.filter((d) => outline.has(d.id)).raise();
      stationPath.style("opacity", next.stations ? cssVar("--station-opacity") : 0);
      if (legendEl.dataset.html !== (next.legend || "")) {
        legendEl.dataset.html = next.legend || "";
        legendEl.innerHTML = next.legend || "";
      }
      labels = (next.labels || highlight.map((id) => ({ id }))).map(({ id, value = "", visible = true }) => {
        const [x, y] = areas.get(id).centroid;
        return { id, x, y, text: displayName(id), value, visible, balance: showBalances };
      });
      const sel = labelLayer.selectAll("text").data(labels, (label) => label.id).join("text").attr("class", "map-label");
      sel.each(function (d) {
        const t = d3.select(this);
        t.text(d.text);
        if (d.value) t.append("tspan").attr("class", "value").text(` ${d.value}`);
        d.el = this;
        d.w = (d.text.length + (d.value ? d.value.length + 1 : 0)) * 6.9 + 8;
      });
      drawFrame();
      listeners.forEach((fn) => fn(key));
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
      frameInvalid = true;
      size = { w: r.width, h: r.height };
      heroView = viewOf("city");
      views = stops.map((s) => viewOf(s.view));
    }
    function viewBetween(from, to, amount) {
      const start = views[from] || heroView;
      const end = views[to] || heroView;
      return [
        lerp(start[0], end[0], amount),
        lerp(start[1], end[1], amount),
        start[2] * Math.pow(end[2] / start[2], amount),
      ];
    }

    // ---------------------------------------------------------------- one frame

    let frame = { pos: 0, view: null, minutes: 0 };
    let frameInvalid = true;

    function drawFrame() {
      if (!frame.view) return;
      frameInvalid = false;
      const c = cameraFor(frame.view);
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
      if (lookKey === "rhythms") {
        balanceMarks.attr("transform", ({ point: [x, y] }) => `translate(${sx(x)},${sy(y)})`);
      }
      // labels: most important first, skip the ones that would overlap or leave the map
      const bikeBox = { x0: sx(p.x) - 13, x1: sx(p.x) + 13, y0: sy(p.y) - 13, y1: sy(p.y) + 13 };
      const hits = (a, b) => !(a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1);
      const placed = [bikeBox];
      labels.forEach((l) => {
        const ax = sx(l.x);
        // keep a name on the map when its area is only partly in view
        const x = ax > 0 && ax < size.w ? clamp(ax, l.w / 2 + 6, size.w - l.w / 2 - 6) : ax;
        let y = sy(l.y) + (l.balance ? MOBILE.matches ? 33 : 42 : 0);
        let box = { x0: x - l.w / 2, x1: x + l.w / 2, y0: y - 9, y1: y + 9 };
        if (hits(box, bikeBox)) { // the bike is parked on the name: write it just underneath
          y = bikeBox.y1 + 12;
          box = { x0: box.x0, x1: box.x1, y0: y - 9, y1: y + 9 };
        }
        const inside = box.x0 > 4 && box.x1 < size.w - 4 && box.y0 > 4 && box.y1 < size.h - 4;
        const free = placed.every((b) => !hits(box, b));
        const show = l.visible && inside && free;
        if (show) placed.push(box);
        l.el.setAttribute("x", x.toFixed(1));
        l.el.setAttribute("y", (y + 4).toFixed(1));
        l.el.style.opacity = show ? 1 : 0;
      });

      // the bike computer
      timeEl.textContent = frame.minutes == null ? "" : [route.day, fmt.clock(frame.minutes)].filter(Boolean).join(" ");
      timeEl.hidden = frame.minutes == null;
      placeEl.textContent = displayName(p.areaId) || stops[0].place;
      kmEl.textContent = `${p.km.toFixed(1)} km`;
    }

    // ---------------------------------------------------------------- scroll

    let active = -2;
    let scrollKey = "";
    const listeners = [];
    const chosenLooks = new Map();
    const oneTimeCues = stops.flatMap((stop) => stop.subs
      .filter((el) => el.hasAttribute("data-map-once"))
      .map((el) => ({ stop, el })));
    const passedCues = new WeakSet();
    let previousScrollY = window.scrollY;
    const ease = d3.easeSinInOut;

    function readingLine() {
      const vh = window.innerHeight;
      if (!MOBILE.matches) return vh * 0.62;
      const sh = stage.getBoundingClientRect().height;
      return sh + (vh - sh) * 0.55;
    }

    function readScroll() {
      const vh = window.innerHeight;
      const line = readingLine();
      const distance = Math.min(clamp(vh * 0.48, 180, 440), Math.max(1, vh - line));
      const tops = stops.map((s) => s.el.getBoundingClientRect().top);
      let act = -1;
      tops.forEach((top, index) => { if (top <= line) act = index; });
      return { vh, line, distance, tops, act };
    }

    function update() {
      const { line, distance, tops, act } = readScroll();
      const next = act + 1;
      const inTransition = !reduced && next < stops.length && tops[next] < line + distance;
      const amount = inTransition ? ease(1 - (tops[next] - line) / distance) : 0;
      const from = stops[Math.max(act, 0)];
      const to = inTransition ? stops[next] : from;
      const targetFrame = {
        pos: lerp(from.pos, to.pos, amount),
        minutes: from.minutes != null && to.minutes != null
          ? lerp(from.minutes, to.minutes, amount)
          : from.minutes,
        view: viewBetween(act, inTransition ? next : act, amount),
      };
      const frameChanged = frameInvalid || targetFrame.pos !== frame.pos || targetFrame.minutes !== frame.minutes
        || !frame.view || targetFrame.view.some((value, index) => value !== frame.view[index]);
      frame = targetFrame;

      const scrollY = window.scrollY;
      if (scrollY > previousScrollY) {
        oneTimeCues.forEach(({ stop, el }) => {
          if (passedCues.has(el) || el.getBoundingClientRect().top > line) return;
          passedCues.add(el);
          chosenLooks.set(stop.key, el.dataset.map);
        });
      }
      previousScrollY = scrollY;

      const stop = stops[act];
      let key = stop ? chosenLooks.get(stop.key) || stop.key : "hero";
      stop?.subs.forEach((el) => {
        if (!el.hasAttribute("data-map-once") && el.getBoundingClientRect().top <= line) key = el.dataset.map;
      });

      if (act !== active) {
        active = act;
        document.body.dataset.light = act < 0 ? stops[0].light : stops[act].light;
        stops.forEach((s, i) => {
          s.nav.classList.toggle("is-passed", i < act);
          s.nav.classList.toggle("is-current", i === act);
          [s.nav, s.mobileLink].forEach((link) => {
            if (i === act) link.setAttribute("aria-current", "step");
            else link.removeAttribute("aria-current");
          });
          s.el.classList.toggle("is-active", i === act);
        });
        rain.toggle(document.body.dataset.light === "rain");
        // colors come from the light, so wait for the new light before painting
        scrollKey = "";
      }
      if (key !== scrollKey) {
        scrollKey = key;
        applyLook(key);
      } else if (frameChanged) drawFrame();
    }

    let updateFrame = 0;
    function requestUpdate() {
      if (updateFrame) return;
      updateFrame = requestAnimationFrame(() => {
        updateFrame = 0;
        update();
      });
    }

    // The document scrolls normally. The magnet only settles at the end of a gesture.
    const magnetButton = document.querySelector("[data-scroll-magnet]");
    const textBlocks = (section) => Array.from(section?.children || []).filter((el) =>
      el.matches("h1, h2, h3, .chart, [data-snap-point]"));
    const introBlocks = textBlocks(document.querySelector(".story > .hero"));
    const stopBlocks = stops.map(({ el }) => textBlocks(el));
    const supportsScrollEnd = "onscrollend" in document;
    let magnetEnabled = false;
    let pendingSettle = false;
    let magnetTimer = 0;
    let magnetFrame = 0;
    let magnetLanding;
    let lastPosition = window.scrollY;
    let scrollDirection = 0;
    let touching = false;
    let pointerHeld = false;

    function cancelMagnet() {
      clearTimeout(magnetTimer);
      cancelAnimationFrame(magnetFrame);
      magnetFrame = 0;
      magnetLanding = undefined;
    }

    function textSnap({ vh, line, distance, tops, act }) {
      const targetLine = MOBILE.matches ? size.h + 30 : Math.min(132, vh * 0.18);
      const reach = clamp(vh * 0.085, 42, 82);
      const lower = act < 0 ? -Infinity : tops[act] - line;
      const upper = (tops[act + 1] ?? Infinity) - line - distance;
      const blocks = act < 0 ? introBlocks : stopBlocks[act];
      let nearest;
      for (const block of blocks) {
        const offset = block.getBoundingClientRect().top - targetLine;
        if (offset < lower || offset > upper || Math.abs(offset) > reach) continue;
        if (nearest === undefined || Math.abs(offset) < Math.abs(nearest)) nearest = offset;
      }
      return nearest ?? 0;
    }

    function settleScroll() {
      const layout = readScroll();
      const { vh, line, distance, tops, act } = layout;
      const next = act + 1;
      const remaining = (tops[next] ?? Infinity) - line;
      const betweenStops = act >= 0 && remaining > 1 && remaining < distance - 1;
      const start = window.scrollY;
      let offset;

      if (betweenStops) {
        const forwards = scrollDirection === 0 ? remaining <= distance / 2 : scrollDirection > 0;
        offset = remaining - distance - 2;
        if (forwards) {
          // Land with the next heading in the reading area, before another leg can start.
          const headingTop = stops[next].heading?.getBoundingClientRect().top ?? tops[next];
          const headingLine = MOBILE.matches ? size.h + 62 : vh * 0.55;
          const nextLeg = (tops[next + 1] ?? Infinity) - line - distance - 2;
          offset = Math.min(nextLeg, Math.max(remaining + 2, headingTop - headingLine));
        }
      } else {
        offset = textSnap(layout);
      }

      const destination = clamp(start + offset, 0, document.documentElement.scrollHeight - vh);
      if (Math.abs(destination - start) <= 1) return;
      if (reduced) {
        magnetLanding = destination;
        window.scrollTo({ top: destination, behavior: "instant" });
        return;
      }

      const begin = performance.now();
      const duration = clamp(190 + Math.abs(destination - start) * 0.52, 210, 425);
      function drift(now) {
        const progress = clamp((now - begin) / duration, 0, 1);
        if (progress === 1) magnetLanding = destination;
        window.scrollTo({ top: lerp(start, destination, d3.easeCubicInOut(progress)), behavior: "instant" });
        magnetFrame = progress < 1 ? requestAnimationFrame(drift) : 0;
      }
      magnetFrame = requestAnimationFrame(drift);
    }

    function finishScroll() {
      if (!magnetEnabled || !pendingSettle || touching || pointerHeld || magnetFrame) return;
      pendingSettle = false;
      clearTimeout(magnetTimer);
      settleScroll();
    }

    function scheduleFallback() {
      clearTimeout(magnetTimer);
      if (magnetEnabled && pendingSettle && !touching && !pointerHeld) {
        magnetTimer = setTimeout(finishScroll, 150);
      }
    }

    window.addEventListener("scroll", () => {
      requestUpdate();
      const scrollY = window.scrollY;
      const delta = scrollY - lastPosition;
      lastPosition = scrollY;
      if (!delta || magnetFrame) return;
      const landed = magnetLanding !== undefined && Math.abs(scrollY - magnetLanding) <= 1;
      magnetLanding = undefined;
      if (landed || !magnetEnabled) return;
      scrollDirection = Math.sign(delta);
      pendingSettle = true;
      clearTimeout(magnetTimer);
      if (!supportsScrollEnd) scheduleFallback();
    }, { passive: true });

    if (magnetButton) {
      magnetButton.hidden = false;
      magnetButton.addEventListener("click", () => {
        magnetEnabled = !magnetEnabled;
        magnetButton.setAttribute("aria-pressed", String(magnetEnabled));
        pendingSettle = false;
        cancelMagnet();
      });

      document.addEventListener("scrollend", finishScroll);
      window.addEventListener("wheel", cancelMagnet, { passive: true });
      window.addEventListener("keydown", cancelMagnet);
      window.addEventListener("pointerdown", (event) => {
        if (event.isPrimary && event.pointerType === "mouse" && event.button === 0) pointerHeld = true;
        cancelMagnet();
      }, { passive: true });
      for (const type of ["pointerup", "pointercancel"]) {
        window.addEventListener(type, (event) => {
          if (!pointerHeld || !event.isPrimary || event.pointerType !== "mouse") return;
          pointerHeld = false;
          scheduleFallback();
        }, { passive: true });
      }
      window.addEventListener("touchstart", () => {
        touching = true;
        cancelMagnet();
      }, { passive: true });
      for (const type of ["touchend", "touchcancel"]) {
        window.addEventListener(type, (event) => {
          touching = event.touches.length > 0;
          scheduleFallback();
        }, { passive: true });
      }
      window.addEventListener("blur", () => {
        touching = false;
        pointerHeld = false;
        pendingSettle = false;
        cancelMagnet();
      });
    }

    window.addEventListener("resize", () => {
      pendingSettle = false;
      cancelMagnet();
      measure();
      requestUpdate();
    });
    if (window.ResizeObserver) new ResizeObserver(() => {
      measure();
      if (balanceActive) paintBalances();
      requestUpdate();
    }).observe(stage);
    MOTION.addEventListener("change", (ev) => {
      reduced = FORCE_REDUCED || ev.matches;
      pendingSettle = false;
      cancelMagnet();
      if (balanceActive) updateBalances(true, true);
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
      d3, data, tip, displayName, escapeHtml,
      /** A chart can change the map while its section is active. */
      setLook(key) {
        const base = key.split("-")[0];
        chosenLooks.set(base, key);
        if (stops[active]?.key === base && key !== lookKey) applyLook(key);
      },
      onLook(fn) { listeners.push(fn); },
      setRhythmPreview(show) {
        if (rhythmPreview === show) return;
        rhythmPreview = show;
        if (lookKey === "rhythms") updateBalances(show, show);
      },
      setRhythmHour(hour) {
        if (hour === rhythmHour) return;
        rhythmHour = hour;
        if (balanceActive) updateBalances(true);
      },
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
