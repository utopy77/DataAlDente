/*
 * Sticky map of Chicago's community areas that changes as the reader scrolls.
 *
 * Every <section class="scrolly"> gets its own map. Each <div class="step" data-step="KEY">
 * inside it shows the map state KEY from assets/data/story_steps.json when it reaches
 * the middle of the screen. A step can have (see README.md):
 *   values:     { area_id: number }          -> sequential blue scale (diverging: true -> red/blue around 0)
 *   categories: { area_id: "Cluster name" }  -> one color per category (max 8)
 *   highlight:  [area_id, ...]               -> those areas in blue, the rest in light gray
 *   todo:       "what data goes here"        -> gray map with a "data to come" note
 *   label, legend, format (d3-format string, e.g. ".1%")
 */
(function () {
  "use strict";

  const BASE = window.SITE_BASEURL || "";
  const SEQUENTIAL = ["#cce3fd", "#84b9f3", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"];
  const DIVERGING = ["#b8292a", "#ec4647", "#f4a3a3", "#efefef", "#9dc8f7", "#338ced", "#0f4a96"];
  // Fixed categorical order (colorblind-checked); never cycle past 8.
  const PALETTE = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
  const BASE_FILL = "#e6e9ee";
  const NO_DATA = "#d0d4da";
  const HIGHLIGHT = "#257de0";
  const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  Promise.all([
    d3.json(BASE + "/assets/data/community_areas.geojson"),
    d3.json(BASE + "/assets/data/story_steps.json"),
  ]).then(([geo, data]) => {
    document.querySelectorAll(".scrolly").forEach((section) => setupSection(section, geo, data.steps || {}));
  }).catch((err) => {
    console.error("Could not load the map data", err);
    document.querySelectorAll("[data-scrolly-map]").forEach((el) => {
      el.innerHTML = '<p class="map-error">The map could not be loaded.</p>';
    });
  });

  function setupSection(section, geo, steps) {
    const container = section.querySelector("[data-scrolly-map]");
    // Fit Chicago to the map width; the height follows from the city's shape.
    const width = 460;
    const projection = d3.geoMercator().fitWidth(width - 16, geo);
    const path = d3.geoPath(projection);
    const height = Math.ceil(path.bounds(geo)[1][1]) + 8;
    projection.translate([projection.translate()[0] + 8, projection.translate()[1] + 4]);

    container.innerHTML = "";
    const label = d3.select(container).append("p").attr("class", "map-label");
    const svg = d3.select(container).append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .attr("preserveAspectRatio", "xMidYMin meet")  // keep the map right under its title
      .attr("role", "img");
    const legend = d3.select(container).append("div").attr("class", "map-legend");
    const tooltip = d3.select(container).append("div").attr("class", "map-tooltip").style("opacity", 0);

    let current = { step: {}, valueOf: () => null, format: (v) => v };

    const areas = svg.append("g").selectAll("path")
      .data(geo.features)
      .join("path")
      .attr("class", "area")
      .attr("d", path)
      .attr("fill", BASE_FILL)
      .on("pointermove", (event, d) => {
        const name = d.properties.area_name;
        const v = current.valueOf(d);
        const [x, y] = d3.pointer(event, container);
        tooltip.style("opacity", 1)
          .style("left", `${x + 12}px`).style("top", `${y + 12}px`)
          .html(`<strong>${name}</strong>${v == null ? "" : `<br>${current.format(v)}`}`);
      })
      .on("pointerleave", () => tooltip.style("opacity", 0));

    function render(key) {
      const step = steps[key] || {};
      const id = (d) => String(d.properties.area_id);
      let fill = () => BASE_FILL;
      let valueOf = () => null;
      let format = (v) => v;
      legend.html("");

      if (step.values) {
        const vals = Object.values(step.values).filter((v) => v != null && !isNaN(v));
        format = d3.format(step.format || ",.3~g");
        let scale;
        if (step.diverging) {
          const bound = d3.max(vals, Math.abs) || 1;
          scale = d3.scaleSequential(d3.interpolateRgbBasis(DIVERGING)).domain([-bound, bound]);
        } else {
          scale = d3.scaleSequential(d3.interpolateRgbBasis(SEQUENTIAL)).domain([Math.min(0, d3.min(vals)), d3.max(vals)]);
        }
        valueOf = (d) => step.values[id(d)];
        fill = (d) => (valueOf(d) == null ? NO_DATA : scale(valueOf(d)));
        drawGradientLegend(scale, step.legend || step.label || "", format);
      } else if (step.categories) {
        const cats = Array.from(new Set(Object.values(step.categories))).sort();
        const color = d3.scaleOrdinal(cats, PALETTE);
        valueOf = (d) => step.categories[id(d)];
        fill = (d) => (valueOf(d) == null ? NO_DATA : color(valueOf(d)));
        cats.forEach((c) => swatch(color(c), c));
        swatch(NO_DATA, "No trips");
      } else if (step.highlight) {
        const set = new Set(step.highlight.map(String));
        fill = (d) => (set.has(id(d)) ? HIGHLIGHT : BASE_FILL);
      } else if (step.todo) {
        fill = () => NO_DATA;
        legend.append("p").attr("class", "map-todo").text(`Data to come: ${step.todo}`);
      }

      current = { step, valueOf, format };
      label.text(step.label || "");
      svg.attr("aria-label", step.label ? `Map: ${step.label}` : "Map of Chicago's community areas");
      areas.classed("is-highlighted", (d) => !!step.highlight && step.highlight.map(String).includes(id(d)));
      if (REDUCED_MOTION) areas.attr("fill", fill);
      else areas.transition().duration(600).attr("fill", fill);
    }

    function swatch(color, text) {
      const item = legend.append("span").attr("class", "legend-item");
      item.append("span").attr("class", "legend-swatch").style("background", color);
      item.append("span").text(text);
    }

    function drawGradientLegend(scale, title, format) {
      const [lo, hi] = scale.domain();
      const stops = d3.range(0, 1.0001, 0.1).map((t) => scale(lo + t * (hi - lo)));
      legend.append("div").attr("class", "legend-title").text(title);
      legend.append("div").attr("class", "legend-gradient")
        .style("background", `linear-gradient(to right, ${stops.join(",")})`);
      const ticks = legend.append("div").attr("class", "legend-ticks");
      ticks.append("span").text(format(lo));
      ticks.append("span").text(format(hi));
    }

    const stepEls = section.querySelectorAll(".step");
    if (stepEls.length) render(stepEls[0].dataset.step);
    // For debugging from the browser console: document.querySelector(".scrolly").scrollyRender("income")
    section.scrollyRender = render;

    const scroller = scrollama();
    scroller.setup({ step: stepEls, offset: 0.55 })
      .onStepEnter(({ element }) => {
        stepEls.forEach((el) => el.classList.toggle("is-active", el === element));
        render(element.dataset.step);
      });
    window.addEventListener("resize", () => scroller.resize());
  }
})();
