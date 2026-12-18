/* Charts use exported results from results.ipynb. */
(function () {
  "use strict";

  const charts = (window.RideCharts = {});
  const RIDERS = { Subscriber: "orange", Customer: "blue" };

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

  function dataTable({ caption, columns, rows }) {
    const table = el("table");
    if (caption) table.appendChild(el("caption", null, caption));
    const thead = el("thead");
    thead.appendChild(el("tr", null, columns.map((c) => `<th scope="col"${c.num ? ' class="num"' : ""}>${c.label}</th>`).join("")));
    const tbody = el("tbody");
    rows.forEach((r) => tbody.appendChild(el("tr", null, r.map((v, i) => `<td${columns[i].num ? ' class="num"' : ""}>${v}</td>`).join(""))));
    table.append(thead, tbody);
    return table;
  }

  /** The numbers behind a chart, as a table anyone can read. */
  function tableView(root, tables) {
    const details = el("details", "table-view");
    details.appendChild(el("summary", null, "Show the numbers"));
    tables.forEach((table) => {
      const wrap = el("div", "scroll");
      wrap.appendChild(dataTable(table));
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

  function firstInView(element, show) {
    if (!window.IntersectionObserver) {
      show();
      return;
    }

    const mobile = window.matchMedia("(max-width: 899px)");
    const stage = document.querySelector("[data-ride-stage]");
    let observer;
    function watch() {
      observer?.disconnect();
      const top = mobile.matches && stage ? Math.round(stage.clientHeight) : 0;
      // Let the top of the plot enter the readable area before starting.
      const bottom = Math.min(76, Math.max(0, window.innerHeight - top - 8));
      observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        window.removeEventListener("resize", watch);
        show();
      }, { rootMargin: `-${top}px 0px -${bottom}px 0px` });
      observer.observe(element);
    }
    window.addEventListener("resize", watch);
    watch();
  }

  function revealPlot(plot) {
    plot.classList.add("chart-awaiting-reveal");
    firstInView(plot, () => {
      plot.querySelectorAll(".chart-trace, .chart-endpoint").forEach((mark) => mark.classList.add("chart-revealing"));
      plot.classList.remove("chart-awaiting-reveal");
    });
  }

  function svgIn(d3, node, width, height, label) {
    d3.select(node).selectAll("svg").remove();
    return d3.select(node).append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .attr("width", width).attr("height", height)
      .attr("role", "img").attr("aria-label", label);
  }

  // A row may name its own bars with `barLabels` ({ series id: text }) when one legend can't.
  function comparisonBars(body, rows, series, { max, format, axisLabel, ticks }) {
    const list = el("ul", "comparison");
    const marks = rows.map((row) => {
      const item = el("li", "comparison__row");
      const name = el("strong", "comparison__name");
      name.textContent = row.label;
      item.appendChild(name);

      const pairs = series.map(({ id, label, color }) => {
        const own = row.barLabels?.[id];
        if (own) {
          label = own;
          const caption = el("div", `comparison__bar-label comparison__bar-label--${color}`);
          caption.textContent = own;
          item.appendChild(caption);
        }
        const line = el("div", "comparison__line");
        const track = el("div", "comparison__track");
        track.setAttribute("aria-hidden", "true");
        const bar = el("span", `comparison__bar comparison__bar--${color}`);
        track.appendChild(bar);
        const value = el("span", "comparison__value");
        line.append(track, value);
        item.appendChild(line);
        return { id, label, bar, value, current: 0 };
      });
      list.appendChild(item);
      return pairs;
    });
    const axis = el("div", "comparison__axis");
    const scale = el("div", "comparison__ticks");
    ticks.forEach((value) => {
      const tick = el("span");
      tick.textContent = String(value);
      tick.style.left = `${value / max * 100}%`;
      scale.appendChild(tick);
    });
    const axisTitle = el("div", "comparison__axis-title");
    axisTitle.textContent = axisLabel;
    axis.append(scale, axisTitle);
    body.replaceChildren(list, axis);

    function paint(mark, number) {
      mark.current = number;
      mark.bar.style.width = `${number / max * 100}%`;
      const caption = format(number);
      if (mark.value.textContent !== caption) mark.value.textContent = caption;
    }

    let animation;
    let shown = false;
    let latestRows = rows;
    const reduced = () => document.documentElement.classList.contains("reduced");

    function update(nextRows, duration = 510, stagger = 23, sequence = false) {
      latestRows = nextRows;
      cancelAnimationFrame(animation);
      const changes = marks.flatMap((pairs, row) => pairs.map((mark, index) => {
        const to = nextRows[row][mark.id];
        mark.value.setAttribute("aria-label", `${mark.label}: ${format(to)}`);
        return { mark, from: mark.current, to, delay: (row + (sequence ? index / pairs.length : 0)) * stagger };
      }));
      if (!shown && !reduced()) return;
      if (!duration || reduced()) {
        changes.forEach(({ mark, to }) => paint(mark, to));
        return;
      }

      const start = performance.now();
      const end = duration + changes[changes.length - 1].delay;
      function tick(now) {
        const elapsed = now - start;
        const finish = elapsed >= end || reduced();
        changes.forEach(({ mark, from, to, delay }) => {
          const t = finish ? 1 : Math.min(1, Math.max(0, (elapsed - delay) / duration));
          const eased = t * t * (3 - 2 * t);
          paint(mark, from + (to - from) * eased);
        });
        if (!finish) animation = requestAnimationFrame(tick);
      }
      animation = requestAnimationFrame(tick);
    }

    marks.flat().forEach((mark) => paint(mark, 0));
    update(rows, 0);
    firstInView(list, () => {
      shown = true;
      update(latestRows, 480, 94, true);
    });
    return update;
  }

  function segmented(body, label, options, onSelect, { slide = false } = {}) {
    const controls = el("div", "controls");
    const group = el("div", slide ? "segmented segmented--slide" : "segmented");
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
    return (selected) => {
      if (slide) group.classList.toggle("is-second", selected === options[1][0]);
      buttons.forEach(([key, button]) => {
        button.setAttribute("aria-pressed", String(key === selected));
      });
    };
  }

  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const CLOCK = new Intl.DateTimeFormat("en-US", { hour: "numeric", timeZone: "UTC" });
  const hourLabel = (hour) => CLOCK.format(Date.UTC(2020, 0, 1, hour));

  function horizontalGrid(svg, scale, ticks, left, right, format, emphasis = 0) {
    ticks.forEach((value) => {
      const y = scale(value);
      svg.append("line").attr("class", value === emphasis ? "axis" : "grid")
        .attr("x1", left).attr("x2", right).attr("y1", y).attr("y2", y);
      if (format) svg.append("text").attr("class", "tick-label").attr("text-anchor", "end")
        .attr("x", left - 6).attr("y", y).attr("dy", "0.33em").text(format(value));
    });
  }

  function yAxisTitle(svg, title, left, top, bottom) {
    svg.append("line").attr("class", "axis").attr("x1", left).attr("x2", left).attr("y1", top).attr("y2", bottom);
    svg.append("text").attr("class", "axis-title").attr("text-anchor", "middle")
      .attr("transform", `translate(11,${(top + bottom) / 2}) rotate(-90)`).text(title);
  }

  function xAxisTitle(svg, title, left, right, bottom, height) {
    svg.append("line").attr("class", "axis").attr("x1", left).attr("x2", right).attr("y1", bottom).attr("y2", bottom);
    svg.append("text").attr("class", "axis-title").attr("text-anchor", "middle")
      .attr("x", (left + right) / 2).attr("y", height - 4).text(title);
  }

  charts.rhythms = function (root, ride) {
    const { d3, data, sampleRhythmFlow, rhythmColor } = ride;
    const series = [7, 32].map((id) => ({ id, name: ride.displayName(id), values: data.rhythms.netFlow[id] }));
    const weekHours = DAYS.length * 24;
    const msPerHour = 160;
    const body = frame(root, {
      title: "When the Loop fills, Lincoln Park empties",
      sub: `${data.hasNumericalChartData ? "Hourly" : "Approximate hourly"} net flow in a typical week, 2013–2019.`,
    });
    const controls = el("div", "rhythm-controls");
    const time = el("label", "rhythm-time");
    time.htmlFor = "rhythm-hour";
    const play = el("button", "btn rhythm-play", "Play the week");
    play.type = "button";
    const slider = el("input");
    Object.assign(slider, { id: "rhythm-hour", type: "range", min: 0, max: weekHours, step: "any" });
    slider.setAttribute("aria-label", "Hour of the week");
    controls.append(time, play, slider);
    const plot = el("div", "rhythm-plot");
    const status = el("dl", "rhythm-status");
    const directions = ["Roughly balanced", "Net arrivals", "Net departures"];
    const statusRows = series.map(({ name, values }) => {
      const row = el("div");
      const term = el("dt");
      term.textContent = name;
      const detail = el("dd");
      const states = directions.map((direction) => {
        const state = el("span");
        state.textContent = direction;
        detail.appendChild(state);
        return state;
      });
      row.append(term, detail);
      status.appendChild(row);
      return { values, states, current: null };
    });
    const legend = el("div", "chart__legend",
      '<span class="legend-item"><span class="legend-swatch is-blue"></span>More arrivals than departures</span>' +
      '<span class="legend-item"><span class="legend-swatch is-orange"></span>More departures than arrivals</span>' +
      '<span class="legend-item"><span class="legend-swatch is-weekend"></span>Weekend shading</span>');
    body.append(legend, controls, status, plot);

    let hour = 4 * 24 + 8;
    let displayedHour = -1;
    let playback = 0;
    let moveCursor = () => {};
    function selectHour(value, { updateMap = true, immediate = false } = {}) {
      hour = value;
      slider.value = hour;
      const wholeHour = Math.floor(hour) % weekHours;
      if (wholeHour !== displayedHour) {
        displayedHour = wholeHour;
        const stamp = `${DAYS[Math.floor(wholeHour / 24)]} · ${hourLabel(wholeHour % 24)}`;
        time.textContent = stamp;
        slider.setAttribute("aria-valuetext", stamp);
      }
      statusRows.forEach((row) => {
        const flow = sampleRhythmFlow(row.values, hour);
        const next = row.states[Math.abs(flow) < 0.03 ? 0 : flow > 0 ? 1 : 2];
        if (next === row.current) return;
        row.current?.classList.remove("is-current");
        next.classList.add("is-current");
        row.current = next;
      });
      moveCursor();
      if (updateMap) ride.setRhythmHour(hour, { immediate });
    }
    function stopPlayback() {
      if (!playback) return;
      cancelAnimationFrame(playback);
      playback = 0;
      play.textContent = "Play the week";
    }
    function hidePreview() {
      if (!playback) ride.setRhythmPreview(false);
    }
    function pausePreview() {
      stopPlayback();
      hidePreview();
    }

    play.addEventListener("click", () => {
      if (playback) {
        pausePreview();
        return;
      }
      ride.setRhythmPreview(true);
      play.textContent = "Pause";
      const startHour = hour;
      const started = performance.now();
      function tick(now) {
        const position = (startHour + Math.max(0, now - started) / msPerHour) % weekHours;
        const reduced = document.documentElement.classList.contains("reduced");
        const next = reduced ? Math.floor(position) : position;
        if (next !== hour) selectHour(next, { immediate: true });
        playback = requestAnimationFrame(tick);
      }
      playback = requestAnimationFrame(tick);
    });
    ride.onLook((key) => {
      if (key !== "rhythms" && playback) pausePreview();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) pausePreview();
    });
    root.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "mouse") hidePreview();
    });
    window.addEventListener("blur", pausePreview);
    slider.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse") ride.setRhythmPreview(true);
    });
    slider.addEventListener("pointerdown", () => {
      stopPlayback();
      ride.setRhythmPreview(true);
    });
    slider.addEventListener("input", () => {
      stopPlayback();
      selectHour(Number(slider.value));
    });
    slider.addEventListener("keydown", (event) => {
      ride.setRhythmPreview(true);
      const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      stopPlayback();
      const next = step > 0 ? Math.floor(hour) + 1 : Math.ceil(hour) - 1;
      selectHour(Math.max(0, Math.min(weekHours, next)));
    });
    slider.addEventListener("blur", () => {
      if (!plot.matches(":hover")) hidePreview();
    });
    slider.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "mouse") hidePreview();
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((type) => {
      slider.addEventListener(type, (event) => {
        if (event.pointerType !== "mouse") hidePreview();
      });
    });

    responsive(plot, (width) => {
      const left = 54;
      const right = width - 10;
      const height = 26 + (series.length - 1) * 128 + 96 + 39;
      const x = d3.scaleLinear().domain([0, weekHours]).range([left, right]);
      const svg = svgIn(d3, plot, width, height, "Hourly normalized net flow in Lincoln Park and the Loop. Blue above zero marks more arrivals. Orange below zero marks more departures.");
      const defs = svg.append("defs");
      const selected = [];
      const ticks = [-0.6, -0.3, 0, 0.3, 0.6];
      series.forEach(({ id, name, values }, index) => {
        const top = 26 + index * 128;
        const bottom = top + 96;
        const y = d3.scaleLinear().domain([ticks[0], ticks.at(-1)]).range([bottom, top]);
        svg.append("rect").attr("class", "rhythm-weekend")
          .attr("x", x(120)).attr("y", top).attr("width", right - x(120)).attr("height", bottom - top);
        horizontalGrid(svg, y, ticks, left, right, d3.format(".0%"));
        yAxisTitle(svg, "Net flow (%)", left, top, bottom);
        for (let day = 1; day < 7; day += 1) {
          svg.append("line").attr("class", "grid").attr("x1", x(day * 24)).attr("x2", x(day * 24))
            .attr("y1", top).attr("y2", bottom);
        }
        svg.append("text").attr("class", "strong").attr("x", left).attr("y", top - 9).text(name);
        const colorId = `rhythm-polarity-${id}`;
        const color = `url(#${colorId})`;
        const gradient = defs.append("linearGradient").attr("id", colorId)
          .attr("gradientUnits", "userSpaceOnUse").attr("x1", 0).attr("x2", 0)
          .attr("y1", top).attr("y2", bottom);
        gradient.append("stop").attr("offset", "50%").attr("class", "rhythm-arrivals");
        gradient.append("stop").attr("offset", "50%").attr("class", "rhythm-departures");
        const week = [...values, values[0]];
        const area = d3.area().x((_, i) => x(i)).y0(y(0)).y1(y);
        svg.append("path").attr("class", "rhythm-area chart-endpoint").attr("fill", color).attr("d", area(week));
        svg.append("path").attr("class", "line chart-trace").attr("pathLength", 1).attr("stroke", color).attr("d", d3.line()
          .x((_, i) => x(i)).y(y)(week));
        const guide = svg.append("line").attr("class", "s-ink rhythm-guide chart-endpoint")
          .attr("y1", top).attr("y2", bottom);
        const dot = svg.append("circle").attr("class", "ring rhythm-cursor chart-endpoint").attr("r", 4.5);
        selected.push({ guide, dot, y, values });
      });
      xAxisTitle(svg, "Day of a typical week", left, right, height - 39, height);
      DAYS.forEach((day, i) => svg.append("text").attr("x", x(i * 24 + 12)).attr("y", height - 22)
        .attr("text-anchor", "middle").text(day));
      moveCursor = () => selected.forEach(({ guide, dot, y, values }) => {
        guide.attr("x1", x(hour)).attr("x2", x(hour));
        const value = sampleRhythmFlow(values, hour);
        dot.style("fill", rhythmColor(value)).attr("cx", x(hour)).attr("cy", y(value));
      });
      let touchStart;
      function scrub(event) {
        const position = x.invert(d3.pointer(event, svg.node())[0]);
        const next = Math.max(0, Math.min(weekHours, position));
        if (next !== hour) selectHour(next);
      }
      svg.classed("rhythm-scrub", true);
      svg.append("rect").attr("class", "hit").attr("x", left).attr("width", right - left).attr("height", height)
        .on("pointerenter", (event) => {
          if (event.pointerType !== "mouse" || playback) return;
          scrub(event);
          ride.setRhythmPreview(true);
        })
        .on("pointerleave", (event) => {
          if (event.pointerType === "mouse") hidePreview();
        })
        .on("pointerdown", function (event) {
          stopPlayback();
          if (event.pointerType === "mouse") {
            scrub(event);
            ride.setRhythmPreview(true);
          } else if (event.isPrimary) {
            touchStart = event.clientX;
            this.setPointerCapture(event.pointerId);
          }
        })
        .on("pointermove", function (event) {
          if ((event.pointerType === "mouse" && !playback) || (this.hasPointerCapture(event.pointerId)
            && Math.abs(event.clientX - touchStart) >= 5)) {
            scrub(event);
            ride.setRhythmPreview(true);
          }
        })
        .on("pointerup", function (event) {
          if (!this.hasPointerCapture(event.pointerId)) return;
          scrub(event);
          hidePreview();
        })
        .on("pointercancel lostpointercapture", hidePreview);
      moveCursor();
    });
    revealPlot(plot);
    selectHour(hour, { updateMap: false });
  };

  charts.riderProfiles = function (root, { d3, data }) {
    const body = frame(root, {
      title: "When Subscribers and Customers ride",
      sub: `${data.hasNumericalChartData ? "Average" : "Approximate average"} trips per hour of the day, 2013–2019. The two dots on the weekday curve mark the Subscriber peaks.`,
    });
    const profiles = data.rhythms.riderProfiles;
    let period = "weekday";
    let current = { profiles: profiles[period], peaks: 1 };
    let animation;
    let drawProfile = () => {};
    const describe = () => `${data.hasNumericalChartData ? "Average" : "Approximate average"} hourly trips on ${period}s, by rider type.`;
    const select = segmented(body, "Type of day", [["weekday", "Weekdays"], ["weekend", "Weekends"]], (key) => {
      if (period === key) return;
      period = key;
      select(key);
      plot.querySelector("svg")?.setAttribute("aria-label", describe());
      cancelAnimationFrame(animation);

      const next = { profiles: profiles[key], peaks: key === "weekday" ? 1 : 0 };
      const mix = d3.interpolate(current, next);
      const start = performance.now();
      function tick(now) {
        const progress = document.documentElement.classList.contains("reduced")
          ? 1
          : Math.min(1, Math.max(0, (now - start) / 620));
        current = progress < 1 ? mix(d3.easeSinInOut(progress)) : next;
        drawProfile();
        if (progress < 1) animation = requestAnimationFrame(tick);
      }
      tick(start);
    }, { slide: true });
    const legend = el("div", "chart__legend", Object.entries(RIDERS).map(([name, color]) =>
      `<span class="legend-item"><span class="legend-swatch is-${color}"></span>${name}s</span>`).join(""));
    const plot = el("div", "rhythm-plot");
    body.append(legend, plot);
    select(period);

    responsive(plot, (width) => {
      const height = 225;
      const left = 57;
      const right = width - 18;
      const top = 10;
      const bottom = height - 39;
      const x = d3.scaleLinear().domain([0, 23]).range([left, right]);
      const y = d3.scaleLinear().domain([0, 1150]).range([bottom, top]);
      const svg = svgIn(d3, plot, width, height, describe());
      horizontalGrid(svg, y, [0, 250, 500, 750, 1000], left, right, d3.format(","));
      yAxisTitle(svg, "Average trips per hour", left, top, bottom);
      xAxisTitle(svg, "Hour of day", left, right, bottom, height);
      [0, 6, 12, 18].forEach((hour) => svg.append("text")
        .attr("text-anchor", "middle").attr("x", x(hour)).attr("y", bottom + 16).text(hourLabel(hour)));
      const line = d3.line().x((_, i) => x(i)).y(y);
      const curves = Object.entries(RIDERS).map(([name, color]) => ({
        name, path: svg.append("path").attr("class", `line s-${color} chart-trace`).attr("pathLength", 1),
      }));
      const peaks = svg.selectAll("circle").data([8, 17]).join("circle")
        .attr("class", `f-${RIDERS.Subscriber} ring chart-endpoint`).attr("cx", x);
      drawProfile = () => {
        curves.forEach(({ name, path }) => path.attr("d", line(current.profiles[name])));
        peaks.attr("cy", (hour) => y(current.profiles.Subscriber[hour])).attr("r", 4.5 * current.peaks);
      };
      drawProfile();
    });
    revealPlot(plot);
  };

  charts.flow = function (root, ride) {
    const series = [
      { id: "model", label: "Modeled bike share", color: "orange" },
      { id: "real", label: "Observed arrival share", color: "blue" },
    ];
    const body = frame(root, {
      title: "How much of Chicago’s bike traffic ends up here?",
      sub: "Share of bikes in the long-run model and share of recorded arrivals, 2013–2019. Weekday rush hours are 7–10 AM and 4–7 PM.",
    });
    const select = segmented(body, "Rush hour", [
      ["morning", "Morning rush"], ["evening", "Evening rush"],
    ], (period) => {
      render(period);
      ride.setLook(`flow-${period}`);
    }, { slide: true });
    const legend = el("div", "chart__legend", series.map(({ label, color }) =>
      `<span class="legend-item"><span class="legend-swatch is-${color}"></span>${label}</span>`).join(""));
    const plot = el("div");
    body.append(legend, plot);
    const percent = (value) => `${value.toFixed(1)}%`;

    const rowsFor = (period) => ride.data.flow.map((row) => ({
      label: ride.displayName(row.id),
      model: row[`model_${period}`],
      real: row[`real_${period}`],
    }));
    let currentPeriod = "morning";
    const updateBars = comparisonBars(plot, rowsFor(currentPeriod), series, {
      max: 45, format: percent, axisLabel: "Share (%)", ticks: [0, 15, 30, 45],
    });
    select(currentPeriod);

    function render(period) {
      if (period === currentPeriod) return;
      currentPeriod = period;
      select(period);
      updateBars(rowsFor(period));
    }

    ride.onLook((key) => {
      if (key === "flow" || key.startsWith("flow-")) {
        render(key === "flow-evening" ? "evening" : "morning");
      }
    });
  };

  charts.income = function (root, ride) {
    const { d3, data, displayName, escapeHtml, tip } = ride;
    const periods = [["2013-2019", "2013–2019"], ["2017-2019", "2017–2019"]];
    const measures = [
      { key: "morning", short: "Morning departures", axis: "Morning departures per 1,000 residents", unit: "weekday departures, 7–10 AM, per 1,000 residents" },
      { key: "evening", short: "Evening arrivals", axis: "Evening arrivals per 1,000 residents", unit: "weekday arrivals, 4–7 PM, per 1,000 residents" },
      { key: "station", short: "Per station", axis: "Departures per station per day", unit: "departures per station per operating day" },
    ];
    const statistics = [
      { key: "pearson", label: "Correlation (Pearson)" },
      { key: "spearman", label: "Rank correlation (Spearman)" },
      { key: "pearsonDistance", label: "Distance from downtown removed" },
    ];
    // Without the robustness export, fall back to the single correlations from the notebook table
    const robustness = data.incomeRobustness || Object.fromEntries(periods.map(([period]) => [period,
      Object.fromEntries(measures.map(({ key }, i) => [key, { pearson: { estimate: data.income[i].periods[period] } }]))]));
    const rates = data.rideRates;
    const incomes = new Map(data.areas.map((area) => [String(area.id), area.income]));

    const body = frame(root, {
      title: "Do higher-income neighborhoods ride more?",
      sub: rates
        ? "Each dot is a community area. Ride rates use a logarithmic scale, where each step up is ten times more. Below, a Pearson correlation of 0 means no linear relationship and 1 a perfect positive linear relationship, and the bars show the range of likely values (95% interval)."
        : "A Pearson correlation of 0 means no linear relationship and 1 a perfect positive linear relationship. The bars show the range of likely values (95% interval).",
    });
    let period = periods[0][0];
    let measure = measures[0];
    const selectMeasure = segmented(body, "Ride rate", measures.map((m) => [m.key, m.short]), (key) => {
      if (measure.key === key) return;
      measure = measures.find((m) => m.key === key);
      selectMeasure(key);
      update(true);
    });
    const selectPeriod = segmented(body, "Years included", periods, (next) => {
      if (period === next) return;
      period = next;
      selectPeriod(next);
      update(true);
    }, { slide: true });
    const scatter = el("div", "income-scatter");
    const strength = el("div", "income-strength");
    if (rates) body.appendChild(scatter);
    body.append(el("p", "panel__title", "How strong is the link with income?"), strength);

    const duration = () => (document.documentElement.classList.contains("reduced") ? 0 : 450);
    const format = (value) => (value >= 100 ? d3.format(",.0f")(value) : value >= 10 ? value.toFixed(1) : value.toFixed(2));
    let drawScatter = () => {};
    let drawStrength = () => {};

    if (rates) responsive(scatter, (width) => {
      const height = 300, left = 58, right = width - 20, top = 10, bottom = height - 40;
      const points = (p) => Object.entries(rates[p]).map(([id, row]) => ({ id, income: incomes.get(id), ...row }));
      const x = d3.scaleLinear().domain([0, 125000]).range([left, right]);
      const svg = svgIn(d3, scatter, width, height, "");
      const grid = svg.append("g");
      [25000, 50000, 75000, 100000, 125000].forEach((value) => {
        svg.append("line").attr("class", "grid").attr("x1", x(value)).attr("x2", x(value)).attr("y1", top).attr("y2", bottom);
        svg.append("text").attr("class", "tick-label").attr("text-anchor", "middle").attr("x", x(value)).attr("y", bottom + 15).text(`$${value / 1000}k`);
      });
      svg.append("line").attr("class", "axis").attr("x1", left).attr("x2", left).attr("y1", top).attr("y2", bottom);
      const yTitle = svg.append("text").attr("class", "axis-title").attr("text-anchor", "middle")
        .attr("transform", `translate(11,${(top + bottom) / 2}) rotate(-90)`);
      xAxisTitle(svg, "Estimated household income", left, right, bottom, height);
      const dots = svg.append("g").selectAll("circle").data(points(period), (d) => d.id).join("circle")
        .attr("class", "f-blue income-area-dot").attr("r", 4.6).attr("tabindex", 0)
        .on("pointermove focus", (event, d) => {
          const row = rates[period][d.id];
          tip.show(`<strong>${escapeHtml(displayName(Number(d.id)))}</strong><br>Income: $${d3.format(",")(d.income)}`
            + `<br>${format(row[measure.key])} ${measure.unit}<br>${row.distance.toFixed(1)} km from downtown`, event);
        })
        .on("pointerleave blur", tip.hide);

      drawScatter = (animate) => {
        const values = Object.values(rates[period]).map((row) => row[measure.key]);
        const y = d3.scaleLog().domain([d3.min(values) * 0.7, d3.max(values) * 1.4]).range([bottom, top]);
        const ticks = y.ticks().filter((value) => Number.isInteger(Math.log10(value)));
        grid.selectAll("*").remove();
        ticks.forEach((value) => {
          grid.append("line").attr("class", "grid").attr("x1", left).attr("x2", right).attr("y1", y(value)).attr("y2", y(value));
          grid.append("text").attr("class", "tick-label").attr("text-anchor", "end").attr("x", left - 6).attr("y", y(value)).attr("dy", "0.33em")
            .text(value >= 1 ? d3.format(",")(value) : String(value));
        });
        yTitle.text(measure.axis);
        svg.attr("aria-label", `${measure.axis} against estimated household income for ${values.length} community areas, ${period.replace("-", " to ")}. `
          + `Correlation ${robustness[period][measure.key].pearson.estimate.toFixed(2)}.`);
        dots.transition().duration(animate ? duration() : 0)
          .attr("cx", (d) => x(d.income)).attr("cy", (d) => y(rates[period][d.id][measure.key]));
      };
      drawScatter(false);
    });

    responsive(strength, (width) => {
      const rowHeight = 40, left = 4, right = width - 10, top = 4;
      const shown = statistics.filter(({ key }) => robustness[period][measure.key][key]);
      const height = top + shown.length * rowHeight + 30;
      const axisY = height - 30;
      const x = d3.scaleLinear().domain([0, 1]).range([left, right]);
      const svg = svgIn(d3, strength, width, height, "");
      [0, 0.25, 0.5, 0.75, 1].forEach((value) => {
        svg.append("line").attr("class", "grid").attr("x1", x(value)).attr("x2", x(value)).attr("y1", top).attr("y2", axisY);
        svg.append("text").attr("class", "tick-label").attr("text-anchor", value === 0 ? "start" : value === 1 ? "end" : "middle")
          .attr("x", x(value)).attr("y", axisY + 13).text(value);
      });
      svg.append("line").attr("class", "axis").attr("x1", left).attr("x2", right).attr("y1", axisY).attr("y2", axisY);
      svg.append("text").attr("class", "axis-title").attr("text-anchor", "middle").attr("x", (left + right) / 2).attr("y", height - 3).text("Correlation with income");
      const rows = shown.map(({ key, label }, i) => {
        const y = top + i * rowHeight + 27;
        svg.append("text").attr("class", "strong").attr("x", left).attr("y", y - 12).text(label);
        return {
          key,
          value: svg.append("text").attr("class", "tick-label").attr("text-anchor", "end").attr("x", right).attr("y", y - 12),
          bar: svg.append("line").attr("class", "s-blue income-interval").attr("y1", y).attr("y2", y),
          dot: svg.append("circle").attr("class", "f-blue ring").attr("r", 5).attr("cy", y),
        };
      });
      drawStrength = (animate) => {
        const ms = animate ? duration() : 0;
        rows.forEach(({ key, value, bar, dot }) => {
          const { estimate, low, high } = robustness[period][measure.key][key];
          value.text(low == null ? estimate.toFixed(2) : `${estimate.toFixed(2)} (${low.toFixed(2)} to ${high.toFixed(2)})`);
          bar.transition().duration(ms).attr("x1", x(low ?? estimate)).attr("x2", x(high ?? estimate));
          dot.transition().duration(ms).attr("cx", x(estimate));
        });
        svg.attr("aria-label", `${measure.axis}, ${period.replace("-", " to ")}: ` + rows.map(({ key }, i) =>
          `${shown[i].label} ${robustness[period][measure.key][key].estimate.toFixed(2)}`).join(", ") + ".");
      };
      drawStrength(false);
    });

    function update(animate) {
      drawScatter(animate);
      drawStrength(animate);
    }
    selectMeasure(measure.key);
    selectPeriod(period);

    if (data.incomeRobustness) {
      const cell = (value) => (value ? `${value.estimate.toFixed(2)} (${value.low.toFixed(2)} to ${value.high.toFixed(2)})` : "");
      tableView(root, periods.map(([key, caption]) => ({
        caption: `Correlation with income, ${caption}, with 95% intervals`,
        columns: [{ label: "Ride rate" }, { label: "Pearson", num: true }, { label: "Spearman", num: true },
          { label: "Pearson, distance removed", num: true }, { label: "Spearman, distance removed", num: true }],
        rows: measures.map((m) => {
          const row = data.incomeRobustness[key][m.key];
          return [m.axis, cell(row.pearson), cell(row.spearman), cell(row.pearsonDistance), cell(row.spearmanDistance)];
        }),
      })));
    }
  };

  charts.mobilityPca = function (root, ride) {
    const { d3, data, displayName, escapeHtml, profileName, tip } = ride;
    if (!data.mobility) return;
    const { areas, profiles, varianceExplained } = data.mobility;
    const colors = new Map(profiles.map(({ id, color }) => [id, color]));
    const body = frame(root, {
      title: "Chicago’s mobility patterns in two dimensions",
      sub: `Each dot is a community area. PC1 and PC2 explain ${varianceExplained.toFixed(1)}% of the variation.`,
    });
    body.appendChild(el("div", "chart__legend", profiles.map(({ id, color }) =>
      `<span class="legend-item"><span class="legend-swatch" style="background:${color}"></span>Cluster ${id}</span>`).join("")));
    const plot = el("div");
    body.appendChild(plot);
    const pc1 = d3.extent(areas, (area) => area.pc1);
    const pc2 = d3.extent(areas, (area) => area.pc2);
    const number = d3.format(".2f");

    responsive(plot, (width) => {
      const height = Math.max(230, Math.min(320, Math.round(width * 0.65)));
      const left = 46, right = width - 12, top = 12, bottom = height - 41;
      // Preserve the same distance per unit on both axes, as in the notebook.
      const units = Math.max((pc1[1] - pc1[0] + 1) / (right - left), (pc2[1] - pc2[0] + 1) / (bottom - top));
      const centered = (extent, size) => {
        const center = (extent[0] + extent[1]) / 2;
        return [center - units * size / 2, center + units * size / 2];
      };
      const x = d3.scaleLinear().domain(centered(pc1, right - left)).range([left, right]);
      const y = d3.scaleLinear().domain(centered(pc2, bottom - top)).range([bottom, top]);
      const svg = svgIn(d3, plot, width, height, "PCA scatter plot of Chicago’s 45 community areas with mobility data, colored by profile.");
      horizontalGrid(svg, y, y.ticks(5), left, right, d3.format("~g"));
      x.ticks(6).forEach((value) => {
        svg.append("line").attr("class", value === 0 ? "axis" : "grid")
          .attr("x1", x(value)).attr("x2", x(value)).attr("y1", top).attr("y2", bottom);
        svg.append("text").attr("class", "tick-label").attr("text-anchor", "middle")
          .attr("x", x(value)).attr("y", bottom + 16).text(value);
      });
      xAxisTitle(svg, "Principal component 1", left, right, bottom, height);
      yAxisTitle(svg, "Principal component 2", left, top, bottom);

      const points = svg.append("g").selectAll("circle").data(areas, ({ id }) => id).join("circle")
        .attr("class", "mobility-point chart-endpoint").attr("r", 4.7)
        .attr("cx", ({ pc1 }) => x(pc1)).attr("cy", ({ pc2 }) => y(pc2))
        .attr("fill", ({ profile }) => colors.get(profile))
        .on("pointermove", (event, area) => tip.show(
          `<strong>${escapeHtml(displayName(area.id))}</strong><br>${escapeHtml(profileName(area.profile))}<br>PC1 ${number(area.pc1)} · PC2 ${number(area.pc2)}`,
          event,
        ))
        .on("pointerleave", tip.hide);
      points.filter(({ id }) => id === 31).raise().classed("is-stop", true).attr("r", 5.8);
    });
    revealPlot(plot);
    tableView(root, [{
      columns: [{ label: "Community area" }, { label: "PC1", num: true }, { label: "PC2", num: true }, { label: "Profile" }],
      rows: areas.map(({ id, pc1, pc2, profile }) => [escapeHtml(displayName(id)), number(pc1), number(pc2), escapeHtml(profileName(profile))]),
    }]);
  };

  charts.mobilitySilhouette = function (root, ride) {
    const { d3, data } = ride;
    if (!data.mobility) return;
    const { silhouette, profiles } = data.mobility;
    const series = [
      { key: "features", label: "Fit and scored on 12 features", color: "var(--blue)" },
      { key: "pca", label: "Fit and scored on 2 PCA axes", color: "var(--orange)" },
      { key: "pcaOnFeatures", label: "PCA groups scored on all 12 features", color: "#24766b" },
    ];
    const body = frame(root, {
      title: "How well separated are the groups?",
      sub: "Average silhouette score for two to eight groups. Higher scores mean the groups are better separated.",
    });
    body.appendChild(el("div", "chart__legend", series.map(({ label, color }) =>
      `<span class="legend-item"><span class="legend-swatch" style="background:${color}"></span>${label}</span>`).join("")));
    const plot = el("div");
    body.appendChild(plot);
    const selected = silhouette.find(({ k }) => k === profiles.length);
    const score = d3.format(".3f");

    responsive(plot, (width) => {
      const left = 51, right = width - 12, top = 13, bottom = 170, height = 214;
      const x = d3.scaleLinear().domain(d3.extent(silhouette, ({ k }) => k)).range([left, right]);
      const y = d3.scaleLinear().domain([0, 0.6]).range([bottom, top]);
      const svg = svgIn(d3, plot, width, height, "Silhouette scores for two to eight groups. Five groups are used for the mobility map.");
      horizontalGrid(svg, y, [0, 0.2, 0.4, 0.6], left, right, d3.format(".1f"));
      yAxisTitle(svg, "Mean silhouette score", left, top, bottom);
      silhouette.forEach(({ k }) => svg.append("text").attr("class", "tick-label").attr("text-anchor", "middle")
        .attr("x", x(k)).attr("y", bottom + 16).text(k));
      xAxisTitle(svg, "Number of groups", left, right, bottom, height);
      svg.append("line").attr("class", "mobility-guide chart-endpoint").attr("x1", x(selected.k)).attr("x2", x(selected.k))
        .attr("y1", y(selected.features)).attr("y2", bottom);
      series.forEach(({ key, color }) => svg.append("path").attr("class", "line chart-trace").attr("stroke", color)
        .attr("pathLength", 1).attr("d", d3.line().x(({ k }) => x(k)).y((row) => y(row[key]))(silhouette)));
      svg.append("circle").attr("class", "ring f-blue chart-endpoint").attr("cx", x(selected.k)).attr("cy", y(selected.features)).attr("r", 5);
      svg.append("text").attr("class", "strong chart-endpoint").attr("text-anchor", "middle")
        .attr("x", x(selected.k)).attr("y", y(selected.features) - 12).text(`Chosen · ${score(selected.features)}`);
    });
    revealPlot(plot);
    tableView(root, [{
      columns: [{ label: "Groups", num: true }, ...series.map(({ label }) => ({ label, num: true }))],
      rows: silhouette.map((row) => [row.k, ...series.map(({ key }) => score(row[key]))]),
    }]);
  };

  charts.mobilityResults = function (root, { d3, data }) {
    const profiles = data.mobility?.profiles;
    if (!profiles?.every(({ medians }) => medians)) return;
    const windows = [
      ["weekday_morning_rush", "Weekday morning rush"],
      ["weekday_evening_rush", "Weekday evening rush"],
      ["friday_saturday_night", "Friday and Saturday night"],
      ["weekend_afternoon", "Weekend afternoon"],
    ];
    const details = el("details", "table-view profile-results");
    details.appendChild(el("summary", null, "View cluster results"));
    const controls = el("div", "controls");
    const label = el("label", null, "Time window");
    const select = el("select");
    windows.forEach(([value, caption]) => {
      const option = el("option", null, caption);
      option.value = value;
      select.appendChild(option);
    });
    label.appendChild(select);
    controls.appendChild(label);
    const plot = el("div");
    details.append(controls, plot);
    root.appendChild(details);

    const value = d3.format(".4f");
    function draw() {
      const columns = [
        { label: "Cluster" }, { label: "Areas", num: true }, { label: "Net flow", num: true },
        { label: "Modeled share", num: true }, { label: "Entropy", num: true },
      ];
      const rows = profiles.map(({ id, count, color, medians }) => {
        const { netFlow, stationaryProbability, entropy } = medians[select.value];
        return [`<span class="profile-result-dot" aria-hidden="true" style="background:${color}"></span>${id}`,
          count, value(netFlow), value(stationaryProbability), value(entropy)];
      });
      plot.replaceChildren(dataTable({ columns, rows }));
    }
    select.addEventListener("change", draw);
    draw();
  };

  charts.incomeProfiles = function (root, { d3, data, profileName, tip }) {
    if (!data.incomeProfiles) return;
    const { groups, tests } = data.incomeProfiles;
    const color = new Map(data.mobility.profiles.map(({ id, color }) => [id, color]));
    const income = new Map(data.areas.map(({ id, income }) => [id, income / 1000]));
    const areaIncomes = d3.group(data.mobility.areas, ({ profile }) => profile);
    const highest = new Set([...groups].sort((a, b) => b.median - a.median).slice(0, 2).map(({ id }) => id));
    const money = (value) => `$${value}k`;
    const body = frame(root, { title: "Household income across the five mobility profiles" });
    let mode = "all";
    let marks;
    const select = segmented(body, "Clusters included in the test", [
      ["all", "All five"], ["restricted", "Exclude 2 and 4"],
    ], (next) => {
      mode = next;
      paintTest();
    }, { slide: true });
    const status = el("p", "analysis-stat");
    status.setAttribute("role", "status");
    const plot = el("div");
    body.append(status, el("div", "chart__legend",
      '<span class="legend-item"><span class="legend-swatch is-area" aria-hidden="true"></span>Community area</span>' +
      '<span class="legend-item"><span class="income-key income-key--range" aria-hidden="true"></span>Lowest to highest</span>' +
      '<span class="legend-item"><span class="income-key income-key--median" aria-hidden="true"></span>Median</span>'), plot);

    function paintTest() {
      const { h, p } = tests[mode];
      select(mode);
      status.textContent = `${mode === "all" ? "Kruskal–Wallis" : "Exploratory test"} · H = ${h.toFixed(1)} · p = ${p.toFixed(4)}`;
      if (marks) marks.classed("is-excluded", ({ id }) => mode === "restricted" && highest.has(id));
    }

    responsive(plot, (width) => {
      const left = 60, right = width, top = 12, bottom = 292, height = bottom + 42;
      const step = (right - left) / groups.length;
      const flipLabel = (i) => i === groups.length - 1 && step / 2 < 48;
      const y = d3.scaleLinear().domain([0, d3.max(groups, (row) => row.high)]).nice(6).range([bottom, top]);
      const svg = svgIn(d3, plot, width, height, "Lowest, median and highest household income estimates for each of the five mobility clusters.");
      horizontalGrid(svg, y, y.ticks(6), left, right, money);
      yAxisTitle(svg, "Estimated household income (USD)", left, top, bottom);
      marks = svg.selectAll("g.income-range").data(groups, ({ id }) => id).join("g")
        .attr("class", "income-range").attr("transform", (_, i) => `translate(${left + (i + 0.5) * step},0)`);
      marks.append("text").attr("class", "strong").attr("text-anchor", "middle").attr("y", bottom + 18).text(({ id }) => `Cluster ${id}`);
      marks.append("text").attr("class", "tick-label").attr("text-anchor", "middle").attr("y", bottom + 33)
        .text(({ count }) => `${count} ${count === 1 ? "area" : "areas"}`);
      marks.append("line").attr("class", "line chart-trace").attr("pathLength", 1)
        .attr("stroke", ({ id }) => color.get(id)).attr("y1", ({ low }) => y(low)).attr("y2", ({ high }) => y(high));
      marks.selectAll("circle").data(({ id }) => (areaIncomes.get(id) || []).map(({ id: area }) => ({ id, income: income.get(area) })))
        .join("circle").attr("class", "income-area-dot chart-endpoint").attr("r", 3.3)
        .attr("cx", (_, i) => (i % 3 - 1) * 6).attr("cy", (area) => y(area.income))
        .attr("fill", ({ id }) => color.get(id));
      marks.append("line").attr("class", "axis income-median chart-endpoint").attr("x1", -13).attr("x2", 13)
        .attr("y1", ({ median }) => y(median)).attr("y2", ({ median }) => y(median));
      marks.append("text").attr("class", "strong income-median-label chart-endpoint").attr("dy", "0.33em")
        // On narrow screens the last label would run off the right edge.
        .attr("x", (_, i) => (flipLabel(i) ? -16 : 16)).attr("text-anchor", (_, i) => (flipLabel(i) ? "end" : "start"))
        .attr("y", ({ median }) => y(median)).text(({ median }) => money(median));
      marks.append("rect").attr("class", "hit").attr("x", -step / 2).attr("y", top).attr("width", step).attr("height", height - top)
        .on("pointermove", (event, row) => tip.show(
          `<strong>Cluster ${row.id} · ${profileName(row.id)}</strong><br>${row.count} ${row.count === 1 ? "area" : "areas"} · Median ${money(row.median)}<br>Range ${money(row.low)}–${money(row.high)}`,
          event,
        )).on("pointerleave", tip.hide);
      paintTest();
    });
    revealPlot(plot);
    tableView(root, [{
      columns: [{ label: "Cluster" }, { label: "Areas", num: true }, { label: "Lowest", num: true },
        { label: "Median", num: true }, { label: "Highest", num: true }],
      rows: groups.map(({ id, count, low, median, high }) => [id, count, money(low), money(median), money(high)]),
    }]);
  };

  charts.stationNearby = function (root, ride) {
    const nearby = ride.data.stationAvailability?.nearby;
    if (!nearby) return;
    const body = frame(root, {
      title: "Trips at nearby stations",
      sub: "Trips per hour within 500 m, averaged across matched station hours.",
    });
    const plot = el("div");
    body.appendChild(plot);
    // Empty and full are different situations, so every bar says which one it shows.
    comparisonBars(plot, nearby.map((row) => ({
      ...row,
      label: `${row.trips} at nearby stations`,
      barLabels: {
        availableRate: "When the station is available",
        conditionRate: `When the station is ${row.condition} · +${row.difference.toFixed(2)} per hour`,
      },
    })), [
      { id: "availableRate", color: "blue" },
      { id: "conditionRate", color: "orange" },
    ], { max: 8, format: (value) => value.toFixed(2), axisLabel: "Nearby trips per hour", ticks: [0, 2, 4, 6, 8] });
  };

  charts.stationProfiles = function (root, { d3, data }) {
    const counts = data.stationAvailability?.summary;
    if (!counts) return;
    const integer = d3.format(",");
    const body = frame(root, {
      title: `${integer(counts.pairsAfter)} of ${integer(counts.pairsBefore)} area pairs stayed together`,
      sub: `Both runs cover the same ${counts.areas} community areas.`,
    });
    const table = el("div", "table-view station-table");
    table.appendChild(dataTable({
      columns: [{ label: "Trips included" }, { label: "Count", num: true }],
      rows: [["Availability known at both ends", integer(counts.knownTrips)],
        ["Both stations available", integer(counts.availableTrips)]],
    }));
    body.appendChild(table);
  };

  charts.rain = function (root, ride) {
    const { d3, data, tip } = ride;
    const titles = { "Overall": "All hours", "Weekday rush": "Weekday rush hours", "Weekend same hours": "The same hours on weekends" };
    const periods = Array.from(new Set(data.rain.map((r) => r.period)));
    const riderColors = { Customer: "blue", Subscriber: "orange" };
    const riders = Object.keys(riderColors);

    const body = frame(root, {
      title: "Rides per hour when it rains, compared with dry hours",
      sub: `100% is each rider type’s dry-weather rate. The labels at the end of the lines show the drop in rain${data.rainIntervals ? ", and the vertical bars the range of likely values (95% interval)" : ""}. May to October, 2013 to 2019.`,
    });
    const range = (interval, unit) => `${interval.low.toFixed(1)}${unit} to ${interval.high.toFixed(1)}${unit}`;
    body.appendChild(el("div", "chart__legend", riders.map((r) =>
      `<span class="legend-item"><span class="legend-swatch is-${riderColors[r]}"></span>${r}s</span>`).join("")));
    const panels = el("div", "panels");
    body.append(panels, el("p", "rain-shared-axis", "Weather condition"));

    const drawPanels = periods.map((period, pi) => {
      const rows = riders.map((rider) => data.rain.find((r) => r.period === period && r.rider === rider)).filter(Boolean);
      const panel = el("div", "panel");
      panel.appendChild(el("p", "panel__title", titles[period] || period));
      const plot = el("div", "rain-plot");
      plot.style.setProperty("--chart-delay", `${pi * 75}ms`);
      panel.appendChild(plot);
      const intervals = data.rainIntervals?.[period];
      const gap = Math.abs(rows[0].drop - rows[1].drop);
      panel.appendChild(el("p", "panel__foot", `${gap.toFixed(1)} <abbr title="percentage points">pp</abbr> gap`
        + (intervals ? `<br><span class="panel__range">likely ${range(intervals.gap, "")}</span>` : "")));
      panels.appendChild(panel);

      return (width, showScale) => {
        const h = 181, top = 8, bottom = 20;
        const svg = svgIn(d3, plot, width, h, `${titles[period] || period}: ${rows.map((r) => `${r.rider}s ${Math.round(r.drop)}% fewer rides in the rain`).join(", ")}.`);
        const xDry = showScale ? 49 : 17, xRain = width - (intervals ? 44 : 40);
        const y = d3.scaleLinear().domain([0, 100]).range([h - bottom, top]);
        horizontalGrid(svg, y, [0, 25, 50, 75, 100], xDry, xRain, showScale ? (value) => `${value}%` : null);
        if (pi === 0) yAxisTitle(svg, "% of dry-weather trips", xDry, top, h - bottom);
        svg.append("text").attr("x", xDry).attr("y", h - 5).attr("text-anchor", "middle").text("Dry");
        svg.append("text").attr("x", xRain).attr("y", h - 5).attr("text-anchor", "middle").text("Rain");
        rows.forEach((r, ri) => {
          const c = riderColors[r.rider];
          const end = 100 - r.drop;
          const interval = intervals?.[r.rider];
          // Side by side, so two overlapping intervals stay readable
          const wx = xRain + (interval ? (ri === 0 ? -3 : 3) : 0);
          if (interval) {
            const whisker = svg.append("g").attr("class", `s-${c} whisker chart-endpoint`);
            whisker.append("line").attr("x1", wx).attr("x2", wx).attr("y1", y(100 - interval.low)).attr("y2", y(100 - interval.high));
            [interval.low, interval.high].forEach((bound) => whisker.append("line")
              .attr("x1", wx - 4).attr("x2", wx + 4).attr("y1", y(100 - bound)).attr("y2", y(100 - bound)));
          }
          svg.append("line").attr("class", `line s-${c} chart-trace`).attr("pathLength", 1).attr("x1", xDry).attr("x2", wx).attr("y1", y(100)).attr("y2", y(end));
          svg.append("circle").attr("class", `f-${c} ring chart-endpoint`).attr("r", interval ? 4 : 5).attr("cx", wx).attr("cy", y(end));
          svg.append("text").attr("class", "strong tick-label chart-endpoint").attr("x", xRain + (interval ? 12 : 9)).attr("y", y(end)).attr("dy", "0.35em").text(`−${Math.round(r.drop)}%`);
        });
        svg.append("circle").attr("class", "f-ink ring").attr("r", 4).attr("cx", xDry).attr("cy", y(100));
        svg.append("rect").attr("class", "hit").attr("width", width).attr("height", h)
          .on("pointermove", (event) => tip.show(`<strong>${titles[period] || period}</strong>` + rows.map((r) =>
            `<br>${r.rider}s: ${r.dry} rides an hour dry, ${r.rainy} in the rain (−${r.drop.toFixed(1)}%`
            + (intervals ? `, likely ${range(intervals[r.rider], "%")}` : "") + ")").join(""), event))
          .on("pointerleave", tip.hide);
        if (!plot.dataset.revealReady) {
          plot.dataset.revealReady = "true";
          revealPlot(plot);
        }
      };
    });
    responsive(panels, (width) => {
      const columns = Math.min(periods.length, width >= 422 ? 3 : width >= 274 ? 2 : 1);
      const gap = parseFloat(getComputedStyle(panels).columnGap);
      const plotWidth = Math.floor((width - gap * (columns - 1) - 32) / columns);
      const widths = Array.from({ length: columns }, (_, i) => plotWidth + (i === 0 ? 32 : 0));
      panels.style.gridTemplateColumns = widths.map((panelWidth) => `${panelWidth}px`).join(" ");
      drawPanels.forEach((draw, i) => draw(widths[i % columns], i % columns === 0));
    });

    tableView(root, [{
      columns: [{ label: "Hours" }, { label: "Rider type" }, { label: "Dry rides/hour", num: true }, { label: "Rainy rides/hour", num: true }, { label: "Drop", num: true },
        ...(data.rainIntervals ? [{ label: "95% interval", num: true }] : [])],
      rows: data.rain.map((r) => [titles[r.period] || r.period, r.rider, r.dry, r.rainy, `${r.drop.toFixed(2)}%`,
        ...(data.rainIntervals ? [range(data.rainIntervals[r.period][r.rider], "%")] : [])]),
    }, ...(data.rainIntervals ? [{
      caption: "Gap between Customers and Subscribers, in percentage points",
      columns: [{ label: "Hours" }, { label: "Gap", num: true }, { label: "95% interval", num: true }],
      rows: [
        ...periods.map((period) => [titles[period] || period, data.rainIntervals[period].gap.estimate.toFixed(1), range(data.rainIntervals[period].gap, "")]),
        ...Object.entries(data.rainIntervals).filter(([, v]) => v.gapDifference).map(([, v]) =>
          ["Weekday rush minus weekend", v.gapDifference.estimate.toFixed(1), range(v.gapDifference, "")]),
      ],
    }] : [])]);
  };

})();
