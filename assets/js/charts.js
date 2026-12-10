/*
 * The chart of each stop. A <div class="chart" data-chart="NAME"></div> in index.md is filled by
 * RideCharts[NAME](el, ride), where `ride` is the object built in ride.js (data, route, helpers).
 *
 * House rules (so the charts read as one family):
 *   - Two data hues only: blue and orange, through the CSS classes f-blue / s-blue / f-orange / s-orange.
 *     Rider types keep their color everywhere: Subscriber = blue, Customer = orange.
 *   - Text is never colored; marks are thin; labels sit on the marks; every chart has
 *     "Show the numbers" underneath.
 *   - A data block with "placeholder": true in story_data.json gets a PLACEHOLDER DATA flag
 *     automatically. Remove the flag by replacing the data and deleting that line.
 */
(function () {
  "use strict";

  const charts = (window.RideCharts = {});
  const RIDERS = { Subscriber: "blue", Customer: "orange" };
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  // ---------------------------------------------------------------- shared pieces

  function el(tag, cls, html) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (html != null) node.innerHTML = html;
    return node;
  }

  /** Title, subtitle and (if needed) the placeholder flag. Returns the element to draw in. */
  function frame(root, { title, sub, block }) {
    root.innerHTML = "";
    const head = el("div", "chart__head");
    if (block && block.placeholder) {
      head.appendChild(el("p", "placeholder-flag", "Placeholder data"));
      head.appendChild(el("p", "placeholder-note", block.note || "These values are stand-ins, not our results."));
    }
    if (title) head.appendChild(el("p", "chart__title", title));
    if (sub) head.appendChild(el("p", "chart__sub", sub));
    root.appendChild(head);
    const body = el("div", "chart__body");
    root.appendChild(body);
    return body;
  }

  /** The numbers behind a chart, as a table anyone can read. */
  function tableView(root, tables) {
    const details = el("details", "table-view");
    details.appendChild(el("summary", null, "Show the numbers"));
    tables.forEach(({ caption, columns, rows }) => {
      const wrap = el("div", "scroll");
      const table = el("table");
      if (caption) table.appendChild(el("caption", null, caption));
      const thead = el("thead");
      thead.appendChild(el("tr", null, columns.map((c) => `<th scope="col"${c.num ? ' class="num"' : ""}>${c.label}</th>`).join("")));
      table.appendChild(thead);
      const tbody = el("tbody");
      rows.forEach((r) => tbody.appendChild(el("tr", null, r.map((v, i) => `<td${columns[i].num ? ' class="num"' : ""}>${v}</td>`).join(""))));
      table.appendChild(tbody);
      wrap.appendChild(table);
      details.appendChild(wrap);
    });
    root.appendChild(details);
  }

  /** Calls draw(width) now and whenever the available width changes. */
  function responsive(node, draw) {
    let last = 0;
    const run = () => {
      const w = Math.round(node.clientWidth);
      if (w > 0 && w !== last) { last = w; draw(w); }
    };
    run();
    if (window.ResizeObserver) new ResizeObserver(run).observe(node);
    else window.addEventListener("resize", run);
  }

  function svgIn(d3, node, width, height, label) {
    d3.select(node).selectAll("svg").remove();
    return d3.select(node).append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .attr("width", width).attr("height", height)
      .attr("role", "img").attr("aria-label", label);
  }

  // ---------------------------------------------------------------- stop 1: daily rhythms

  charts.rhythm = function (root, ride) {
    const { d3, data } = ride;
    const block = data.rhythm;
    const ids = Object.keys(block.areas);
    const hourLabel = (h) => `${DAYS[Math.floor(h / 24)]} ${String(h % 24).padStart(2, "0")}:00`;
    let hour = 104; // Friday 08:00
    let playing = !ride.isReduced();
    let timer = null;
    let active = false;

    const body = frame(root, {
      title: "Bikes arriving minus bikes leaving, every hour of the week",
      sub: "As a share of all trips touching the area. Above the line more bikes arrive than leave; below it, more leave.",
      block,
    });
    const controls = el("div", "controls");
    const play = el("button", "btn");
    play.type = "button";
    const sliderWrap = el("label", "grow");
    const slider = el("input");
    slider.type = "range"; slider.min = 0; slider.max = 167; slider.step = 1; slider.value = hour;
    slider.setAttribute("aria-label", "Hour of the week");
    sliderWrap.appendChild(slider);
    controls.appendChild(play);
    controls.appendChild(sliderWrap);
    const status = el("p", "chart__status");
    status.setAttribute("aria-live", "off");
    const plot = el("div");
    body.appendChild(controls);
    body.appendChild(status);
    body.appendChild(plot);
    if (ride.isReduced()) play.hidden = true;

    let updatePlayhead = () => {};
    const maxAbs = Math.max(0.3, d3.max(ids, (id) => d3.max(block.areas[id], Math.abs)) * 1.15);

    responsive(plot, (width) => {
      const panelH = 96, gap = 34, top = 20, bottom = 22;
      const height = top + ids.length * panelH + (ids.length - 1) * gap + bottom;
      const svg = svgIn(d3, plot, width, height, "Net flow of bikes over the 168 hours of the week, one panel per area.");
      const x = d3.scaleLinear().domain([0, 167]).range([0, width]);
      const defs = svg.append("defs");
      const heads = [];
      ids.forEach((id, i) => {
        const y0 = top + i * (panelH + gap);
        const y = d3.scaleLinear().domain([-maxAbs, maxAbs]).range([y0 + panelH, y0]);
        const g = svg.append("g");
        d3.range(1, 7).forEach((d) => g.append("line").attr("class", "grid").attr("x1", x(d * 24)).attr("x2", x(d * 24)).attr("y1", y0).attr("y2", y0 + panelH));
        const uid = `rh-${id}-${Math.random().toString(36).slice(2, 7)}`;
        defs.append("clipPath").attr("id", `${uid}-up`).append("rect").attr("x", 0).attr("y", y0).attr("width", width).attr("height", y(0) - y0);
        defs.append("clipPath").attr("id", `${uid}-down`).append("rect").attr("x", 0).attr("y", y(0)).attr("width", width).attr("height", y0 + panelH - y(0));
        const area = d3.area().x((v, h) => x(h)).y0(y(0)).y1((v) => y(v)).curve(d3.curveMonotoneX);
        g.append("path").attr("class", "f-blue wash").attr("clip-path", `url(#${uid}-up)`).attr("d", area(block.areas[id]));
        g.append("path").attr("class", "f-orange wash").attr("clip-path", `url(#${uid}-down)`).attr("d", area(block.areas[id]));
        g.append("line").attr("class", "axis").attr("x1", 0).attr("x2", width).attr("y1", y(0)).attr("y2", y(0));
        g.append("path").attr("class", "line s-ink").attr("d", d3.line().x((v, h) => x(h)).y((v) => y(v)).curve(d3.curveMonotoneX)(block.areas[id]));
        g.append("text").attr("class", "strong").attr("x", 0).attr("y", y0 - 8).text(ride.displayName(+id));
        if (i === 0) {
          g.append("text").attr("class", "halo").attr("x", width).attr("y", y0 + 12).attr("text-anchor", "end").text("more arrive ↑");
          g.append("text").attr("class", "halo").attr("x", width).attr("y", y0 + panelH - 4).attr("text-anchor", "end").text("more leave ↓");
        }
        heads.push({ y, id, dot: null });
      });
      DAYS.forEach((d, i) => svg.append("text").attr("x", x(i * 24 + 12)).attr("y", height - 6).attr("text-anchor", "middle").text(d));
      const head = svg.append("g");
      const headLine = head.append("line").attr("class", "s-ink").attr("stroke-width", 1).attr("y1", top).attr("y2", height - bottom);
      heads.forEach((h) => { h.dot = head.append("circle").attr("class", "f-ink ring").attr("r", 4.5); });
      updatePlayhead = () => {
        headLine.attr("x1", x(hour)).attr("x2", x(hour));
        heads.forEach((h) => h.dot.attr("cx", x(hour)).attr("cy", h.y(block.areas[h.id][hour])));
      };
      updatePlayhead();
      svg.append("rect").attr("class", "hit").attr("width", width).attr("height", height)
        .on("pointermove pointerdown", (event) => {
          const h = Math.round(x.invert(d3.pointer(event)[0]));
          setPlaying(false);
          setHour(Math.max(0, Math.min(167, h)));
        });
    });

    function describe() {
      const parts = ids.map((id) => {
        const v = block.areas[id][hour];
        const word = Math.abs(v) < 0.03 ? "in balance" : v > 0 ? "filling up" : "emptying";
        return `${ride.displayName(+id)} ${word}`;
      });
      status.innerHTML = `<strong>${hourLabel(hour)}</strong> · ${parts.join(", ")}`;
    }
    function setHour(h, fromSlider) {
      hour = h;
      if (!fromSlider) slider.value = h;
      slider.setAttribute("aria-valuetext", hourLabel(h));
      updatePlayhead();
      describe();
      ride.setLook("rhythms", { hour });
    }
    function setPlaying(on) {
      playing = on && !ride.isReduced();
      play.textContent = playing ? "Pause" : "Play the week";
      play.setAttribute("aria-pressed", String(playing));
      clearInterval(timer);
      if (playing && active) timer = setInterval(() => setHour((hour + 1) % 168), 110);
    }
    play.addEventListener("click", () => setPlaying(!playing));
    slider.addEventListener("input", () => { setPlaying(false); setHour(+slider.value, true); });
    ride.onActive((key) => {
      active = key === "rhythms";
      setPlaying(playing);
    });
    ride.onLook((key, params) => { if (key === "rhythms" && !params) ride.setLook("rhythms", { hour }); });
    setPlaying(playing);
    describe();

    tableView(root, [{
      caption: block.placeholder ? "Placeholder values" : null,
      columns: [{ label: "Hour" }, ...ids.map((id) => ({ label: ride.displayName(+id), num: true }))],
      rows: d3.range(168).map((h) => [hourLabel(h), ...ids.map((id) => d3.format("+.2f")(block.areas[id][h]))]),
    }]);
  };

  // ---------------------------------------------------------------- stop 2: where bikes end up

  charts.flow = function (root, ride) {
    const { d3, data, fmt, tip } = ride;
    const windows = data.flow.windows;
    const byYear = data.flow.byYear || {};
    const years = Array.from(new Set(Object.values(byYear).flatMap((w) => Object.keys(w)))).sort();
    let win = "morning";
    let year = "all";

    const body = frame(root, {
      title: "Where the bikes would end up if one time of day repeated forever",
      sub: `Long-run share of all bikes, for ${Object.keys(windows.morning.share).length > 8 ? "the eight areas with the largest shares" : "the eight areas in our notebook's table"}. Weekdays, 2013 to 2019.`,
    });
    const controls = el("div", "controls");
    const seg = el("div", "segmented");
    seg.setAttribute("role", "group");
    seg.setAttribute("aria-label", "Time of day shown on the map");
    const buttons = {};
    [["morning", "Mornings"], ["evening", "Evenings"]].forEach(([key, text]) => {
      const b = el("button", null, text);
      b.type = "button";
      b.addEventListener("click", () => { win = key; push(); });
      buttons[key] = b;
      seg.appendChild(b);
    });
    controls.appendChild(seg);
    const yearLabel = el("label", null, "Map year ");
    const select = el("select");
    select.appendChild(new Option("2013 to 2019", "all"));
    years.forEach((y) => select.appendChild(new Option(y, y)));
    select.addEventListener("change", () => { year = select.value; push(); });
    yearLabel.appendChild(select);
    if (years.length) controls.appendChild(yearLabel);
    const status = el("p", "chart__status");
    const legend = el("div", "chart__legend",
      '<span class="legend-item"><span class="legend-swatch is-ring"></span>mornings, 7 to 10 a.m.</span>' +
      '<span class="legend-item"><span class="legend-swatch is-blue"></span>evenings, 4 to 7 p.m.</span>');
    const plot = el("div");
    body.appendChild(controls);
    body.appendChild(status);
    body.appendChild(legend);
    body.appendChild(plot);

    const rows = Object.keys(windows.morning.share)
      .map((id) => ({ id: +id, name: ride.displayName(+id), morning: windows.morning.share[id], evening: windows.evening.share[id] }))
      .filter((r) => r.evening != null)
      .sort((a, b) => Math.max(b.morning, b.evening) - Math.max(a.morning, a.evening))
      .slice(0, 8) // the chart keeps the eight largest, the map shows every area exported
      .sort((a, b) => b.morning - a.morning);
    let restyle = () => {};

    responsive(plot, (width) => {
      const gutter = 112, right = 34, rowH = 27, top = 20;
      const height = top + rows.length * rowH + 4;
      const svg = svgIn(d3, plot, width, height, "Long-run share of bikes in eight areas, weekday mornings against weekday evenings.");
      const x = d3.scaleLinear().domain([0, 0.45]).range([gutter, width - right]);
      [0, 0.1, 0.2, 0.3, 0.4].forEach((t) => {
        svg.append("line").attr("class", "grid").attr("x1", x(t)).attr("x2", x(t)).attr("y1", top - 4).attr("y2", height);
        svg.append("text").attr("class", "tick-label").attr("x", x(t)).attr("y", 9).attr("text-anchor", "middle").text(`${Math.round(t * 100)}%`);
      });
      const labelled = new Set([32, 6, 7]);
      const g = svg.selectAll("g.row").data(rows).join("g").attr("class", "row").attr("transform", (d, i) => `translate(0,${top + i * rowH + rowH / 2})`);
      g.append("text").attr("class", "ink").attr("x", 0).attr("dy", "0.35em").text((d) => d.name);
      g.append("line").attr("class", "s-neutral").attr("stroke-width", 2).attr("x1", (d) => x(d.morning)).attr("x2", (d) => x(d.evening));
      g.append("circle").attr("class", "m-morning f-bg s-blue").attr("stroke-width", 2).attr("r", 5).attr("cx", (d) => x(d.morning));
      g.append("circle").attr("class", "m-evening f-blue ring").attr("r", 6).attr("cx", (d) => x(d.evening));
      g.filter((d) => labelled.has(d.id)).each(function (d) {
        const hi = d.morning > d.evening ? "morning" : "evening";
        const lo = hi === "morning" ? "evening" : "morning";
        const row = d3.select(this);
        row.append("text").attr("class", "strong tick-label").attr("x", x(d[hi]) + 10).attr("dy", "0.35em").text(fmt.pct(d[hi]));
        if (x(d[lo]) - gutter > 30) row.append("text").attr("class", "strong tick-label").attr("x", x(d[lo]) - 10).attr("dy", "0.35em").attr("text-anchor", "end").text(fmt.pct(d[lo]));
      });
      g.append("rect").attr("class", "hit").attr("x", 0).attr("y", -rowH / 2).attr("width", width).attr("height", rowH)
        .on("pointermove", (event, d) => tip.show(`<strong>${d.name}</strong><br>Mornings: ${fmt.pct1(d.morning)}<br>Evenings: ${fmt.pct1(d.evening)}`, event))
        .on("pointerleave", tip.hide);
      restyle = () => {
        svg.selectAll(".m-morning").attr("opacity", win === "morning" ? 1 : 0.45);
        svg.selectAll(".m-evening").attr("opacity", win === "evening" ? 1 : 0.45);
      };
      restyle();
    });

    function sync() {
      Object.entries(buttons).forEach(([key, b]) => b.setAttribute("aria-pressed", String(key === win)));
      select.value = year;
      const share = year === "all" ? null : (byYear[win] || {})[year];
      if (year === "all") status.textContent = "";
      else if (!share) status.textContent = `The ${year} shares for ${win}s are not exported from the notebook yet.`;
      else status.innerHTML = `Map: weekday ${win}s in ${year}, for ${Object.keys(share).length} areas. The Loop: <strong>${fmt.pct1(share[32])}</strong>.`;
      restyle();
    }
    function push() {
      sync();
      ride.setLook(`flow-${win}`, { year });
    }
    ride.onLook((key, params) => {
      const [base, arg] = key.split("-");
      if (base !== "flow") return;
      win = arg || "morning";
      year = params && params.year ? params.year : "all";
      sync();
    });
    sync();

    const tables = [{
      columns: [{ label: "Area" }, { label: "Mornings", num: true }, { label: "Evenings", num: true }],
      rows: rows.map((r) => [r.name, fmt.pct1(r.morning), fmt.pct1(r.evening)]),
    }];
    if (byYear.morning) {
      const idsByYear = Object.keys(byYear.morning[years[years.length - 1]] || {}).sort((a, b) => byYear.morning[years[years.length - 1]][b] - byYear.morning[years[years.length - 1]][a]);
      tables.push({
        caption: "Weekday mornings, year by year",
        columns: [{ label: "Area" }, ...years.map((y) => ({ label: y, num: true }))],
        rows: idsByYear.map((id) => [ride.displayName(+id), ...years.map((y) => (byYear.morning[y][id] != null ? fmt.pct1(byYear.morning[y][id]) : ""))]),
      });
    }
    tableView(root, tables);
  };

  // ---------------------------------------------------------------- stop 3: mobility profiles

  charts.groups = function (root, ride) {
    const { d3, data, geo } = ride;
    const letters = Array.from(new Set(data.areas.map((a) => a.group))).sort();
    const groupOf = new Map(data.areas.map((a) => [a.id, a.group]));
    const firstGroup = ride.defaultGroup || letters[0];
    let selected = firstGroup;

    const body = frame(root, {
      title: "The seven groups, one map each",
      sub: "Choose a group to see it on the big map. The letters are labels, not a ranking.",
    });
    const minis = el("div", "minis");
    minis.setAttribute("role", "group");
    minis.setAttribute("aria-label", "Mobility groups");
    const projection = d3.geoMercator().fitSize([60, 72], geo);
    const path = d3.geoPath(projection);
    const shapes = geo.features.map((f) => ({ id: +f.properties.area_id, d: path(f) }));
    const buttons = {};
    letters.forEach((g) => {
      const members = data.areas.filter((a) => a.group === g);
      const b = el("button", "mini");
      b.type = "button";
      b.innerHTML = `<svg viewBox="0 0 60 72" aria-hidden="true">${shapes.map((s) =>
        `<path class="${!groupOf.has(s.id) ? "no-trips" : groupOf.get(s.id) === g ? "is-member" : ""}" d="${s.d}"/>`).join("")}</svg>` +
        `<strong>${ride.groupName(g)}</strong>${members.length} areas`;
      b.addEventListener("click", () => { select(g); ride.setLook(`groups-${g}`); });
      buttons[g] = b;
      minis.appendChild(b);
    });
    const membersEl = el("p", "members");
    membersEl.setAttribute("aria-live", "polite");
    body.appendChild(minis);
    body.appendChild(membersEl);

    function select(g) {
      selected = g;
      letters.forEach((l) => buttons[l].setAttribute("aria-pressed", String(l === g)));
      const names = data.areas.filter((a) => a.group === g).map((a) => ride.displayName(a.id));
      membersEl.innerHTML = `<strong>${ride.groupName(g)}:</strong> ${names.join(", ")}.`;
    }
    ride.onLook((key) => {
      const [base, arg] = key.split("-");
      if (base === "groups") select(arg && buttons[arg] ? arg : firstGroup);
    });
    select(selected);

    tableView(root, [{
      columns: [{ label: "Group" }, { label: "Areas" }],
      rows: letters.map((g) => [ride.groupName(g), data.areas.filter((a) => a.group === g).map((a) => ride.displayName(a.id)).join(", ")]),
    }]);
  };

  // ---------------------------------------------------------------- stop 4: the income hill

  charts.income = function (root, ride) {
    const { d3, samples, stops, areaData, fmt, tip } = ride;
    const fromKey = root.dataset.from || "flow";
    const toKey = root.dataset.to || "income";
    const from = stops.find((s) => s.key === fromKey) || stops[0];
    const to = stops.find((s) => s.key === toKey) || stops[stops.length - 1];

    // stretches of the route inside one area
    const runs = [];
    samples.forEach((s, i) => {
      const last = runs[runs.length - 1];
      if (last && last.areaId === s.areaId) { last.km1 = s.km; last.i1 = i; }
      else runs.push({ areaId: s.areaId, km0: last ? last.km1 : s.km, km1: s.km, i0: i, i1: i });
    });
    runs.forEach((r) => {
      const a = areaData.get(r.areaId);
      r.income = a ? a.income : null;
      r.population = a ? a.population : null;
      r.name = ride.displayName(r.areaId);
    });
    const kmFrom = samples[from.pos].km;
    const kmTo = samples[to.pos].km;
    const missing = Array.from(new Set(runs.filter((r) => r.income == null).map((r) => r.name)));
    const yMax = 125000;

    const body = frame(root, {
      title: `Household income along your route, from ${from.place} to ${to.place}`,
      sub: "Height is the income of the community area under your wheels. It changes in steps because we know one figure per area.",
    });
    const main = el("div");
    const stripTitle = el("p", "chart__sub", `The whole day, ${Math.round(ride.totalKm)} km, with this stretch in blue.` +
      (missing.length ? ` The gap is ${missing.join(" and ")}: no trips in our data, so no figure.` : ""));
    stripTitle.style.margin = "1rem 0 0.3rem";
    const strip = el("div");
    body.appendChild(main);
    body.appendChild(stripTitle);
    body.appendChild(strip);

    function stepPath(x, y, list, lo, hi, close) {
      // one sub-path per unbroken stretch with a known income
      let d = "";
      let open = false;
      let startX = 0, lastX = 0;
      const end = () => { if (open && close) d += `V${y(0)}H${startX}Z`; open = false; };
      list.forEach((r) => {
        const a = Math.max(r.km0, lo), b = Math.min(r.km1, hi);
        if (b <= a) return;
        if (r.income == null) { end(); return; }
        if (!open) { d += `M${x(a)},${y(r.income)}`; startX = x(a); open = true; }
        else d += `V${y(r.income)}`;
        d += `H${x(b)}`;
        lastX = x(b);
      });
      end();
      return d;
    }

    responsive(main, (width) => {
      const left = 38, right = 6, top = 22, bottom = 30, h = 236;
      const svg = svgIn(d3, main, width, h, `Step chart of household income along the route from ${from.place} to ${to.place}.`);
      const x = d3.scaleLinear().domain([kmFrom, kmTo]).range([left, width - right]);
      const y = d3.scaleLinear().domain([0, yMax]).range([h - bottom, top]);
      [0, 50000, 100000].forEach((t) => {
        svg.append("line").attr("class", t ? "grid" : "axis").attr("x1", left).attr("x2", width - right).attr("y1", y(t)).attr("y2", y(t));
        svg.append("text").attr("class", "tick-label").attr("x", left - 6).attr("y", y(t)).attr("dy", "0.35em").attr("text-anchor", "end").text(t ? fmt.usd(t) : "$0");
      });
      d3.range(0, kmTo - kmFrom, 2).forEach((k) => {
        svg.append("text").attr("class", "tick-label").attr("x", x(kmFrom + k)).attr("y", h - bottom + 15).attr("text-anchor", k ? "middle" : "start").text(k ? k : "0 km");
      });
      svg.append("text").attr("x", width - right).attr("y", h - 2).attr("text-anchor", "end").text(`distance ridden from ${from.place}`);
      svg.append("path").attr("class", "f-blue wash").attr("d", stepPath(x, y, runs, kmFrom, kmTo, true));
      svg.append("path").attr("class", "line s-ink").attr("d", stepPath(x, y, runs, kmFrom, kmTo, false));

      // one label per area, on its longest stretch; drop a label rather than let two collide
      const inWindow = runs.filter((r) => r.km1 > kmFrom && r.km0 < kmTo && r.income != null)
        .map((r) => ({ ...r, a: Math.max(r.km0, kmFrom), b: Math.min(r.km1, kmTo) }));
      const best = new Map();
      inWindow.forEach((r) => { if (!best.has(r.areaId) || r.b - r.a > best.get(r.areaId).b - best.get(r.areaId).a) best.set(r.areaId, r); });
      const boxes = [];
      Array.from(best.values()).sort((p, q) => (q.b - q.a) - (p.b - p.a)).forEach((r) => {
        const text = `${r.name} ${fmt.usd(r.income)}`;
        const w = text.length * 6.3;
        let x0 = x(r.a) + 2;
        if (x0 + w > width - right) x0 = width - right - w;
        const yy = y(r.income) - 7;
        const box = { x0, x1: x0 + w, y0: yy - 11, y1: yy + 3 };
        if (boxes.some((b) => !(box.x1 < b.x0 || box.x0 > b.x1 || box.y1 < b.y0 || box.y0 > b.y1))) return;
        boxes.push(box);
        const t = svg.append("text").attr("class", "strong halo").attr("x", x0).attr("y", yy).text(r.name);
        t.append("tspan").attr("class", "tick-label").attr("font-weight", 400).text(` ${fmt.usd(r.income)}`);
      });
      // stops on this stretch
      stops.filter((s) => samples[s.pos].km >= kmFrom - 0.01 && samples[s.pos].km <= kmTo + 0.01).forEach((s) => {
        const inc = (areaData.get(samples[s.pos].areaId) || {}).income;
        if (inc != null) svg.append("circle").attr("class", "f-ink ring").attr("r", 4.5).attr("cx", x(samples[s.pos].km)).attr("cy", y(inc));
      });
      const cross = svg.append("line").attr("class", "s-ink").attr("stroke-width", 1).attr("y1", top).attr("y2", h - bottom).attr("opacity", 0);
      svg.append("rect").attr("class", "hit").attr("x", left).attr("y", 0).attr("width", width - left - right).attr("height", h - bottom)
        .on("pointermove", (event) => {
          const km = x.invert(d3.pointer(event)[0]);
          const r = runs.find((q) => km >= q.km0 && km <= q.km1);
          if (!r) return;
          cross.attr("x1", x(km)).attr("x2", x(km)).attr("opacity", 0.5);
          tip.show(`<strong>${r.name}</strong><br>${r.income != null ? `${fmt.usd(r.income)} household income<br>${fmt.int(r.population)} residents` : "No trips in our data"}`, event);
        })
        .on("pointerleave", () => { cross.attr("opacity", 0); tip.hide(); });
    });

    responsive(strip, (width) => {
      const h = 74, top = 4, bottom = 18;
      const svg = svgIn(d3, strip, width, h, "Household income along the whole ride, with the stretch above highlighted.");
      const x = d3.scaleLinear().domain([0, ride.totalKm]).range([1, width - 1]);
      const y = d3.scaleLinear().domain([0, yMax]).range([h - bottom, top]);
      svg.append("line").attr("class", "axis").attr("x1", 0).attr("x2", width).attr("y1", y(0)).attr("y2", y(0));
      svg.append("path").attr("class", "f-blue wash").attr("d", stepPath(x, y, runs, kmFrom, kmTo, true));
      svg.append("path").attr("class", "line s-neutral").attr("stroke-width", 1.5).attr("d", stepPath(x, y, runs, 0, ride.totalKm, false));
      svg.append("path").attr("class", "line s-ink").attr("d", stepPath(x, y, runs, kmFrom, kmTo, false));
      stops.forEach((s) => svg.append("line").attr("class", "s-ink").attr("stroke-width", 1).attr("x1", x(samples[s.pos].km)).attr("x2", x(samples[s.pos].km)).attr("y1", y(0)).attr("y2", y(0) + 4));
      svg.append("text").attr("x", 0).attr("y", h - 2).text(`${stops[0].time} ${stops[0].place}`);
      svg.append("text").attr("x", width).attr("y", h - 2).attr("text-anchor", "end").text(`${stops[stops.length - 1].time} ${stops[stops.length - 1].place}`);
    });

    tableView(root, [{
      caption: "The whole ride, area by area",
      columns: [{ label: "Area" }, { label: "From km", num: true }, { label: "To km", num: true }, { label: "Household income", num: true }, { label: "Residents", num: true }],
      rows: runs.filter((r) => r.km1 - r.km0 > 0.05).map((r) => [r.name, r.km0.toFixed(1), r.km1.toFixed(1), r.income != null ? `$${fmt.int(r.income)}` : "no trips", r.population != null ? fmt.int(r.population) : ""]),
    }]);
  };

  // ---------------------------------------------------------------- stop 5: income and trip starts

  charts.scatter = function (root, ride) {
    const { d3, data, fmt, tip } = ride;
    const block = data.tripsPer1000;
    const points = data.areas.filter((a) => block.values[a.id] != null)
      .map((a) => ({ id: a.id, name: ride.displayName(a.id), income: a.income, trips: block.values[a.id] }));
    const labelled = (root.dataset.labels || "41,32,27").split(",").map(Number);

    const body = frame(root, {
      title: "Household income and trips started per 1,000 residents",
      sub: "One dot per community area with trips (45). Trips are counted over the whole period, June 2013 to December 2019." + (block.scale === "log" ? " Each line up the chart means ten times more trips." : ""),
      block,
    });
    const plot = el("div");
    body.appendChild(plot);

    responsive(plot, (width) => {
      const left = 44, right = 14, top = 26, bottom = 40, h = 320;
      const svg = svgIn(d3, plot, width, h, "Scatter plot of household income against trips started per 1,000 residents.");
      const x = d3.scaleLinear().domain([0, 125000]).range([left, width - right]);
      const yMax = d3.max(points, (p) => p.trips);
      const y = (block.scale === "log"
        ? d3.scaleLog().domain([Math.max(1, d3.min(points, (p) => p.trips) * 0.8), yMax * 1.2])
        : d3.scaleLinear().domain([0, yMax * 1.08]).nice()).range([h - bottom, top]);
      const yTicks = block.scale === "log" ? y.ticks().filter((t) => Number.isInteger(Math.log10(t))) : y.ticks(4);
      const compact = d3.format("~s");
      yTicks.forEach((t) => {
        svg.append("line").attr("class", t === 0 ? "axis" : "grid").attr("x1", left).attr("x2", width - right).attr("y1", y(t)).attr("y2", y(t));
        svg.append("text").attr("class", "tick-label").attr("x", left - 6).attr("y", y(t)).attr("dy", "0.35em").attr("text-anchor", "end").text(t >= 10000 ? compact(t) : fmt.int(t));
      });
      [0, 50000, 100000].forEach((t) => {
        svg.append("text").attr("class", "tick-label").attr("x", x(t)).attr("y", h - bottom + 15).attr("text-anchor", t ? "middle" : "start").text(t ? fmt.usd(t) : "$0");
      });
      svg.append("text").attr("x", left).attr("y", 10).text(`trips per 1,000 residents${block.scale === "log" ? " (log scale)" : ""}`);
      svg.append("text").attr("x", width - right).attr("y", h - 4).attr("text-anchor", "end").text("household income");
      if (block.placeholder) {
        svg.append("text").attr("class", "watermark").attr("x", (left + width - right) / 2).attr("y", (top + h - bottom) / 2 + 10).text("SAMPLE DATA");
      }
      svg.selectAll("circle.pt").data(points).join("circle").attr("class", "pt f-blue ring").attr("r", 5)
        .attr("cx", (p) => x(p.income)).attr("cy", (p) => y(p.trips));
      points.filter((p) => labelled.includes(p.id)).forEach((p) => {
        const end = x(p.income) > width - 110;
        svg.append("text").attr("class", "strong halo").attr("x", x(p.income) + (end ? -9 : 9)).attr("y", y(p.trips)).attr("dy", "0.35em")
          .attr("text-anchor", end ? "end" : "start").text(p.name);
      });
      svg.append("text").attr("class", "strong halo").attr("x", width - right).attr("y", 10).attr("text-anchor", "end")
        .text(`r = ${block.r.toFixed(2)}`);

      const delaunay = d3.Delaunay.from(points, (p) => x(p.income), (p) => y(p.trips));
      const focus = svg.append("circle").attr("class", "s-ink").attr("fill", "none").attr("stroke-width", 2).attr("r", 8).attr("opacity", 0);
      svg.append("rect").attr("class", "hit").attr("x", left).attr("y", top).attr("width", width - left - right).attr("height", h - top - bottom)
        .on("pointermove", (event) => {
          const [mx, my] = d3.pointer(event);
          const p = points[delaunay.find(mx, my)];
          focus.attr("cx", x(p.income)).attr("cy", y(p.trips)).attr("opacity", 1);
          tip.show(`<strong>${p.name}</strong><br>${fmt.usd(p.income)} household income<br>${fmt.int(p.trips)} trips per 1,000 residents` +
            (block.placeholder ? '<br><span class="flag">trips: placeholder value</span>' : ""), event);
        })
        .on("pointerleave", () => { focus.attr("opacity", 0); tip.hide(); });
    });

    tableView(root, [{
      caption: block.placeholder ? "Income is real. Trips per 1,000 residents are placeholder values." : null,
      columns: [{ label: "Area" }, { label: "Household income", num: true }, { label: block.placeholder ? "Trips per 1,000 (placeholder)" : "Trips per 1,000 residents", num: true }],
      rows: points.slice().sort((a, b) => b.income - a.income).map((p) => [p.name, `$${fmt.int(p.income)}`, fmt.int(p.trips)]),
    }]);
  };

  charts.riderHours = function (root, ride) {
    const { d3, data, fmt, tip } = ride;
    const riders = Object.keys(RIDERS);
    const profiles = Object.entries(data.riderRhythms);
    const hours = d3.range(24);
    const clock = (h) => `${String(h).padStart(2, "0")}:00`;
    const maximum = d3.max(profiles, ([, series]) => d3.max(riders, (rider) => d3.max(series[rider])));
    const body = frame(root, {
      title: "When Subscribers and Customers start their rides",
      sub: "Average trip starts per hour of a weekday or weekend day. Both ends of the trip are in Chicago.",
    });
    body.appendChild(el("div", "chart__legend", riders.map((rider) =>
      `<span class="legend-item"><span class="legend-swatch is-${RIDERS[rider]}"></span>${rider}s</span>`).join("")));
    const panels = el("div", "panels panels--two");
    body.appendChild(panels);

    profiles.forEach(([period, series]) => {
      const panel = el("div", "panel");
      panel.appendChild(el("p", "panel__title", period));
      const plot = el("div");
      panel.appendChild(plot);
      panels.appendChild(panel);

      responsive(plot, (width) => {
        const left = 35, right = 8, top = 9, bottom = 26, height = 156;
        const svg = svgIn(d3, plot, width, height, `${period} trip starts by rider type and hour. Exact values follow in the table.`);
        const x = d3.scaleLinear().domain([0, 23]).range([left, width - right]);
        const y = d3.scaleLinear().domain([0, maximum]).nice().range([height - bottom, top]);

        y.ticks(3).forEach((value) => {
          svg.append("line").attr("class", value ? "grid" : "axis")
            .attr("x1", left).attr("x2", width - right).attr("y1", y(value)).attr("y2", y(value));
          svg.append("text").attr("class", "tick-label").attr("x", left - 4).attr("y", y(value))
            .attr("dy", "0.35em").attr("text-anchor", "end").text(fmt.int(value));
        });
        [0, 8, 16, 23].forEach((h) => {
          svg.append("text").attr("class", "tick-label").attr("x", x(h)).attr("y", height - 7)
            .attr("text-anchor", h === 0 ? "start" : h === 23 ? "end" : "middle").text(clock(h));
        });
        const line = d3.line().x((_, h) => x(h)).y((value) => y(value));
        riders.forEach((rider) => svg.append("path").attr("class", `line s-${RIDERS[rider]}`).attr("d", line(series[rider])));
        const cursor = svg.append("line").attr("class", "s-neutral").attr("y1", top).attr("y2", height - bottom).attr("opacity", 0);
        svg.append("rect").attr("class", "hit").attr("x", left).attr("y", top)
          .attr("width", width - left - right).attr("height", height - top - bottom)
          .on("pointermove pointerdown", (event) => {
            const hour = Math.round(x.clamp(true).invert(d3.pointer(event)[0]));
            cursor.attr("x1", x(hour)).attr("x2", x(hour)).attr("opacity", 1);
            tip.show(`<strong>${period} at ${clock(hour)}</strong>` +
              riders.map((rider) => `<br>${fmt.int(series[rider][hour])} ${rider} trips per hour`).join(""), event);
          })
          .on("pointerleave", () => { cursor.attr("opacity", 0); tip.hide(); });
      });
    });

    tableView(root, profiles.map(([period, series]) => ({
      caption: period,
      columns: [{ label: "Hour" }, ...riders.map((rider) => ({ label: rider + " trips/hour", num: true }))],
      rows: hours.map((hour) => [clock(hour), ...riders.map((rider) => series[rider][hour].toFixed(1))]),
    })));
  };

  // ---------------------------------------------------------------- rain and rider types

  charts.rain = function (root, ride) {
    const { d3, data, tip } = ride;
    const local = data.rainByArea?.[root.dataset.area];
    const readings = local ? [...local, ...data.rain.filter((r) => r.period === "Overall")] : data.rain;
    const titles = { "Overall": local ? "All 45 areas" : "All hours", "Weekday rush": "Weekday rush hours", "Weekend same hours": "The same hours on weekends" };
    const periods = Array.from(new Set(readings.map((r) => r.period)));
    const riders = ["Customer", "Subscriber"];

    const body = frame(root, {
      title: "Rides per hour when it rains, compared with dry hours",
      sub: "Each rider type against its own dry-weather level (dry = 100) in the same neighborhood at similar times. May to October, 2013 to 2019.",
    });
    body.appendChild(el("div", "chart__legend", riders.map((r) =>
      `<span class="legend-item"><span class="legend-swatch is-${RIDERS[r]}"></span>${r}s</span>`).join("")));
    const panels = el("div", local ? "panels panels--two" : "panels");
    body.appendChild(panels);

    periods.forEach((period, pi) => {
      const rows = riders.map((rider) => readings.find((r) => r.period === period && r.rider === rider)).filter(Boolean);
      const panel = el("div", "panel");
      panel.appendChild(el("p", "panel__title", titles[period] || period));
      const plot = el("div");
      panel.appendChild(plot);
      const gap = Math.abs(rows[0].drop - rows[1].drop);
      panel.appendChild(el("p", "panel__foot", `gap: ${gap.toFixed(gap % 1 > 0.25 && gap % 1 < 0.75 ? 1 : 0)} points`));
      panels.appendChild(panel);

      responsive(plot, (width) => {
        const h = 190, top = 12, bottom = 22;
        const svg = svgIn(d3, plot, width, h, `${titles[period] || period}: ${rows.map((r) => `${r.rider}s ${Math.round(r.drop)}% fewer rides in the rain`).join(", ")}.`);
        const xDry = 10, xRain = Math.max(xDry + 30, width - 46);
        const y = d3.scaleLinear().domain([0, 100]).range([h - bottom, top]);
        [0, 50, 100].forEach((t) => {
          svg.append("line").attr("class", t ? "grid" : "axis").attr("x1", 0).attr("x2", width).attr("y1", y(t)).attr("y2", y(t));
          if (pi === 0 && t === 50) svg.append("text").attr("class", "tick-label").attr("x", 0).attr("y", y(t) - 4).text("half");
        });
        svg.append("text").attr("x", xDry).attr("y", h - 6).attr("text-anchor", "start").text("dry");
        svg.append("text").attr("x", xRain).attr("y", h - 6).attr("text-anchor", "middle").text("rain");
        rows.forEach((r) => {
          const c = RIDERS[r.rider];
          const end = 100 - r.drop;
          svg.append("line").attr("class", `line s-${c}`).attr("x1", xDry).attr("x2", xRain).attr("y1", y(100)).attr("y2", y(end));
          svg.append("circle").attr("class", `f-${c} ring`).attr("r", 5).attr("cx", xRain).attr("cy", y(end));
          svg.append("text").attr("class", "strong tick-label").attr("x", xRain + 9).attr("y", y(end)).attr("dy", "0.35em").text(`−${Math.round(r.drop)}%`);
        });
        svg.append("circle").attr("class", "f-ink ring").attr("r", 4).attr("cx", xDry).attr("cy", y(100));
        svg.append("rect").attr("class", "hit").attr("width", width).attr("height", h)
          .on("pointermove", (event) => tip.show(`<strong>${titles[period] || period}</strong>` + rows.map((r) =>
            `<br>${r.rider}s: ${r.dry} rides an hour dry, ${r.rainy} in the rain (−${r.drop.toFixed(1)}%)`).join(""), event))
          .on("pointerleave", tip.hide);
      });
    });

    tableView(root, [{
      columns: [{ label: local ? "Community areas" : "Hours" }, { label: "Rider type" }, { label: "Dry rides/hour", num: true }, { label: "Rainy rides/hour", num: true }, { label: "Drop", num: true }],
      rows: readings.map((r) => [titles[r.period] || r.period, r.rider, r.dry, r.rainy, `${r.drop.toFixed(1)}%`]),
    }]);
  };

  // ---------------------------------------------------------------- stop 7: station availability

  charts.nearby = function (root, ride) {
    const { d3, data, tip } = ride;
    const words = {
      full: { title: "Returns at stations within 500 m", normal: "station has room", cond: "station is full" },
      empty: { title: "Departures from stations within 500 m", normal: "station has bikes", cond: "station is empty" },
    };
    const groups = data.nearby.slice().sort((a, b) => (a.condition === "full" ? -1 : 1) - (b.condition === "full" ? -1 : 1));

    const body = frame(root, {
      title: "Trips per hour at the stations around a full or empty one",
      sub: "Compared with the same station at the same hour and weekday of the same month, when it had both bikes and free docks.",
    });
    const plot = el("div");
    body.appendChild(plot);

    responsive(plot, (width) => {
      const gutter = 118, right = 40, bar = 14, rowH = 24, groupH = 26 + 2 * rowH + 18;
      const h = groups.length * groupH;
      const svg = svgIn(d3, plot, width, h, groups.map((g) => `${words[g.condition].title}: ${g.available} an hour normally, ${g.inCondition} when the ${words[g.condition].cond}.`).join(" "));
      const x = d3.scaleLinear().domain([0, 8]).range([gutter, width - right]);
      groups.forEach((g, gi) => {
        const w = words[g.condition];
        const y0 = gi * groupH;
        const pct = Math.round((g.difference / g.available) * 100);
        const t = svg.append("text").attr("class", "strong").attr("x", 0).attr("y", y0 + 13).text(w.title);
        t.append("tspan").attr("font-weight", 400).attr("class", "tick-label").text(`  +${pct}%`);
        [[w.normal, g.available, "neutral"], [w.cond, g.inCondition, "blue"]].forEach(([label, value, color], i) => {
          const y = y0 + 26 + i * rowH;
          svg.append("text").attr("class", "ink").attr("x", 0).attr("y", y + bar / 2).attr("dy", "0.35em").text(label);
          const x1 = x(value);
          svg.append("path").attr("class", `f-${color}`)
            .attr("d", `M${gutter},${y}H${x1 - 4}a4,4 0 0 1 4,4V${y + bar - 4}a4,4 0 0 1 -4,4H${gutter}Z`);
          svg.append("text").attr("class", "strong tick-label").attr("x", x1 + 6).attr("y", y + bar / 2).attr("dy", "0.35em").text(value.toFixed(2));
        });
        svg.append("line").attr("class", "axis").attr("x1", gutter).attr("x2", gutter).attr("y1", y0 + 22).attr("y2", y0 + 26 + 2 * rowH - 6);
        svg.append("rect").attr("class", "hit").attr("x", 0).attr("y", y0).attr("width", width).attr("height", groupH - 10)
          .on("pointermove", (event) => tip.show(`<strong>${w.title}</strong><br>${g.available} an hour when the ${w.normal}<br>${g.inCondition} when the ${w.cond}<br>` +
            `${ride.fmt.int(g.matchedGroups)} matched comparisons, ${g.stations} stations`, event))
          .on("pointerleave", tip.hide);
      });
    });

    tableView(root, [{
      columns: [{ label: "Nearby trips" }, { label: "Normal hours", num: true }, { label: "Full or empty", num: true }, { label: "Average difference", num: true }, { label: "Stations", num: true }],
      rows: groups.map((g) => [words[g.condition].title, g.available, g.inCondition, `+${g.difference}`, g.stations]),
    }]);
  };
})();
