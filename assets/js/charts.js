/* Charts use exported results from results.ipynb. */
(function () {
  "use strict";

  const charts = (window.RideCharts = {});
  const RIDERS = { Subscriber: "blue", Customer: "orange" };

  // ---------------------------------------------------------------- shared pieces

  function el(tag, cls, html) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (html != null) node.innerHTML = html;
    return node;
  }

  function frame(root, { title, sub }) {
    root.innerHTML = "";
    const head = el("div", "chart__head");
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

  function comparisonBars(body, rows, series, { max, format }) {
    const list = el("ul", "comparison");
    rows.forEach((row) => {
      const item = el("li", "comparison__row");
      const name = el("strong", "comparison__name");
      name.textContent = row.label;
      item.appendChild(name);

      series.forEach(({ id, label, color }) => {
        const line = el("div", "comparison__line");
        const track = el("div", "comparison__track");
        track.setAttribute("aria-hidden", "true");
        const bar = el("span", `comparison__bar comparison__bar--${color}`);
        bar.style.width = `${row[id] / max * 100}%`;
        track.appendChild(bar);
        const value = el("span", "comparison__value", format(row[id]));
        value.setAttribute("aria-label", `${label}: ${format(row[id])}`);
        line.append(track, value);
        item.appendChild(line);
      });
      list.appendChild(item);
    });
    body.replaceChildren(list);
  }

  function segmented(body, label, options, onSelect) {
    const controls = el("div", "controls");
    const group = el("div", "segmented");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", label);
    const buttons = options.map(([key, caption]) => {
      const button = el("button", null, caption);
      button.type = "button";
      button.addEventListener("click", () => onSelect(key));
      group.appendChild(button);
      return [key, button];
    });
    controls.appendChild(group);
    body.appendChild(controls);
    return (selected) => buttons.forEach(([key, button]) => {
      button.setAttribute("aria-pressed", String(key === selected));
    });
  }

  charts.flow = function (root, ride) {
    const series = [
      { id: "model", label: "Modeled bike share", color: "blue" },
      { id: "real", label: "Observed arrival share", color: "orange" },
    ];
    const body = frame(root, {
      title: "How much of Chicago’s bike traffic ends up here?",
      sub: "Share of bikes in the long-run model and share of recorded arrivals, 2013–2019.",
    });
    const select = segmented(body, "Rush hour", [
      ["morning", "Morning rush"], ["evening", "Evening rush"],
    ], (period) => {
      render(period);
      ride.setLook(`flow-${period}`);
    });
    const legend = el("div", "chart__legend", series.map(({ label, color }) =>
      `<span class="legend-item"><span class="legend-swatch is-${color}"></span>${label}</span>`).join(""));
    const plot = el("div");
    body.append(legend, plot);
    const percent = (value) => `${value.toFixed(1)}%`;

    function render(period) {
      select(period);
      const rows = ride.data.flow.map((row) => ({
        label: ride.displayName(row.id),
        model: row[`model_${period}`],
        real: row[`real_${period}`],
      }));
      comparisonBars(plot, rows, series, { max: 45, format: percent });
    }

    ride.onLook((key) => {
      if (key === "flow" || key.startsWith("flow-")) {
        render(key === "flow-evening" ? "evening" : "morning");
      }
    });
    render("morning");

    tableView(root, ["morning", "evening"].map((period) => ({
      caption: period === "morning" ? "Morning rush" : "Evening rush",
      columns: [{ label: "Community area" }, ...series.map(({ label }) => ({ label, num: true }))],
      rows: ride.data.flow.map((row) => [
        ride.escapeHtml(ride.displayName(row.id)), ...series.map(({ id }) => percent(row[`${id}_${period}`])),
      ]),
    })));
  };

  charts.income = function (root, ride) {
    const periods = [["2013-2019", "2013–2019"], ["2017-2019", "2017–2019"]];
    const measures = ride.data.income.map((row) => ({
      ...row, measure: row.measure.replace("7-10", "7–10").replace("4-7", "4–7"),
    }));
    const body = frame(root, {
      title: "How closely do ride rates track household income?",
      sub: "Pearson correlation across community areas. Morning departures and evening arrivals are measured per 1,000 residents.",
    });
    const select = segmented(body, "Years included", periods, render);
    const plot = el("div");
    body.appendChild(plot);
    const coefficient = (value) => value.toFixed(2);

    function render(period) {
      select(period);
      const rows = measures.map((row) => ({ label: row.measure, value: row.periods[period] }));
      comparisonBars(plot, rows, [{ id: "value", label: "Pearson r", color: "blue" }], {
        max: 1, format: coefficient,
      });
    }

    render(periods[0][0]);
    tableView(root, [{
      columns: [{ label: "Measure" }, ...periods.map(([, label]) => ({ label, num: true }))],
      rows: measures.map((row) => [
        ride.escapeHtml(row.measure), ...periods.map(([period]) => coefficient(row.periods[period])),
      ]),
    }]);
  };

  charts.rain = function (root, ride) {
    const { d3, data, tip } = ride;
    const titles = { "Overall": "All hours", "Weekday rush": "Weekday rush hours", "Weekend same hours": "The same hours on weekends" };
    const periods = Array.from(new Set(data.rain.map((r) => r.period)));
    const riders = ["Customer", "Subscriber"];

    const body = frame(root, {
      title: "Rides per hour when it rains, compared with dry hours",
      sub: "Each rider type against its own dry-weather level (dry = 100) in the same neighborhood at similar times. May to October, 2013 to 2019.",
    });
    body.appendChild(el("div", "chart__legend", riders.map((r) =>
      `<span class="legend-item"><span class="legend-swatch is-${RIDERS[r]}"></span>${r}s</span>`).join("")));
    const panels = el("div", "panels");
    body.appendChild(panels);

    periods.forEach((period, pi) => {
      const rows = riders.map((rider) => data.rain.find((r) => r.period === period && r.rider === rider)).filter(Boolean);
      const panel = el("div", "panel");
      panel.appendChild(el("p", "panel__title", titles[period] || period));
      const plot = el("div");
      panel.appendChild(plot);
      const gap = Math.abs(rows[0].drop - rows[1].drop);
      panel.appendChild(el("p", "panel__foot", `gap: ${gap.toFixed(1)} points`));
      panels.appendChild(panel);

      responsive(plot, (width) => {
        const h = 190, top = 12, bottom = 22;
        const svg = svgIn(d3, plot, width, h, `${titles[period] || period}: ${rows.map((r) => `${r.rider}s ${Math.round(r.drop)}% fewer rides in the rain`).join(", ")}.`);
        const xDry = 10, xRain = Math.max(xDry + 30, width - 50);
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
            `<br>${r.rider}s: ${r.dry} rides an hour dry, ${r.rainy} in the rain (−${r.drop.toFixed(2)}%)`).join(""), event))
          .on("pointerleave", tip.hide);
      });
    });

    tableView(root, [{
      columns: [{ label: "Hours" }, { label: "Rider type" }, { label: "Dry rides/hour", num: true }, { label: "Rainy rides/hour", num: true }, { label: "Drop", num: true }],
      rows: data.rain.map((r) => [titles[r.period] || r.period, r.rider, r.dry, r.rainy, `${r.drop.toFixed(2)}%`]),
    }]);
  };

})();
