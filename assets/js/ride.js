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
  function sampleRhythmFlow(values, hour) {
    const index = Math.floor(hour);
    return lerp(values[index % values.length], values[(index + 1) % values.length], hour - index);
  }
  function rhythmColor(flow) {
    const tint = flow > 0 ? "--rhythm-blue" : "--rhythm-orange";
    const strength = Math.abs(flow) * 1000;
    if (strength >= 100) return `var(${tint})`;
    return `color-mix(in srgb, var(--ink), var(${tint}) ${strength.toFixed(1)}%)`;
  }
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

  // ---------------------------------------------------------------- Little Italy

  // A few houses, a trattoria and a flag for the dinner stop. The origin is the foot of the
  // flagpole. CSS brings the scene in; the cloth is redrawn here while the scene is visible.
  function littleItalyScene(layer) {
    const WIDTH = 25, HEIGHT = 15, SLICES = 12, TOP = -52;
    const COLORS = ["#008c45", "#ffffff", "#cd212a"];
    const scene = layer.append("g").attr("class", "little-italy").attr("aria-hidden", "true");
    const rect = (parent, x, y, width, height, fill) => parent.append("rect")
      .attr("x", x).attr("y", y).attr("width", width).attr("height", height).attr("fill", fill);
    const building = (order) => scene.append("g").attr("class", "little-italy__building").style("--order", order);
    const light = (parent, x, y, width, height) => rect(parent, x, y, width, height, "#ffd166").attr("class", "little-italy__window");

    scene.append("ellipse").attr("class", "little-italy__ground").attr("cx", 39).attr("cy", 0.5).attr("rx", 42).attr("ry", 3);

    const tall = building(0);
    rect(tall, 10, -23, 13, 23, "#e0a070");
    tall.append("path").attr("d", "M8.5 -23 L16.5 -30 L24.5 -23Z").attr("fill", "#8f4a3b");
    light(tall, 12.5, -19, 3, 4.5);
    light(tall, 17.5, -19, 3, 4.5);
    rect(tall, 14.5, -8, 4, 8, "#6b3a34");

    const trattoria = building(1);
    rect(trattoria, 44, -26, 4, 8, "#8f4a3b");
    rect(trattoria, 25, -20, 26, 20, "#f4dfbd");
    rect(trattoria, 24, -21.5, 28, 2.5, "#b5533f");
    light(trattoria, 27.5, -10, 9, 7);
    rect(trattoria, 40.5, -10, 6, 10, "#6b3a34");
    d3.range(7).forEach((i) => trattoria.append("path")
      .attr("d", `M${26 + i * 3.43} -15.5 h3.43 v3.5 a1.715 1.6 0 0 1 -3.43 0Z`)
      .attr("fill", i % 2 ? "#ffffff" : i % 4 ? "#cd212a" : "#008c45"));

    const narrow = building(2);
    rect(narrow, 53, -28, 12, 28, "#c9735a");
    narrow.append("path").attr("d", "M51.5 -28 L59 -34.5 L66.5 -28Z").attr("fill", "#7a3f38");
    [[55, -24], [60, -24], [55, -15.5]].forEach(([x, y]) => light(narrow, x, y, 3, 4.5));
    rect(narrow, 60, -8, 3.5, 8, "#5a302e");

    const low = building(3);
    rect(low, 66.5, -16, 12, 16, "#eab887");
    rect(low, 65.5, -17.5, 14, 2.5, "#a35542");
    light(low, 69, -11.5, 7, 4.5);

    const lights = scene.append("g").attr("class", "little-italy__lights");
    lights.append("path").attr("d", "M24 -24 Q38.5 -20.5 53 -27").attr("fill", "none");
    // points on the same curve
    d3.range(1, 7).forEach((i) => {
      const t = i / 7;
      const at = (a, b, c) => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c;
      lights.append("circle").attr("cx", at(24, 38.5, 53)).attr("cy", at(-24, -20.5, -27) + 0.8).attr("r", 1.05).style("--order", i);
    });

    const steam = scene.append("g").attr("class", "little-italy__steam");
    d3.range(3).forEach((i) => steam.append("circle").attr("cx", 46).attr("cy", -28).attr("r", 1.8).style("--order", i));

    scene.append("line").attr("class", "little-italy__pole").attr("y2", TOP - 2);
    scene.append("circle").attr("class", "little-italy__finial").attr("cy", TOP - 2.5).attr("r", 1.5);
    const strips = scene.append("g").attr("class", "little-italy__flag").selectAll("path")
      .data(d3.range(SLICES)).join("path");

    // A wave that travels from the pole to the free edge and grows on the way.
    function paintFlag(seconds) {
      const phase = (u) => u * 6.2 - seconds * 5.2;
      const edge = (u) => ({
        x: 0.7 + u * WIDTH - Math.abs(Math.sin(phase(u) * 0.5)) * u * 1.4,
        y: TOP + (Math.sin(phase(u)) * 2.5 + Math.sin(phase(u) * 0.53 + 1) * 0.9) * Math.pow(u, 0.8) + u * 1.2,
      });
      strips.each(function (i) {
        const a = edge(i / SLICES), b = edge((i + 1) / SLICES);
        // Folds facing away from the light are darker.
        const fold = Math.cos(phase((i + 0.5) / SLICES)) * Math.min(1, (i + 2) / 6);
        const base = COLORS[Math.floor(i / (SLICES / COLORS.length))];
        const color = d3.interpolateRgb(base, fold > 0 ? "#1a2030" : "#ffffff")(Math.abs(fold) * (fold > 0 ? 0.24 : 0.16));
        d3.select(this).attr("fill", color).attr("stroke", color)
          .attr("d", `M${a.x.toFixed(2)} ${a.y.toFixed(2)}L${b.x.toFixed(2)} ${b.y.toFixed(2)}V${(b.y + HEIGHT).toFixed(2)}L${a.x.toFixed(2)} ${(a.y + HEIGHT).toFixed(2)}Z`);
      });
    }
    paintFlag(0.4);

    let on = false;
    let raf = 0;
    let stopAt = 0;
    function wave(now) {
      raf = 0;
      if (reduced || (!on && now > stopAt)) return;
      paintFlag(now / 1000);
      raf = requestAnimationFrame(wave);
    }
    return {
      place: (x, y, scale) => scene.attr("transform", `translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${scale})`),
      visible: () => on,
      toggle(next) {
        if (next === on) return;
        on = next;
        scene.classed("is-here", on);
        stopAt = performance.now() + 400; // keep waving through the fade
        if (on && !raf && !reduced) raf = requestAnimationFrame(wave);
      },
    };
  }

  // ---------------------------------------------------------------- the full station

  // The last leg: the first station is full, so the bike continues to a nearby dock.
  // The scene is part of the map, in map coordinates, so its marks stay on their stations
  // at every zoom and window size. Only their size is kept constant on screen.
  const DETOUR = { fill: [0.14, 0.34], full: 0.36, others: 0.41, line: [0.48, 0.64], open: 0.6, ride: [0.64, 0.95], docked: 0.97 };
  function fullStationScene(layer) {
    const SLOTS = 5;
    const scene = layer.append("g").attr("class", "detour").attr("aria-hidden", "true");
    const line = scene.append("path").attr("class", "detour__line");
    const others = scene.append("g");

    function dock(kind) {
      const at = scene.append("g").attr("class", `detour__dock detour__dock--${kind}`);
      at.append("circle").attr("class", "detour__ring").attr("r", 12);
      const card = at.append("g").attr("class", "detour__card");
      const sign = card.append("g").attr("transform", kind === "full" ? "translate(-81,0)" : "translate(-15,0)");
      sign.append("path").attr("class", "detour__sign")
        .attr("transform", kind === "full" ? "translate(96,0) scale(-1,1)" : null)
        .attr("d", "M19 0 L24 -4 V-9 Q24 -13 28 -13 H73 Q77 -13 77 -9 V9 Q77 13 73 13 H28 Q24 13 24 9 V4Z");
      const slots = sign.selectAll("g.detour__slot").data(d3.range(SLOTS)).join("g")
        .attr("class", "detour__slot").classed("is-free", (i) => kind === "open" && i === SLOTS - 1).attr("transform", (i) => `translate(${(kind === "full" ? 27.5 : 32.5) + i * 9},0)`);
      slots.append("rect").attr("class", "detour__post").attr("x", -2.8).attr("y", -7).attr("width", 5.6).attr("height", 14).attr("rx", 2.8);
      slots.append("rect").attr("class", "detour__bike").attr("x", -2.8).attr("y", -7).attr("width", 5.6).attr("height", 14).attr("rx", 2.8);
      const badge = sign.append("g").attr("class", "detour__badge").append("g")
        .attr("transform", `translate(${kind === "full" ? 19 : 77},-12)`);
      badge.append("circle").attr("r", 6.5);
      badge.append("path").attr("d", kind === "full" ? "M-2.4 -2.4 L2.4 2.4 M2.4 -2.4 L-2.4 2.4" : "M-3 0.2 L-0.9 2.3 L3 -2.2");
      at.append("circle").attr("class", "detour__anchor").attr("r", 4);
      return { at, slots };
    }
    const full = dock("full");
    const open = dock("open");
    const list = (points) => `M${points.map(({ x, y }) => `${x.toFixed(3)},${y.toFixed(3)}`).join("L")}`;
    const between = ([a, b], t) => Math.max(0, Math.min(1, (t - a) / (b - a)));

    return {
      hide: () => scene.classed("is-on", false),
      // Call once: the stations never move on the map.
      place({ full: fullPoint, open: openPoint, others: otherPoints }) {
        full.at.datum(fullPoint);
        open.at.datum(openPoint);
        others.selectAll("g").data(otherPoints).join("g").attr("class", "detour__other")
          .append("g").style("--order", (_, i) => i)
          .call((mark) => mark.append("circle").attr("r", 5.5))
          .call((mark) => mark.append("path").attr("d", "M-2 -2 L2 2 M2 -2 L-2 2"));
      },
      // `path` is the way from the full station to the open one, `ridden` the part behind the
      // bike (0 to 1) and `unit` the size of one screen pixel on the map
      show(progress, { path, ridden, unit }) {
        const filled = Math.round(between(DETOUR.fill, progress) * SLOTS);
        full.slots.classed("is-taken", (i) => i < filled);
        open.slots.classed("is-taken", (i) => i < SLOTS - 1 || progress >= DETOUR.docked);
        // The dashes only mark the way ahead. Behind the bike the route is already solid.
        const ahead = path.slice(Math.ceil(ridden * (path.length - 1)), Math.ceil(between(DETOUR.line, progress) * path.length));
        line.attr("d", ahead.length > 1 ? list(ahead) : null);
        scene.selectAll(".detour__dock, .detour__other").attr("transform", ([x, y]) => `translate(${x},${y}) scale(${unit})`);
        scene.classed("is-on", true)
          .classed("is-full", progress >= DETOUR.full)
          .classed("is-others-full", progress >= DETOUR.others)
          .classed("is-open", progress >= DETOUR.open)
          .classed("is-docked", progress >= DETOUR.docked);
      },
    };
  }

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
    const routeMapLabel = svg.attr("aria-label");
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

    const fullStation = fullStationScene(cam);

    const overlay = svg.append("g").attr("class", "overlay");
    const balanceLayer = overlay.append("g").attr("class", "map-balance-layer").attr("aria-hidden", "true");
    const littleItaly = littleItalyScene(overlay);
    const stopDots = overlay.append("g");
    const labelLayer = overlay.append("g");
    const bike = overlay.append("g").attr("class", "bike");
    bike.append("circle").attr("class", "bike__halo").attr("r", 13);
    bike.append("circle").attr("class", "bike__dot").attr("r", 6.5);

    // ---------------------------------------------------------------- the route

    // One continuous curve gives arrivals and departures the same tangent at each stop.
    // Sample each leg separately so the bike still reaches every stop at its scroll boundary.
    const samples = [];
    const stopSample = []; // index in samples where each route stop sits
    const fullDock = stations.find(({ name }) => name === "Sheridan Rd & Irving Park Rd");
    let fullDockSample = null;
    (function buildRoute() {
      const vertices = [];
      const stopVertices = route.stops.map((stop, index) => {
        if (index) vertices.push(...(stop.ride || []).map(projection));
        vertices.push(projection(stop.at));
        return vertices.length - 1;
      });
      const commands = [];
      d3.line().curve(d3.curveCatmullRom.alpha(0.5)).context({
        moveTo: (x, y) => commands.push(`M${x},${y}`),
        lineTo: (x, y) => commands.push(`L${x},${y}`),
        bezierCurveTo: (x1, y1, x2, y2, x, y) => commands.push(`C${x1},${y1},${x2},${y2},${x},${y}`),
        closePath() {},
      })(vertices);
      const dockStop = route.stops.findIndex(({ key }) => key === "stations");
      const dockEnd = stopVertices[dockStop];
      const dockVertex = fullDock ? vertices.findIndex(([x, y], index) =>
        index > (stopVertices[dockStop - 1] ?? 0) && index < dockEnd &&
        x === fullDock.xy[0] && y === fullDock.xy[1]) : -1;
      if (dockVertex >= 0) {
        for (let i = dockVertex + 1; i <= dockEnd; i++) commands[i] = `L${vertices[i]}`;
      }
      ghost.attr("d", commands.join(""));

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
      const sampleRange = (start, end) => {
        const [x, y] = vertices[start];
        probe.attr("d", `M${x},${y}${commands.slice(start + 1, end + 1).join("")}`);
        const node = probe.node();
        const length = node.getTotalLength();
        const n = Math.max(2, Math.ceil(length / 0.6));
        for (let j = 1; j < n; j++) {
          const p = node.getPointAtLength((length * j) / n);
          push(p.x, p.y);
        }
        push(...vertices[end]);
      };
      stopVertices.forEach((end, i) => {
        if (i === 0) push(...vertices[end]);
        else {
          let start = stopVertices[i - 1];
          if (i === dockStop && dockVertex >= 0) {
            sampleRange(start, dockVertex);
            fullDockSample = samples.length - 1;
            start = dockVertex;
          }
          sampleRange(start, end);
        }
        stopSample.push(samples.length - 1);
      });
      probe.remove();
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

    const routeStops = stops.slice();
    const dinnerStop = routeStops.find(({ key }) => key === "incomeProfiles");
    const taylorStreet = projection([-87.6545, 41.8694]);

    // The ride waits at the full station before it goes on to the last stop.
    const detour = (() => {
      const stop = routeStops.find(({ key }) => key === "stations");
      const find = (name) => stations.find((station) => station.name === name);
      if (!stop || fullDockSample == null) return null;
      const pos = fullDockSample;
      stop.arrival = pos;
      const open = projection(stop.at);
      const others = ["Broadway & Sheridan Rd", "Pine Grove Ave & Irving Park Rd", "Clark St & Grace St"]
        .map(find).filter(Boolean).map(({ xy }) => xy);
      const points = [fullDock.xy, open, ...others];
      const [left, right] = d3.extent(points, ([x]) => x);
      const [top, bottom] = d3.extent(points, ([, y]) => y);
      const margin = 0.33 * unitsPerKm;
      const bounds = [[left - margin, top - margin], [right + margin, bottom + margin]];
      fullStation.place({ full: fullDock.xy, open, others });
      return {
        stop, pos, bounds, progress: 0, raf: 0, visible: false,
        start: stop.el.querySelector("h2"),
        end: stop.el.querySelector("[data-detour-end]"),
        path: samples.slice(pos, stop.pos + 1),
      };
    })();
    function detourPos() {
      const [start, end] = DETOUR.ride;
      return lerp(detour.pos, detour.stop.pos, ease(clamp((detour.progress - start) / (end - start), 0, 1)));
    }
    // Entering the scene starts one complete pass, even if the reader stops scrolling.
    const DETOUR_TIME = 4600;
    function stepDetour(now) {
      detour.raf = 0;
      const passed = Math.min(50, now - detour.last);
      detour.last = now;
      detour.progress = Math.min(detour.progress + passed / DETOUR_TIME, 1);
      frame.pos = detourPos();
      drawFrame();
      if (detour.progress < 1) detour.raf = requestAnimationFrame(stepDetour);
    }
    function updateDetour(show) {
      if (show && !detour.visible) detour.progress = 0;
      detour.visible = show;
      if (!show || reduced) {
        cancelAnimationFrame(detour.raf);
        detour.raf = 0;
        if (show) detour.progress = 1;
      } else if (!detour.raf && detour.progress < 1) {
        detour.last = performance.now();
        detour.raf = requestAnimationFrame(stepDetour);
      }
    }
    const conclusion = document.getElementById("conclusion");
    if (conclusion) {
      const last = routeStops.at(-1);
      const time = conclusion.dataset.time;
      const [hour, minute] = time ? time.split(":").map(Number) : [];
      const minutes = time ? hour * 60 + minute : last.minutes;
      stops.push({ key: "conclusion", el: conclusion, pos: last.pos, time, minutes, light: last.light, view: "route", subs: [] });
    }

    stops.forEach((s, i) => {
      const when = document.createElement("p");
      when.className = "stop__when";
      when.textContent = [s.time, s.place].filter(Boolean).join(" · ");
      if (when.textContent) s.el.insertBefore(when, s.el.firstChild);
      const heading = s.el.querySelector("h2");
      const title = heading?.textContent || s.place;
      const a = document.createElement("a");
      a.href = `#${s.el.id}`;
      const label = document.createElement("span");
      label.textContent = s.key === "conclusion" ? title : `${i + 1}. ${title}`;
      a.appendChild(label);
      a.setAttribute("aria-label", [label.textContent, when.textContent].filter(Boolean).join(", "));
      navEl.appendChild(a);

      const mobileLink = document.createElement("a");
      mobileLink.href = a.hash;
      const mobileTitle = document.createElement("strong");
      mobileTitle.textContent = title;
      const mobilePlace = document.createElement("small");
      mobilePlace.textContent = when.textContent;
      mobileLink.appendChild(mobileTitle);
      if (when.textContent) mobileLink.appendChild(mobilePlace);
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
    const dotSel = stopDots.selectAll("circle").data(routeStops).join("circle").attr("class", "stop-dot").attr("r", 4);
    dotSel.append("title").text((stop) => [stop.time, stop.place].filter(Boolean).join(" · "));

    const overviewControls = stage.querySelector("[data-map-overview-controls]");
    const overviewContinue = overviewControls.querySelector("[data-map-overview-continue]");
    const overviewContinueLabel = overviewContinue.querySelector("[data-overview-continue-label]");
    const profileReset = overviewControls.querySelector("[data-reset-profile]");
    const overviewOptions = new Map([...overviewControls.querySelectorAll("[data-overview-options]")].map((group) => {
      const buttons = [...group.querySelectorAll("[data-overview-mode]")];
      return [group.dataset.overviewOptions, { group, buttons, selected: buttons[0] }];
    }));
    const rainAvailable = overviewOptions.get("rain").buttons.every((button) => data.rainAreas?.[button.dataset.overviewMode]);
    let overview = null;
    let pickedArea = null;
    let selectedProfile = null;
    const profileCards = [];
    let stationPreviewTimer;
    const stationLifts = new Set();

    // ---------------------------------------------------------------- map looks

    const seq = d3.interpolateRgbBasis(SEQUENTIAL);
    const ramp = d3.range(0, 1.01, 0.1).map(seq).join(",");
    function scaleLegend(title, min, middle, max) {
      return `<div class="legend-title">${title}</div>
        <div class="legend-ramp" style="background:linear-gradient(to right, ${ramp})"></div>
        <div class="legend-ticks"><span>${min}</span><span>${middle}</span><span>${max}</span></div>`;
    }

    const profileTitles = new Map([...document.querySelectorAll("#groups [data-profile-id] h4")].map((heading) => [
      Number(heading.closest("[data-profile-id]").dataset.profileId), heading.textContent.trim(),
    ]));
    const profileName = (id) => profileTitles.get(id) || `Cluster ${id}`;
    const profiles = new Map((data.mobility?.profiles || []).map((profile) => [profile.id, profile]));
    const areaProfiles = new Map((data.mobility?.areas || []).map(({ id, profile }) => [id, profile]));
    const stationChanges = Object.entries(data.stationAvailability?.changes || {});
    const availableProfiles = new Map(areaProfiles);
    stationChanges.forEach(([id, { available }]) => availableProfiles.set(Number(id), available));
    const noDataSwatch = (caption) => `<span class="legend-item"><span class="legend-swatch is-land"></span>${caption}</span>`;
    const cityLook = (fill, tip, legend) => ({
      fill, tip, labels: [], outline: [],
      legend: `${legend}<p class="map-overview-selection" data-map-overview-selection role="status" hidden></p>`,
    });

    function profileLook(membership, { title = "Mobility profiles", note = "", outline = [], name = profileName, selectable = false } = {}) {
      const items = [...profiles.values()].map(({ id, color }) => {
        const label = `<span class="legend-swatch" style="background:${color}"></span>${escapeHtml(name(id))}`;
        return selectable
          ? `<button type="button" class="legend-item" data-profile-legend="${id}" aria-pressed="false">${label}</button>`
          : `<span class="legend-item" data-profile-legend="${id}">${label}</span>`;
      });
      const look = cityLook(
        (id) => profiles.get(membership.get(id))?.color || "var(--land)",
        (id) => membership.has(id) ? name(membership.get(id)) : "Outside the analysis",
        `<div class="legend-title">${title}</div>
          <div class="map-profile-legend">${items.join("")}${noDataSwatch("Outside the analysis")}</div>${note}`,
      );
      return { ...look, outline };
    }
    const MAP_STATES = {
      hero: () => ({}),
      conclusion: () => ({
        labels: routeStops.map((stop) => {
          const { x, y } = samples[stop.pos];
          const side = ["groups", "incomeProfiles", "stations"].includes(stop.key) ? -1 : 1;
          return { id: stop.key, point: [x, y], text: stop.place, side };
        }),
      }),

      unlock: () => ({
        stations: true,
        legend: `<div class="legend-items">
          <span class="legend-item"><span class="legend-swatch is-land"></span>${data.trips.areasWithTrips} areas with trip starts</span>
          <span class="legend-item"><span class="legend-swatch is-empty"></span>${data.trips.areasTotal - data.trips.areasWithTrips} areas without trip starts</span>
          <span class="legend-item"><span class="legend-swatch is-dot"></span>Divvy station</span></div>`,
      }),

      rhythms: () => ({
        legend: `<div class="legend-items">
          <span class="legend-item"><span class="balance-legend is-gaining" aria-hidden="true">→<span>●</span>←</span>More bikes arriving</span>
          <span class="legend-item"><span class="balance-legend" aria-hidden="true">←<span>○</span>→</span>More bikes leaving</span></div>`,
      }),

      rain: (rider) => {
        const values = rider && data.rainAreas?.[rider];
        if (!values) return {};
        const max = 80;
        const title = `Fewer rides per hour · ${rider}s`;
        const exact = data.hasNumericalChartData;
        return cityLook(
          (id) => values[id] == null ? "var(--land)" : seq(values[id] / max),
          (id) => {
            if (values[id] == null) return "No matched data";
            if (!exact) return "Fewer rides in rainy hours";
            return `${Math.round(values[id])}% fewer rides per hour`;
          },
          `<div class="map-overview-scale"><div>${scaleLegend(title, "0%", `${max / 2}%`, `${max}%`)}</div>${noDataSwatch("No matched data")}</div>
            <p class="legend-note">${exact ? "" : "Colors estimated from the notebook map · "}May–Oct, 2013–2019</p>`,
        );
      },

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
          legend: scaleLegend(`Modeled bike share · ${period} rush`, "0%", "22.5%", "45%") +
            `<p class="legend-note">Six areas compared in the notebook.</p>`,
        };
      },

      income: (mode) => {
        const max = Math.ceil(d3.max(data.areas, (area) => area.income) / 20000) * 20000;
        const fill = (id) => areaData.has(id) ? seq(areaData.get(id).income / max) : null;
        const tip = (id) => areaData.has(id)
          ? `${fmt.usd(areaData.get(id).income)} estimated household income · ${fmt.int(areaData.get(id).population)} residents`
          : null;
        const legend = scaleLegend("Estimated household income", "$0", fmt.usd(max / 2), fmt.usd(max));
        if (mode !== "city") return { fill, tip, legend };
        return cityLook(
          (id) => fill(id) || "var(--land)",
          (id) => tip(id) || "Outside the analysis",
          `<div class="map-overview-scale"><div>${legend}</div>${noDataSwatch("Outside the analysis")}</div>
            <p class="legend-note">2014–2018 census estimates</p>`,
        );
      },

      groups: (mode) => mode === "city" && profiles.size ? profileLook(areaProfiles, { selectable: true }) : {},

      stations: (mode) => {
        if (!mode) return { stations: true };
        // The two availability runs give the same groups (the exporter checks this).
        const filtered = mode !== "original";
        const titles = {
          original: "Original profiles · all trips",
          known: "Availability known at both ends",
          available: "Both stations available",
        };
        const outline = stationChanges.map(([id]) => Number(id));
        const name = (id) => profileTitles.has(id) ? `Cluster ${id} · ${profileName(id)}` : profileName(id);
        const changes = stationChanges.map(([id, { original, available }]) =>
          escapeHtml(`${displayName(Number(id))} · ${name(filtered ? available : original)}`)).join("<br>");
        return profileLook(filtered ? availableProfiles : areaProfiles, {
          title: titles[mode] || titles.original,
          note: changes ? `<p class="station-profile-note">${changes}</p>` : "",
          outline,
          name,
        });
      },
    };

    // Manual scrubbing eases towards the latest value. Playback already supplies
    // an interpolated value every frame, so the map and chart stay in sync.
    const rhythmSeries = data.rhythms.netFlow;
    let rhythmHour = 104;
    let rhythmPreview = false;
    let balanceActive = false;
    let balanceFrame = 0;
    let previousBalanceTime;
    const balances = [7, 32].map((id) => {
      return { id, point: areas.get(id).centroid, value: 0, target: 0 };
    });
    const balanceMarks = balanceLayer.selectAll("g").data(balances).join("g").attr("class", "map-balance");
    balanceMarks.each(function (balance) {
      const mark = d3.select(this);
      balance.halo = mark.append("circle").attr("class", "map-balance__halo");
      balance.mass = mark.append("circle").attr("class", "map-balance__mass");
      balance.arrows = mark.append("g").attr("class", "map-balance__arrows");
      balance.arrows.selectAll("path").data(d3.range(0, 360, 60)).join("path")
        .attr("transform", (angle) => `rotate(${angle})`);
    });

    function paintBalances() {
      const mobile = MOBILE.matches;
      balances.forEach(({ value, halo, mass, arrows }) => {
        const strength = clamp(Math.abs(value) / 0.4, 0, 1);
        const gain = d3.easeSinInOut(clamp(0.5 + value / 0.16, 0, 1));
        const direction = 2 * gain - 1;
        const radius = (mobile ? 19 : 28) + strength * (mobile ? 6 : 11);
        const core = 5 + strength * radius * lerp(0.4, 0.48, gain);
        const opacity = clamp(Math.abs(value) / 0.09, 0, 1);
        const inside = core + 3;
        const outside = radius + 1;
        const tail = lerp(inside, outside, gain);
        const tip = lerp(outside, inside, gain);
        const wing = tip + 3 * direction;
        const wingSpan = 3 * Math.abs(direction);
        halo.attr("r", radius.toFixed(2)).style("opacity", opacity * (0.38 + strength * 0.5));
        mass.attr("r", core.toFixed(2)).style("--balance-fill", `${Math.max(0, direction) * 60}%`).style("opacity", opacity);
        arrows.style("color", rhythmColor(value)).style("opacity", opacity).selectAll("path")
          .attr("d", `M${tail},0H${tip}M${wing},${-wingSpan}L${tip},0L${wing},${wingSpan}`);
      });
    }

    function stepBalances(now) {
      const elapsed = previousBalanceTime == null ? 16 : Math.max(0, now - previousBalanceTime);
      const blend = 1 - Math.exp(-elapsed / 82);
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

    function stopBalanceAnimation() {
      cancelAnimationFrame(balanceFrame);
      balanceFrame = 0;
      previousBalanceTime = undefined;
    }

    function updateBalanceValues(immediate) {
      const snap = immediate || reduced;
      if (snap && balanceFrame) stopBalanceAnimation();
      balances.forEach((balance) => {
        balance.target = sampleRhythmFlow(rhythmSeries[balance.id], rhythmHour);
        if (snap) balance.value = balance.target;
      });
      if (snap) paintBalances();
      else if (!balanceFrame && balances.some(({ value, target }) => value !== target)) {
        balanceFrame = requestAnimationFrame(stepBalances);
      }
    }

    function updateBalances(active, immediate = false) {
      balanceLayer.classed("is-visible", active);
      legendEl.hidden = lookKey === "rhythms" && !active;
      balanceActive = active;
      if (active) updateBalanceValues(immediate);
      else stopBalanceAnimation();
    }

    let look = {};          // what the map currently shows
    let lookKey = "";       // e.g. "flow-evening"
    let labels = [];        // [{ x, y (map units), text, value, el }]
    const routeLabelGuides = labelLayer.append("g").attr("aria-hidden", "true");

    function paintProfileSelection() {
      const focused = overview?.key === "groups" && selectedProfile !== null;
      const matches = ({ id }) => focused && areaProfiles.get(id) === selectedProfile;
      profileReset.hidden = !focused;
      areaSel.classed("is-profile-muted", (area) => focused && !matches(area));
      if (focused) areaSel.filter(matches).raise();
      legendEl.querySelectorAll("button[data-profile-legend]").forEach((item) => {
        const sameProfile = Number(item.dataset.profileLegend) === selectedProfile;
        item.classList.toggle("is-profile-active", focused && sameProfile);
        item.classList.toggle("is-profile-muted", focused && !sameProfile);
        item.setAttribute("aria-pressed", String(focused && sameProfile));
      });
      if (overview?.key === "groups") {
        svg.attr("aria-label", focused ? `${overview.mapLabel} · ${profileName(selectedProfile)}` : overview.mapLabel);
      }
    }

    function selectProfile(id) {
      selectedProfile = id;
      profileCards.forEach((card) => {
        const expanded = card.id === id;
        card.el.classList.toggle("is-open", expanded);
        card.button.setAttribute("aria-expanded", String(expanded));
        card.panel.setAttribute("aria-hidden", String(!expanded));
      });
      pickedArea = null;
      areaSel.classed("is-picked", false);
      tip.hide();
      showOverviewSelection();
      paintProfileSelection();
    }

    function showOverviewSelection() {
      const selected = legendEl.querySelector("[data-map-overview-selection]");
      if (!selected) return;
      selected.hidden = pickedArea == null;
      if (!selected.hidden) selected.textContent = `${displayName(pickedArea)} · ${look.tip(pickedArea)}`;
      const stationNote = legendEl.querySelector(".station-profile-note");
      if (stationNote) stationNote.hidden = !selected.hidden;
    }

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
      if (!overview) svg.attr("aria-label", base === "conclusion" ? "Full Chicago bike route at night with all eight stops marked in yellow." : routeMapLabel);
      const outline = new Set(next.outline || highlight);
      areaSel
        .style("fill", (d) => (next.fill ? next.fill(d.id) : null) || null)
        .classed("is-outlined", (d) => outline.has(d.id));
      areaSel.filter((d) => outline.has(d.id)).raise();
      stationPath.style("opacity", next.stations ? cssVar("--station-opacity") : 0);
      if (legendEl.dataset.html !== (next.legend || "")) {
        legendEl.dataset.html = next.legend || "";
        legendEl.innerHTML = next.legend || "";
      }
      if (overview) showOverviewSelection();
      if (base === "groups") paintProfileSelection();
      labels = (next.labels || highlight.map((id) => ({ id }))).map(({ id, value = "", visible = true, point, side, text = displayName(id) }) => {
        const anchor = stop?.labelAnchors?.[id];
        const [x, y] = point || (anchor ? projection(anchor) : areas.get(id).centroid);
        return { id, x, y, text, value, visible, balance: showBalances, anchored: Boolean(anchor), side };
      });
      routeLabelGuides.selectAll("line").data(labels.filter((label) => label.side), (label) => label.id).join("line")
        .attr("class", "route-label-guide").each(function (d) { d.guide = this; });
      const sel = labelLayer.selectAll("text").data(labels, (label) => label.id).join("text").attr("class", "map-label");
      sel.each(function (d) {
        const t = d3.select(this);
        t.text(d.text);
        if (d.side) t.text(null).selectAll("tspan").data(d.text.split(" / ")).join("tspan")
          .attr("dy", (_, i, lines) => i === 0 ? (lines.length > 1 ? -6 : 0) : 12).text((line) => line);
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
      .on("pointerleave", tip.hide)
      .on("click.overview", (_, { id }) => {
        if (!overview) return;
        if (overview.key === "groups") {
          const profile = areaProfiles.get(id);
          if (profile == null) return;
          selectProfile(profile);
        }
        tip.hide();
        pickedArea = id;
        areaSel.classed("is-picked", (d) => d.id === id).filter((d) => d.id === id).raise();
        showOverviewSelection();
      });
    legendEl.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-profile-legend]");
      if (overview?.key === "groups" && button) selectProfile(Number(button.dataset.profileLegend));
    });

    // ---------------------------------------------------------------- camera

    let size = { w: 1, h: 1 };
    let views = [];        // per stop: [cx, cy, width in map units]
    let heroView = null;
    let cityOverviewView = null;
    let overviewZoom = 0;
    let overviewFrame = 0;

    function pads(overviewAmount = 0) {
      if (MOBILE.matches) return { t: 50, r: lerp(14, size.w * 0.41, overviewAmount), b: lerp(34, 12, overviewAmount), l: 14 };
      return { t: 88, r: 52, b: 78, l: 32 };
    }
    function viewOf(v, p = pads()) {
      let b;
      if (v === "route") {
        const [x0, x1] = d3.extent(samples, (p) => p.x);
        const [y0, y1] = d3.extent(samples, (p) => p.y);
        b = [[x0, y0], [x1, y1]];
      } else if (v?.bounds) {
        b = v.bounds;
      } else if (v && v.areas) {
        const bs = v.areas.map((id) => areas.get(+id)).filter(Boolean).map((a) => a.bounds);
        b = [[d3.min(bs, (x) => x[0][0]), d3.min(bs, (x) => x[0][1])], [d3.max(bs, (x) => x[1][0]), d3.max(bs, (x) => x[1][1])]];
      } else if (v && v.center) {
        const c = projection(v.center);
        const half = ((v.km || 2) * unitsPerKm) / 2;
        b = [[c[0] - half, c[1] - half], [c[0] + half, c[1] + half]];
      } else b = path.bounds(geo);
      const availW = Math.max(40, size.w - p.l - p.r);
      const availH = Math.max(40, size.h - p.t - p.b);
      const margin = v && v.center ? 1 : 1.08;
      const bw = (b[1][0] - b[0][0]) * margin;
      const bh = (b[1][1] - b[0][1]) * margin;
      const fitWidth = Math.max(40, v === "route" ? size.w - 232 : availW - (v?.bounds ? 140 : 0));
      return [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2, Math.max(bw * availW / fitWidth, (bh * availW) / availH)];
    }
    function cameraFor(view, p) {
      const availW = Math.max(40, size.w - p.l - p.r);
      const availH = Math.max(40, size.h - p.t - p.b);
      const k = availW / view[2];
      return { k, tx: p.l + availW / 2 - view[0] * k, ty: p.t + availH / 2 - view[1] * k };
    }
    function measure() {
      const r = stage.getBoundingClientRect();
      const resized = r.width !== size.w || r.height !== size.h;
      size = { w: r.width, h: r.height };
      heroView = viewOf("city");
      cityOverviewView = viewOf("city", pads(1));
      views = stops.map((s) => viewOf(s === detour?.stop ? { bounds: detour.bounds } : s.view));
      if (resized && detour?.visible && detour.start) {
        tip.hide();
        const line = readingLine();
        if (!detourStarted(line) || detour.stop.el.getBoundingClientRect().top > line ||
            detour.end?.getBoundingClientRect().top <= line) {
          const top = detour.start.getBoundingClientRect().top;
          window.scrollBy({ top: top - line + 24, behavior: "instant" });
        }
      }
    }
    function interpolateView(start, end, amount) {
      return [
        lerp(start[0], end[0], amount),
        lerp(start[1], end[1], amount),
        start[2] * Math.pow(end[2] / start[2], amount),
      ];
    }

    // ---------------------------------------------------------------- one frame

    let frame = { pos: 0, view: null, minutes: 0 };
    function placeRouteLabels(sx, sy) {
      const top = MOBILE.matches ? 60 : 88;
      const bottom = size.h - 17;
      [-1, 1].forEach((side) => {
        const column = labels.filter((label) => label.side === side).sort((a, b) => a.y - b.y);
        const spacing = 21;
        let previous = top - spacing;
        column.forEach((label, index) => {
          const stopY = sy(label.y);
          const y = clamp(stopY, previous + spacing, bottom - (column.length - index - 1) * spacing);
          previous = y;
          const minY = Math.min(stopY, y - 12);
          const maxY = Math.max(stopY, y + 12);
          const edge = d3.max(samples, (point) => {
            const py = sy(point.y);
            return py >= minY && py <= maxY ? side * point.x : undefined;
          }) ?? side * label.x;
          const x = sx(side * edge) + side * 10;
          d3.select(label.el).attr("x", x).attr("y", y + 4)
            .style("text-anchor", side < 0 ? "end" : "start").selectAll("tspan").attr("x", x);
          d3.select(label.guide).attr("x1", sx(label.x)).attr("y1", stopY)
            .attr("x2", x - side * 4).attr("y2", y);
        });
      });
    }

    function drawFrame() {
      if (!frame.view) return;
      const view = overviewZoom ? interpolateView(frame.view, cityOverviewView, overviewZoom) : frame.view;
      const c = cameraFor(view, pads(overviewZoom));
      cam.attr("transform", `translate(${c.tx},${c.ty}) scale(${c.k})`);
      const sx = (x) => x * c.k + c.tx;
      const sy = (y) => y * c.k + c.ty;

      // the part of the route already ridden
      const p = pointAt(frame.pos);
      let d = "";
      const step = c.k > 3 ? 1 : c.k > 1.5 ? 2 : 4; // fewer points when zoomed out
      for (let i = 0; i <= p.i;) {
        d += `${i ? "L" : "M"}${samples[i].x.toFixed(3)},${samples[i].y.toFixed(3)}`;
        i = fullDockSample != null && i < fullDockSample && i + step > fullDockSample ? fullDockSample : i + step;
      }
      d += `${d ? "L" : "M"}${p.x.toFixed(3)},${p.y.toFixed(3)}`;
      if (p.i === 0 && frame.pos === 0) d += "l0.001,0";
      done.attr("d", d);

      bike.attr("transform", `translate(${sx(p.x)},${sy(p.y)})`);
      dotSel
        .attr("cx", (s) => sx(samples[s.pos].x)).attr("cy", (s) => sy(samples[s.pos].y))
        .classed("is-passed", (s) => s.pos <= frame.pos + 0.01);
      // Starts when the bike pulls up for dinner, ends soon after it rides on.
      const pastDinner = dinnerStop ? frame.pos - dinnerStop.pos : NaN;
      littleItaly.place(sx(taylorStreet[0]), sy(taylorStreet[1]) - 6, MOBILE.matches ? 0.95 : 1.15);
      littleItaly.toggle(lookKey === "incomeProfiles" && !overviewZoom
        && Math.abs(pastDinner) < (littleItaly.visible() ? 25 : 0.5));
      const showDetour = detour?.visible && !overview && !overviewZoom;
      if (showDetour) {
        fullStation.show(detour.progress, {
          path: detour.path,
          ridden: (frame.pos - detour.pos) / (detour.stop.pos - detour.pos),
          unit: Math.min(1, size.w / 435, size.h / 280) / c.k,
        });
      } else fullStation.hide();
      if (lookKey === "rhythms") {
        balanceMarks.attr("transform", ({ point: [x, y] }) => `translate(${sx(x)},${sy(y)})`);
      }
      // labels: most important first, skip the ones that would overlap or leave the map
      const bikeBox = { x0: sx(p.x) - 13, x1: sx(p.x) + 13, y0: sy(p.y) - 13, y1: sy(p.y) + 13 };
      const hits = (a, b) => !(a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1);
      const placed = [bikeBox];
      if (lookKey === "conclusion") placeRouteLabels(sx, sy);
      else labels.forEach((l) => {
        l.el.style.removeProperty("text-anchor");
        const ax = sx(l.x);
        // keep a name on the map when its area is only partly in view
        const x = ax > 0 && ax < size.w ? clamp(ax, l.w / 2 + 6, size.w - l.w / 2 - 6) : ax;
        const y = sy(l.y) + (l.balance ? MOBILE.matches ? 33 : 49 : 0);
        const boxAt = (cy) => ({ x0: x - l.w / 2, x1: x + l.w / 2, y0: cy - 9, y1: cy + 9 });
        const belowBike = hits(boxAt(y), bikeBox) ? bikeBox.y1 + 12 : y;
        // Give explicitly placed labels a few nearby slots before hiding them.
        const candidates = l.anchored ? [y, y - 22, y + 22, y - 40, y + 40, belowBike] : [belowBike];
        const position = l.visible && !showDetour ? candidates.find((cy) => {
          const box = boxAt(cy);
          return box.x0 > 4 && box.x1 < size.w - 4 && box.y0 > 4 && box.y1 < size.h - 4
            && placed.every((b) => !hits(box, b));
        }) : undefined;
        const show = position !== undefined;
        if (show) placed.push(boxAt(position));
        l.el.setAttribute("x", x.toFixed(1));
        l.el.setAttribute("y", ((position ?? y) + 4).toFixed(1));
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

    function updateOverviewZoom() {
      cancelAnimationFrame(overviewFrame);
      const end = overview ? 1 : 0;
      if (reduced || overviewZoom === end) {
        overviewZoom = end;
        overviewFrame = 0;
        drawFrame();
        return;
      }
      const start = overviewZoom;
      const started = performance.now();
      const animate = (now) => {
        const progress = clamp((now - started) / 540, 0, 1);
        overviewZoom = lerp(start, end, ease(progress));
        drawFrame();
        overviewFrame = progress < 1 ? requestAnimationFrame(animate) : 0;
      };
      overviewFrame = requestAnimationFrame(animate);
    }

    function setOverview(next) {
      clearStationPreview();
      if (overview) {
        overview.onClose?.();
        overview.button.setAttribute("aria-expanded", "false");
        overview.action.textContent = overview.caption;
      }
      overview = next;
      overviewContinueLabel.textContent = overview?.key === "stations" && conclusion ? "Go to Conclusion" : "Continue ride";
      if (overview) {
        overview.button.setAttribute("aria-expanded", "true");
        overview.action.textContent = "Close neighborhood map";
      }
      overviewControls.hidden = !overview;
      overviewOptions.forEach(({ group }, key) => { group.hidden = !availableOverviews[key] || key !== overview?.key; });
      stage.classList.toggle("is-map-overview", Boolean(overview));
      svg.attr("data-map-overview", overview?.key || null).attr("aria-label", overview?.mapLabel || routeMapLabel);
      if (overview?.key === "stations") legendEl.tabIndex = 0;
      else legendEl.removeAttribute("tabindex");
      pickedArea = null;
      areaSel.classed("is-picked", false);
      paintProfileSelection();
      tip.hide();
      updateOverviewZoom();
      if (next?.key === "stations") {
        const options = overviewOptions.get("stations");
        selectOverviewMode(options, options.buttons.find((button) => button.dataset.overviewMode === "original"));
        stationPreviewTimer = setTimeout(() => showStationPreview(next, options), 1000);
      }
    }

    function focusStory(target) {
      if (!target) return;
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }

    function selectOverviewMode(options, button) {
      options.selected = button;
      options.group.style.setProperty("--segment-index", String(options.buttons.indexOf(button)));
      options.buttons.forEach((option) => option.setAttribute("aria-pressed", String(option === button)));
    }

    function clearStationPreview() {
      clearTimeout(stationPreviewTimer);
      stationLifts.forEach((animation) => animation.cancel());
    }

    function showStationPreview(entry, options) {
      if (overview !== entry) return;
      const changes = new Map(stationChanges.map(([id, change]) => [Number(id), change]));
      const lifting = areaSel.filter(({ id }) => !reduced && changes.has(id));
      lifting.classed("is-lifting", true);
      // The only change is between the original profiles and the first availability run.
      selectOverviewMode(options, options.buttons.find((button) => button.dataset.overviewMode === "known"));
      update();
      if (overview !== entry) {
        lifting.classed("is-lifting", false);
        return;
      }

      lifting.each(function ({ id }) {
        const { original, available } = changes.get(id);
        const from = profiles.get(original).color;
        const to = profiles.get(available).color;
        const matrix = this.getScreenCTM();
        const scale = matrix ? Math.hypot(matrix.a, matrix.b) : 1;
        const rise = (MOBILE.matches ? 28 : 48) / scale;
        const lifted = `translate(${rise / 4}px, ${-rise}px) scale(1.55)`;
        const animation = this.animate([
          { transform: "none", fill: from, filter: "none", easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
          { transform: lifted, fill: from, filter: `drop-shadow(0 ${rise / 4}px ${rise / 3}px #000a)`, offset: 0.32 },
          { transform: lifted, fill: to, filter: `drop-shadow(0 ${rise / 4}px ${rise / 3}px #000a)`, offset: 0.55, easing: "cubic-bezier(0.55, 0, 0.35, 1)" },
          { transform: "none", fill: to, filter: "none" },
        ], { duration: 1350 });
        const cleanup = () => {
          this.classList.remove("is-lifting");
          stationLifts.delete(animation);
        };
        stationLifts.add(animation);
        animation.onfinish = cleanup;
        animation.oncancel = cleanup;
      });
    }

    function readingLine() {
      const vh = window.innerHeight;
      if (!MOBILE.matches) return vh * 0.62;
      const sh = stage.getBoundingClientRect().height;
      return sh + (vh - sh) * 0.55;
    }

    function detourStarted(line) {
      const threshold = MOBILE.matches ? Math.max(line, window.innerHeight - 80) : line;
      return !detour.start || detour.start.getBoundingClientRect().top <= threshold;
    }

    function update() {
      const vh = window.innerHeight;
      const line = readingLine();
      let act = -1;
      const tops = stops.map((s) => s.el.getBoundingClientRect().top);
      tops.forEach((top, index) => { if (top <= line) act = index; });

      const next = act + 1;
      const distance = clamp(vh * 0.48, 180, 440);
      const inTransition = !reduced && next < stops.length && tops[next] < line + distance;
      const amount = inTransition ? ease(1 - (tops[next] - line) / distance) : 0;
      const from = stops[Math.max(act, 0)];
      const to = inTransition ? stops[next] : from;
      frame = {
        pos: lerp(from.pos, to.arrival ?? to.pos, amount),
        minutes: from.minutes != null && to.minutes != null
          ? lerp(from.minutes, to.minutes, amount)
          : from.minutes,
        view: interpolateView(views[act] || heroView, views[inTransition ? next : act] || heroView, amount),
      };

      if (detour) {
        const atStation = stops[act] === detour.stop;
        const reachedDetour = detourStarted(line);
        const showDetour = atStation && reachedDetour && !overview &&
          (!detour.end || detour.end.getBoundingClientRect().top > line);
        updateDetour(showDetour);
        if (showDetour) frame.pos = detourPos();
        else if (atStation && !reachedDetour && !overview) frame.pos = detour.pos;
      }

      const scrollY = window.scrollY;
      const movingDown = scrollY > previousScrollY;
      if (movingDown) {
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
      if (overview) {
        const sameStop = stop?.key === overview.key;
        if (!sameStop || (movingDown && overview.end.getBoundingClientRect().top <= line)) {
          const mapHadFocus = overviewControls.contains(document.activeElement) || legendEl.contains(document.activeElement);
          const resume = sameStop ? overview.end : stop?.el.querySelector("h2");
          setOverview(null);
          if (mapHadFocus) focusStory(resume);
        } else {
          const mode = overviewOptions.get(overview.key)?.selected.dataset.overviewMode || "city";
          key = `${overview.key}-${mode}`;
        }
      }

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
      } else drawFrame();
    }

    // Scroll events arrive at most once per frame, so the page is updated right away:
    // nothing to catch up with if the browser is slow to give us an animation frame.
    const requestUpdate = update;
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", () => { measure(); requestUpdate(); });
    if (window.ResizeObserver) new ResizeObserver(() => {
      measure();
      if (balanceActive) paintBalances();
      requestUpdate();
    }).observe(stage);
    MOTION.addEventListener("change", (ev) => {
      reduced = FORCE_REDUCED || ev.matches;
      if (reduced) stationLifts.forEach((animation) => animation.cancel());
      if (balanceActive) updateBalances(true, true);
      if (overviewFrame) updateOverviewZoom();
      document.documentElement.classList.toggle("reduced", reduced);
      rain.toggle(document.body.dataset.light === "rain");
      requestUpdate();
    });

    // ---------------------------------------------------------------- rain

    const rain = (function () {
      const canvas = document.querySelector("[data-ride-rain]");
      const ctx = canvas && canvas.getContext("2d");
      let drops = [];
      let emitting = false;
      let raf = 0;
      let last = 0;
      let width = 0;
      let height = 0;
      let lightning = null;
      let lightningPlayed = false;
      const randomX = () => Math.random() * (width + 200) - 100;

      function lightningChannels() {
        const random = d3.randomLcg(0.41);

        function channel(anchors, weight) {
          let points = anchors.map(([x, y]) => [x * width, y * height]);
          // Subdivide each bend with smaller offsets along the perpendicular.
          for (let detail = 0; detail < 4; detail++) {
            const refined = [points[0]];
            for (let i = 1; i < points.length; i++) {
              const [x1, y1] = points[i - 1];
              const [x2, y2] = points[i];
              const offset = (random() - 0.5) * 0.47;
              refined.push([(x1 + x2) / 2 + (y2 - y1) * offset, (y1 + y2) / 2 - (x2 - x1) * offset], points[i]);
            }
            points = refined;
          }
          const path = new Path2D();
          path.moveTo(...points[0]);
          for (let i = 1; i < points.length; i++) {
            path.lineTo(...points[i]);
          }
          const strokes = [
            { color: "#ffffff", opacity: 0.18, width: 12 * weight + 0.8, blur: 18 },
            { color: "#ffffff", opacity: 0.39, width: 6 * weight + 0.4, blur: 5 },
            { color: "#ffffff", opacity: 1, width: 3.5 * weight + 0.2, blur: 0 },
          ];
          if (weight < 1) strokes.forEach((stroke) => {
            const taper = ctx.createLinearGradient(...points[0], ...points.at(-1));
            taper.addColorStop(0, stroke.color);
            taper.addColorStop(0.58, stroke.color);
            taper.addColorStop(1, `${stroke.color}00`);
            stroke.color = taper;
          });
          return { path, strokes };
        }

        const trunk = [[0.89, -0.05], [0.79, 0.14], [0.69, 0.22], [0.72, 0.28], [0.54, 0.41],
          [0.48, 0.55], [0.35, 0.62], [0.37, 0.69], [0.19, 0.83], [0.12, 0.92], [-0.04, 1.04]];
        const east = [trunk[2], [0.84, 0.29], [0.85, 0.36], [0.94, 0.43], [1.03, 0.59]];
        const west = [trunk[4], [0.38, 0.40], [0.27, 0.47], [0.18, 0.52], [0.11, 0.63], [-0.02, 0.69]];
        const south = [trunk[6], [0.52, 0.67], [0.55, 0.75], [0.68, 0.81], [0.72, 0.94]];
        return [
          channel(trunk, 1),
          channel(east, 0.46),
          channel(west, 0.55),
          channel(south, 0.42),
          channel([trunk[1], [0.69, 0.11], [0.62, 0.15], [0.52, 0.13]], 0.24),
          channel([east[2], [0.82, 0.47], [0.88, 0.54]], 0.2),
          channel([west[2], [0.25, 0.61], [0.16, 0.74], [0.20, 0.81]], 0.25),
          channel([south[2], [0.48, 0.84], [0.51, 0.94]], 0.19),
          channel([trunk[8], [0.14, 0.77], [0.05, 0.83]], 0.21),
        ];
      }

      function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (lightning) lightning.channels = null;
        if (emitting) {
          const n = Math.round((width * height) / 9000);
          drops = d3.range(n).map(() => ({
            x: randomX(), y: Math.random() * height,
            len: 10 + Math.random() * 16, speed: 520 + Math.random() * 380, a: 0.1 + Math.random() * 0.2,
          }));
        }
      }

      function stop() {
        cancelAnimationFrame(raf);
        raf = 0;
        drops = [];
        ctx.clearRect(0, 0, width, height);
        canvas.classList.remove("is-falling");
      }

      function drawLightning(now) {
        if (!lightning || now < lightning.at) return;
        const elapsed = now - lightning.at;
        const duration = 210;
        const peak = 32;
        if (elapsed >= duration) {
          lightning = null;
          return;
        }

        lightningPlayed = true;
        lightning.channels ??= lightningChannels();
        const fade = (1 - Math.max(0, elapsed - peak) / (duration - peak)) ** 2;
        const x = width * 0.5;
        const y = height * 0.44;

        ctx.save();
        // A soft cloud shadow gives the white discharge contrast on the pale map.
        const cloud = ctx.createRadialGradient(x, y, 0, x, y, Math.hypot(width, height) * 0.66);
        cloud.addColorStop(0, "#20273552");
        cloud.addColorStop(0.58, "#20273525");
        cloud.addColorStop(1, "#20273500");
        ctx.globalAlpha = fade;
        ctx.fillStyle = cloud;
        ctx.fillRect(0, 0, width, height);
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.shadowColor = "#ffffff";
        lightning.channels.forEach(({ path, strokes }) => {
          strokes.forEach(({ color, opacity, width, blur }) => {
            ctx.globalAlpha = fade * opacity;
            ctx.strokeStyle = color;
            ctx.shadowBlur = blur;
            ctx.lineWidth = width;
            ctx.stroke(path);
          });
        });
        ctx.restore();
      }

      function tick(now) {
        const dt = Math.min(0.05, (now - last) / 1000 || 0);
        last = now;
        ctx.clearRect(0, 0, width, height);
        ctx.lineWidth = 1;
        ctx.lineCap = "round";
        ctx.strokeStyle = cssVar("--ink") || "#161c28";
        let remaining = false;
        drops.forEach((d) => {
          d.y += d.speed * dt;
          d.x -= d.speed * dt * 0.18;
          if (emitting && d.y > height + 20) {
            d.y = -d.len;
            d.x = randomX();
          }
          if (d.y >= height) return;
          remaining = true;
          ctx.globalAlpha = d.a;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - d.len * 0.18, d.y + d.len);
          ctx.stroke();
        });
        drawLightning(now);

        // Let the existing drops finish falling after their source is turned off.
        if (emitting || remaining) raf = requestAnimationFrame(tick);
        else stop();
      }

      function toggle(on) {
        if (!ctx) return;
        if (reduced || document.hidden) {
          lightning = null;
          emitting = false;
          if (raf) stop();
          return;
        }
        if (!on) lightning = null;
        else if (!emitting && !lightningPlayed) {
          lightning = { at: performance.now() + 560, channels: null };
        }
        emitting = on;
        if (!emitting || raf) return;
        resize();
        canvas.classList.add("is-falling");
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
      window.addEventListener("resize", () => { if (raf) resize(); });
      document.addEventListener("visibilitychange", () => toggle(document.body.dataset.light === "rain"));
      return { toggle };
    })();

    // ---------------------------------------------------------------- what the charts can use

    const api = {
      d3, data, tip, displayName, escapeHtml, sampleRhythmFlow, rhythmColor,
      profileName,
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
      setRhythmHour(hour, { immediate = false } = {}) {
        rhythmHour = hour;
        if (balanceActive) updateBalanceValues(immediate);
      },
    };
    window.Ride = api;

    const availableOverviews = {
      rain: rainAvailable,
      income: data.areas.length > 0,
      groups: profiles.size > 0,
      stations: Boolean(data.stationAvailability && profiles.size),
    };
    const overviewEntries = new Map();
    stops.forEach(({ key, el }) => {
      const button = el.querySelector("[data-map-overview-open]");
      const resume = el.querySelector("[data-map-overview-resume]");
      const end = el.querySelector("[data-map-overview-end]");
      if (!button || !resume || !end || !availableOverviews[key]) return;
      const action = button.querySelector("[data-map-overview-action]");
      const mapLabel = `Citywide map of Chicago · ${el.querySelector("h2").textContent}`;
      const entry = { key, button, resume, end, action, mapLabel, caption: action.textContent };
      overviewEntries.set(key, entry);
      button.hidden = false;
      button.addEventListener("click", () => {
        const closing = overview === entry;
        setOverview(closing ? null : entry);
        update();
        if (overview) {
          const options = overviewOptions.get(key);
          const firstControl = options && !options.group.hidden ? options.selected : overviewContinue;
          firstControl.focus({ preventScroll: true });
        }
      });
    });
    const groupsEntry = overviewEntries.get("groups");
    if (groupsEntry) {
      const explorer = groupsEntry.button.closest(".stop").querySelector("[data-profile-cards]");
      if (explorer) {
        explorer.querySelectorAll("[data-profile-id]").forEach((el) => {
          const id = Number(el.dataset.profileId);
          const profile = profiles.get(id);
          const title = el.querySelector("h4");
          if (!profile || !title) return;

          const button = document.createElement("button");
          button.type = "button";
          button.className = "profile-card__toggle";
          button.setAttribute("aria-expanded", "false");
          button.setAttribute("aria-controls", `profile-details-${id}`);
          button.innerHTML = `<span class="profile-card__dot" aria-hidden="true"></span><span>
            ${escapeHtml(title.textContent)}<span class="profile-card__meta">Cluster ${id} · ${profile.count} ${profile.count === 1 ? "area" : "areas"}</span>
            </span><span class="profile-card__chevron" aria-hidden="true">+</span>`;

          const panel = document.createElement("div");
          panel.id = `profile-details-${id}`;
          panel.className = "profile-card__body";
          panel.setAttribute("aria-hidden", "true");
          const content = document.createElement("div");
          content.className = "profile-card__body-inner";
          content.append(...Array.from(el.childNodes).filter((node) => node !== title));
          panel.append(content);
          title.replaceChildren(button);
          el.append(panel);
          el.style.setProperty("--profile-color", profile.color);
          profileCards.push({ id, el, button, panel });

          button.addEventListener("click", () => {
            const next = selectedProfile === id ? null : id;
            selectProfile(next);
            if (next !== null && overview?.key !== "groups") {
              setOverview(groupsEntry);
              update();
            }
          });
        });
        explorer.classList.add("is-enhanced");
        groupsEntry.onClose = () => selectProfile(null);
        profileReset.addEventListener("click", () => {
          selectProfile(null);
          overviewContinue.focus({ preventScroll: true });
        });
      }
    }
    overviewOptions.forEach((options) => {
      options.buttons.forEach((button) => button.addEventListener("click", () => {
        if (overview?.key === "stations") clearStationPreview();
        selectOverviewMode(options, button);
        tip.hide();
        update();
      }));
    });
    overviewContinue.addEventListener("click", () => {
      if (!overview) return;
      const destination = overview.key === "stations" && conclusion ? conclusion : overview.resume;
      setOverview(null);
      update();
      focusStory(destination === conclusion ? conclusion.querySelector("h2") : destination);
      if (destination === conclusion) history.replaceState(null, "", "#conclusion");
      destination.scrollIntoView({ behavior: reduced ? "instant" : "smooth" });
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !overview) return;
      const { button } = overview;
      setOverview(null);
      update();
      button.focus({ preventScroll: true });
    });

    measure();
    document.querySelectorAll("[data-chart]").forEach((el) => {
      const make = (window.RideCharts || {})[el.dataset.chart];
      if (!make) { console.warn(`No chart called "${el.dataset.chart}" in charts.js.`); return; }
      try {
        make(el, api);
        if (el.dataset.source) {
          const source = document.createElement("a");
          source.className = "chart-source";
          source.textContent = "Notebook figure";
          const arrow = document.createElement("span");
          arrow.textContent = "↗";
          arrow.setAttribute("aria-hidden", "true");
          source.appendChild(arrow);
          source.title = "Open notebook figure in a new tab";
          source.setAttribute("aria-label", source.title);
          source.href = el.dataset.source;
          source.target = "_blank";
          source.rel = "noopener";
          el.appendChild(source);
        }
      } catch (err) { console.error(`Chart "${el.dataset.chart}" failed`, err); }
    });
    // charts change the height of the page, so measure again once they are in
    update();
    if (window.location.hash) {
      const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (target) target.scrollIntoView({ behavior: "instant" });
    }
    requestUpdate();
  }
})();
