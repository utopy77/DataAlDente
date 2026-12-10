(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const map = byId("route-map");
  const mapWorld = byId("map-world");
  const mapScale = byId("map-scale");
  const areaTooltip = byId("area-tooltip");
  const storyPanel = document.querySelector(".story-panel");
  const stopList = byId("stops");
  const dialog = byId("stop-editor");
  const form = byId("stop-form");
  const titleInput = byId("stop-title");
  const areaInput = byId("stop-area");
  const timeInput = byId("stop-time");
  const status = byId("status");
  const hint = byId("map-hint");
  const importInput = byId("draft-file");
  const storageKey = "DataAlDente:storyboard:v1";
  const titles = {
    rhythms: "Daily rhythms",
    flow: "Bike flow",
    groups: "Mobility profiles",
    income: "Income and population",
    trips: "Income and trip starts",
    rain: "Rain and rider types",
    stations: "Station availability",
  };
  const displayNames = { Loop: "The Loop", "Mckinley Park": "McKinley Park", Ohare: "O’Hare" };
  const endpointLabels = { unlock: "Unlock", lockup: "Lockup" };
  const endpointKeys = Object.keys(endpointLabels);
  // Generalized lake backdrop. Community boundaries come directly from the GeoJSON.
  const shore = [
    [-87.77, 42.22], [-87.73, 42.13], [-87.69, 42.08], [-87.665, 42.023],
    [-87.653, 42], [-87.65, 41.982], [-87.632, 41.964], [-87.638, 41.948],
    [-87.628, 41.923], [-87.618, 41.901], [-87.599, 41.891], [-87.604, 41.875],
    [-87.605, 41.851], [-87.603, 41.836], [-87.595, 41.817], [-87.575, 41.796],
    [-87.562, 41.775], [-87.54, 41.754], [-87.51, 41.738], [-87.46, 41.72],
    [-87.36, 41.65], [-87.23, 41.57],
  ];
  const lonScale = Math.cos(41.84 * Math.PI / 180);
  const populationFormat = new Intl.NumberFormat("en-US");
  const incomeFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const maxZoom = 8;
  const pointers = new Map();
  let view = { zoom: 1, x: 0, y: 0 };
  let pixelsPerKm;
  let inspectedArea;
  let dragOrigin;
  let dragging = false;
  let suppressClick = false;

  let areas;
  let originals;
  let defaultEndpoints;
  let endpoints;
  let bounds;
  let project;
  let unproject;
  let stops;
  let selectedKey;
  let editing;
  let pickedPoint;
  let picking = false;

  function svg(tag, attrs = {}) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    return element;
  }

  function html(tag, className, content) {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = content;
    return element;
  }

  function outline(points) {
    return `M${points.map((point) => point.map((n) => n.toFixed(2)).join(",")).join("L")}`;
  }

  function includesPoint(ring, [lon, lat]) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[j];
      if ((y1 > lat) !== (y2 > lat) && lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1) {
        inside = !inside;
      }
    }
    return inside;
  }

  function contains(area, point) {
    return area.polygons.some(([outer, ...holes]) => (
      includesPoint(outer, point) && !holes.some((hole) => includesPoint(hole, point))
    ));
  }

  function locationIsValid(areaId, at) {
    return areas.has(areaId) && Array.isArray(at) && at.length === 2 &&
      at.every(Number.isFinite) && contains(areas.get(areaId), at);
  }

  function locateArea(at) {
    return Array.from(areas).find(([, area]) => contains(area, at))[0];
  }

  function getBounds(points) {
    const lons = points.map(([lon]) => lon);
    const lats = points.map(([, lat]) => lat);
    return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
  }

  function areaPoint(area) {
    const [west, south, east, north] = getBounds(area.polygons.flat(2));
    const center = [(west + east) / 2, (south + north) / 2];
    if (contains(area, center)) return center;

    // Find an interior point when the center of the bounds is outside the area.
    let nearest = area.polygons[0][0][0];
    let distance = Infinity;
    for (let col = 1; col < 25; col++) {
      for (let row = 1; row < 25; row++) {
        const point = [west + (east - west) * col / 25, south + (north - south) * row / 25];
        const offset = Math.hypot(point[0] - center[0], point[1] - center[1]);
        if (offset < distance && contains(area, point)) {
          nearest = point;
          distance = offset;
        }
      }
    }
    return nearest;
  }

  function setStatus(message, error = false, undo) {
    status.classList.toggle("is-error", error);
    status.textContent = message;
    if (undo) {
      const button = html("button", "undo-button", "Undo");
      button.type = "button";
      button.addEventListener("click", undo);
      status.append(" ", button);
    }
  }

  function parseDraft(draft) {
    if (draft?.version !== 1 || !Array.isArray(draft.stops)) {
      throw new Error("Unrecognized draft format");
    }
    const nextEndpoints = { ...defaultEndpoints };
    if (draft.endpoints !== undefined) {
      if (!draft.endpoints || typeof draft.endpoints !== "object" || Array.isArray(draft.endpoints)) {
        throw new Error("Invalid journey endpoints");
      }
      for (const [key, value] of Object.entries(draft.endpoints)) {
        if (!Object.hasOwn(endpointLabels, key) || !locationIsValid(value?.areaId, value?.at)) {
          throw new Error("Invalid journey endpoint");
        }
        nextEndpoints[key] = { areaId: value.areaId, at: value.at };
      }
    }
    const usedKeys = new Set();
    const nextStops = draft.stops.map((stop) => {
      const { key, title, areaId, at, time } = stop;
      if (typeof key !== "string" || !key || usedKeys.has(key) || Object.hasOwn(endpointLabels, key) ||
          typeof title !== "string" || !title.trim() || title.length > 100 ||
          !locationIsValid(areaId, at) ||
          typeof time !== "string" || (time !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) {
        throw new Error("Invalid stop");
      }
      usedKeys.add(key);
      return { key, title: title.trim(), areaId, at, time };
    });
    return { stops: nextStops, endpoints: nextEndpoints };
  }

  function draftData() {
    return { version: 1, stops, endpoints };
  }

  function save(message, undo) {
    render();
    try {
      localStorage.setItem(storageKey, JSON.stringify(draftData()));
      setStatus(message, false, undo);
    } catch {
      setStatus(`${message} Download the draft to keep these changes.`, true, undo);
    }
  }

  function drawMap() {
    const { clientWidth: width, clientHeight: height } = map;
    if (!width || !height) return;

    const oldSize = map.viewBox.baseVal;
    const fitted = view.zoom === 1 && !view.x && !view.y;
    const cameraCenter = !fitted && unproject(toWorld([oldSize.width / 2, oldSize.height / 2]));
    const [west, south, east, north] = bounds;
    const pad = width < 460 ? 18 : 27;
    const scale = Math.min((width - 2 * pad) / ((east - west) * lonScale), (height - 2 * pad) / (north - south));
    const left = (width - (east - west) * lonScale * scale) / 2;
    const top = (height - (north - south) * scale) / 2;
    project = ([lon, lat]) => [left + (lon - west) * lonScale * scale, top + (north - lat) * scale];
    unproject = ([x, y]) => [west + (x - left) / (lonScale * scale), north - (y - top) / scale];
    map.setAttribute("viewBox", `0 0 ${width} ${height}`);
    pixelsPerKm = scale / 111.195;

    const coast = shore.map(project);
    // Extend the backdrop past the frame so panning can reveal land beyond the city limits.
    coast.unshift([coast[0][0], -2 * height]);
    coast.push([3 * width, coast.at(-1)[1]], [3 * width, 3 * height], [-2 * width, 3 * height], [-2 * width, -2 * height]);
    byId("land").setAttribute("d", `${outline(coast)}Z`);

    for (const area of areas.values()) {
      const rings = area.polygons.flat();
      area.path.setAttribute("d", rings.map((ring) => `${outline(ring.map(project))}Z`).join(""));
    }
    drawRoute();
    if (cameraCenter) {
      const [x, y] = project(cameraCenter);
      setView(view.zoom, width / 2 - x * view.zoom, height / 2 - y * view.zoom);
    } else {
      setView(1, 0, 0);
    }
    paintSelection();
  }

  function toScreen([x, y]) {
    return [x * view.zoom + view.x, y * view.zoom + view.y];
  }

  function toWorld([x, y]) {
    return [(x - view.x) / view.zoom, (y - view.y) / view.zoom];
  }

  function mapPoint(event) {
    const { left, top, width, height } = map.getBoundingClientRect();
    const size = map.viewBox.baseVal;
    return [(event.clientX - left) * size.width / width, (event.clientY - top) * size.height / height];
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function setView(zoom, x, y) {
    const { width, height } = map.viewBox.baseVal;
    const [west, south, east, north] = bounds;
    const [left, top] = project([west, north]);
    const [right, bottom] = project([east, south]);
    view = {
      zoom,
      x: clamp(x, width / 2 - right * zoom, width / 2 - left * zoom),
      y: clamp(y, height / 2 - bottom * zoom, height / 2 - top * zoom),
    };
    hideArea();
    mapWorld.setAttribute("transform", `translate(${view.x} ${view.y}) scale(${zoom})`);
    const label = byId("lake-label");
    const [labelX, labelY] = toScreen(project([-87.55, 41.984]));
    label.setAttribute("x", zoom === 1 ? Math.min(width - 71, labelX) : labelX);
    label.setAttribute("y", labelY);
    label.toggleAttribute("hidden", width < 355);

    const scaledKm = pixelsPerKm * zoom;
    const distance = [5, 2, 1, .5, .2, .1].find((km) => km * scaledKm <= 90) || .1;
    mapScale.textContent = distance >= 1 ? `${distance} km` : `${distance * 1000} m`;
    mapScale.style.width = `${distance * scaledKm}px`;
    mapScale.hidden = false;
    byId("zoom-out").disabled = zoom <= 1;
    byId("zoom-in").disabled = zoom >= maxZoom;
    drawMarkers();
  }

  function zoomAt(factor, origin, destination = origin) {
    const zoom = clamp(view.zoom * factor, 1, maxZoom);
    const [x, y] = toWorld(origin);
    setView(zoom, destination[0] - x * zoom, destination[1] - y * zoom);
  }

  function zoomBy(factor) {
    const { width, height } = map.viewBox.baseVal;
    zoomAt(factor, [width / 2, height / 2]);
  }

  function unchangedStop(stop) {
    const original = originals.get(stop.key);
    return original && original.at.every((value, i) => stop.at[i] === value);
  }

  function drawRoute() {
    const journey = byId("journey");
    journey.replaceChildren();

    const route = [{ key: "unlock", ...endpoints.unlock }, ...stops, { key: "lockup", ...endpoints.lockup }];
    const segments = [];
    for (let i = 1; i < route.length; i++) {
      const from = route[i - 1];
      const to = route[i];
      const known = unchangedStop(from) && unchangedStop(to) && originals.get(to.key).previous === from.key;
      const waypoints = known ? originals.get(to.key).ride : [];
      segments.push({ d: outline([from.at, ...waypoints, to.at].map(project)), known });
    }
    for (const { d, known } of segments) {
      if (known) journey.append(svg("path", { d, class: "route-outline" }));
    }
    for (const { d, known } of segments) {
      journey.append(svg("path", { d, class: known ? "route-leg" : "route-leg draft-leg" }));
    }
    byId("draft-legend").hidden = segments.every(({ known }) => known);
  }

  function drawMarkers() {
    const endpointLayer = byId("endpoints");
    const leaders = byId("pin-leaders");
    const pins = byId("stop-pins");
    endpointLayer.replaceChildren();
    leaders.replaceChildren();
    pins.replaceChildren();
    const { width, height } = map.viewBox.baseVal;

    const occupied = [];
    for (const key of endpointKeys) {
      const point = endpoints[key];
      const [x, y] = toScreen(project(point.at));
      if (x < 0 || x > width || y < 0 || y > height) continue;
      const name = `${endpointLabels[key]} · ${areaName(point.areaId)}`;
      const endpoint = svg("g", {
        class: "endpoint-pin", role: "button", tabindex: "0", "aria-label": `Move ${name}`,
        transform: `translate(${x} ${y})`,
      });
      const label = svg("title");
      label.textContent = name;
      endpoint.append(label, svg("circle", { r: 9, fill: "transparent", "aria-hidden": "true" }),
        svg("circle", { r: 4.3, class: "endpoint", "aria-hidden": "true" }));
      bindMarker(endpoint, () => editEndpoint(key));
      endpointLayer.append(endpoint);
      occupied.push({ x, y, radius: 9 });
    }

    stops.forEach((stop, i) => {
      const [x, y] = toScreen(project(stop.at));
      if (x < 0 || x > width || y < 0 || y > height) return;
      const radius = i < 9 ? 9.5 : 12;
      const [cx, cy] = placePin(x, y, radius, occupied);
      occupied.push({ x: cx, y: cy, radius });
      if (cx !== x || cy !== y) {
        leaders.append(svg("line", { x1: x, y1: y, x2: cx, y2: cy, class: "pin-leader" }));
        leaders.append(svg("circle", { cx: x, cy: y, r: 2.1, class: "pin-anchor" }));
      }
      const active = stop.key === selectedKey;
      const pin = svg("g", {
        class: active ? "stop-pin is-selected" : "stop-pin", role: "button", tabindex: "0", "aria-pressed": active,
        "data-stop": stop.key, "aria-label": `Stop ${i + 1}, ${stop.title}, ${areaName(stop.areaId)}`,
        transform: `translate(${cx} ${cy})`,
      });
      const label = svg("text", { "aria-hidden": "true" });
      label.textContent = i + 1;
      pin.append(svg("circle", { r: radius }), label);
      bindMarker(pin, () => selectStop(stop.key));
      pins.append(pin);
    });
  }

  function bindMarker(marker, activate) {
    marker.addEventListener("click", activate);
    marker.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        activate();
      }
    });
  }

  function placePin(x, y, radius, occupied) {
    const { width, height } = map.viewBox.baseVal;
    const fits = (cx, cy) => cx > radius && cx < width - radius && cy > radius && cy < height - radius &&
      occupied.every((pin) => Math.hypot(pin.x - cx, pin.y - cy) >= pin.radius + radius + 2);
    if (fits(x, y)) return [x, y];

    for (let distance = 17; distance <= 119; distance += 17) {
      for (let direction = 0; direction < 12; direction++) {
        const angle = direction * Math.PI / 6;
        const cx = x + distance * Math.cos(angle);
        const cy = y + distance * Math.sin(angle);
        if (fits(cx, cy)) return [cx, cy];
      }
    }
    return [x, y];
  }

  function areaName(id) {
    return areas.get(id).name;
  }

  function render() {
    const rows = stops.map((stop, i) => {
      const row = document.createElement("li");
      const button = html("button", "stop-row", "");
      const number = html("span", "stop-index", i + 1);
      const copy = document.createElement("span");
      const time = html("span", "stop-time", stop.time);
      copy.append(html("span", "stop-title", stop.title), html("span", "stop-place", areaName(stop.areaId)));
      button.type = "button";
      button.dataset.stop = stop.key;
      button.append(number, copy, time);
      button.addEventListener("click", () => selectStop(stop.key));
      row.append(button);
      return row;
    });
    stopList.replaceChildren(...rows);
    byId("stop-count").textContent = stops.length;
    byId("stop-count").hidden = false;
    byId("stop-help").hidden = !stops.length;
    byId("empty-stops").textContent = "Add a story stop to continue the ride.";
    byId("empty-stops").hidden = !!stops.length;
    for (const key of endpointKeys) byId(`${key}-place`).textContent = areaName(endpoints[key].areaId);
    byId("endpoint-actions").hidden = false;
    if (project) {
      drawRoute();
      drawMarkers();
    }
    paintSelection();
  }

  function paintSelection() {
    const index = stops.findIndex((stop) => stop.key === selectedKey);
    const activeArea = stops[index]?.areaId;
    const visited = new Set(stops.map(({ areaId }) => areaId));
    for (const [id, area] of areas) {
      area.path.classList.toggle("has-stop", visited.has(id));
      area.path.classList.toggle("is-selected", id === activeArea);
    }
    for (const control of document.querySelectorAll("[data-stop]")) {
      const active = selectedKey === control.dataset.stop;
      control.classList.toggle("is-selected", active);
      control.setAttribute("aria-pressed", active);
    }
    byId("stop-actions").hidden = index < 0;
    byId("move-earlier").disabled = index <= 0;
    byId("move-later").disabled = index >= stops.length - 1;
  }

  function selectStop(key) {
    if (picking) return;
    selectedKey = key;
    showOnMap(stops.find((candidate) => candidate.key === key).at);
    paintSelection();
  }

  function showOnMap(location) {
    const at = project(location);
    const [x, y] = toScreen(at);
    const { width, height } = map.viewBox.baseVal;
    if (x < 10 || x > width - 10 || y < 10 || y > height - 10) {
      setView(view.zoom, width / 2 - at[0] * view.zoom, height / 2 - at[1] * view.zoom);
    }
  }

  function moveStop(offset) {
    const index = stops.findIndex((stop) => stop.key === selectedKey);
    const target = index + offset;
    if (index < 0 || target < 0 || target >= stops.length) return;
    const [stop] = stops.splice(index, 1);
    stops.splice(target, 0, stop);
    save(`${stop.title} moved to stop ${target + 1}.`);
    const active = document.activeElement;
    if (active.disabled) byId(offset < 0 ? "move-later" : "move-earlier").focus();
  }

  function focusSelected() {
    const row = Array.from(stopList.querySelectorAll("button")).find((button) => button.dataset.stop === selectedKey);
    (row || byId("add-stop")).focus();
  }

  function editStop(stop) {
    editing = stop;
    pickedPoint = stop ? { areaId: stop.areaId, at: stop.at } : null;
    const locationOnly = Object.hasOwn(endpointLabels, stop?.key);
    byId("editor-title").textContent = locationOnly ? `Move ${endpointLabels[stop.key].toLowerCase()}` : stop ? "Edit stop" : "Add stop";
    byId("save-stop").textContent = locationOnly ? "Save location" : "Save stop";
    byId("stop-title-field").hidden = locationOnly;
    byId("stop-time-field").hidden = locationOnly;
    byId("editor-fields").classList.toggle("is-location-only", locationOnly);
    titleInput.disabled = locationOnly;
    timeInput.disabled = locationOnly;
    titleInput.setCustomValidity("");
    titleInput.value = stop?.title || "";
    timeInput.value = stop?.time || "";
    areaInput.value = stop?.areaId || stops.find(({ key }) => key === selectedKey)?.areaId || "7";
    dialog.showModal();
    (locationOnly ? areaInput : titleInput).focus();
  }

  function editEndpoint(key) {
    if (!picking) editStop({ key, ...endpoints[key] });
  }

  function closePicker() {
    picking = false;
    storyPanel.inert = false;
    map.classList.remove("is-picking");
    hint.hidden = true;
    dialog.showModal();
    areaInput.focus();
  }

  function startPicker() {
    dialog.close();
    picking = true;
    storyPanel.inert = true;
    hideArea();
    map.classList.add("is-picking");
    const cancel = html("button", "button button-outline", "Cancel");
    cancel.type = "button";
    cancel.addEventListener("click", closePicker);
    hint.replaceChildren("Click a point inside a Chicago community area.", cancel);
    hint.hidden = false;
    byId("map-frame").scrollIntoView({ block: "nearest" });
    cancel.focus({ preventScroll: true });
  }

  function pickLocation(event) {
    const areaId = Number(event.target.closest("[data-area]")?.dataset.area);
    if (!areas.has(areaId)) return;
    const at = unproject(toWorld(mapPoint(event)));
    if (!contains(areas.get(areaId), at)) return;
    pickedPoint = { areaId, at };
    areaInput.value = areaId;
    closePicker();
  }

  function hideArea() {
    inspectedArea?.path.classList.remove("is-inspected");
    inspectedArea = undefined;
    areaTooltip.hidden = true;
  }

  function inspectArea(event) {
    const id = Number(event.target.closest("[data-area]")?.dataset.area);
    const area = areas.get(id);
    if (!area || picking || dragging) {
      hideArea();
      return;
    }
    if (area !== inspectedArea) {
      hideArea();
      inspectedArea = area;
      area.path.classList.add("is-inspected");
      byId("tooltip-name").textContent = area.name;
      byId("tooltip-population").textContent = Number.isFinite(area.population) ? populationFormat.format(area.population) : "No data";
      byId("tooltip-income").textContent = Number.isFinite(area.income) ? incomeFormat.format(area.income) : "No data";
      areaTooltip.hidden = false;
    }
    const [x, y] = mapPoint(event);
    const { width, height } = map.viewBox.baseVal;
    const { offsetWidth: tooltipWidth, offsetHeight: tooltipHeight } = areaTooltip;
    const offsetX = x + tooltipWidth + 20 <= width ? x + 12 : x - tooltipWidth - 12;
    const offsetY = y + tooltipHeight + 20 <= height ? y + 12 : y - tooltipHeight - 12;
    areaTooltip.style.left = `${clamp(offsetX, 8, width - tooltipWidth - 8)}px`;
    areaTooltip.style.top = `${clamp(offsetY, 8, height - tooltipHeight - 8)}px`;
  }

  function beginPointer(event) {
    if (event.button !== 0) return;
    const point = mapPoint(event);
    if (!pointers.size) {
      dragOrigin = point;
      suppressClick = false;
    }
    pointers.set(event.pointerId, point);
  }

  function gesture() {
    const [first, second] = pointers.values();
    if (!second) return { center: first, separation: 0 };
    return {
      center: [(first[0] + second[0]) / 2, (first[1] + second[1]) / 2],
      separation: Math.hypot(first[0] - second[0], first[1] - second[1]),
    };
  }

  function movePointer(event) {
    if (!pointers.has(event.pointerId)) {
      if (event.pointerType !== "touch") inspectArea(event);
      return;
    }
    const previous = gesture();
    pointers.set(event.pointerId, mapPoint(event));
    const next = gesture();
    const origin = dragging || previous.separation ? previous.center : dragOrigin;
    if (!dragging) {
      const travel = Math.hypot(next.center[0] - origin[0], next.center[1] - origin[1]);
      if (pointers.size < 2 && travel < 4) return;
      dragging = true;
      suppressClick = true;
      map.classList.add("is-dragging");
      for (const id of pointers.keys()) map.setPointerCapture(id);
    }
    const factor = previous.separation > 0 && next.separation > 0 ? next.separation / previous.separation : 1;
    zoomAt(factor, origin, next.center);
  }

  function endPointer(event) {
    pointers.delete(event.pointerId);
    if (!pointers.size) {
      dragging = false;
      map.classList.remove("is-dragging");
    }
  }

  function bindMap() {
    byId("map-controls").hidden = false;
    byId("zoom-in").addEventListener("click", () => zoomBy(1.5));
    byId("zoom-out").addEventListener("click", () => zoomBy(1 / 1.5));
    byId("reset-map").addEventListener("click", () => setView(1, 0, 0));
    map.addEventListener("wheel", (event) => {
      event.preventDefault();
      const units = [1, 16, map.clientHeight][event.deltaMode];
      zoomAt(2 ** (-event.deltaY * units * .003), mapPoint(event));
    }, { passive: false });
    map.addEventListener("pointerdown", beginPointer);
    map.addEventListener("pointermove", movePointer);
    map.addEventListener("pointerup", endPointer);
    map.addEventListener("pointercancel", endPointer);
    map.addEventListener("pointerleave", (event) => {
      hideArea();
      if (!dragging) endPointer(event);
    });
    map.addEventListener("click", (event) => {
      if (suppressClick && event.detail > 0) {
        suppressClick = false;
        event.stopPropagation();
        return;
      }
      if (picking) pickLocation(event);
      else if (!event.target.closest(".stop-pin, .endpoint-pin")) inspectArea(event);
    }, true);
    map.addEventListener("keydown", (event) => {
      if (event.target !== map) return;
      const pan = { ArrowLeft: [42, 0], ArrowRight: [-42, 0], ArrowUp: [0, 42], ArrowDown: [0, -42] }[event.key];
      if (pan) setView(view.zoom, view.x + pan[0], view.y + pan[1]);
      else if (event.key === "+" || event.key === "=") zoomBy(1.5);
      else if (event.key === "-") zoomBy(1 / 1.5);
      else if (event.key === "Home") setView(1, 0, 0);
      else return;
      event.preventDefault();
    });
  }

  function download() {
    const blob = new Blob([JSON.stringify(draftData(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "chicago-storyboard.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function replaceDraft(next, nextKey, message) {
    const previous = draftData();
    const previousKey = selectedKey;
    ({ stops, endpoints } = next);
    selectedKey = nextKey;
    save(message, () => {
      ({ stops, endpoints } = previous);
      selectedKey = previousKey;
      save("Previous draft restored.");
      focusSelected();
    });
    focusSelected();
  }

  function bindControls() {
    byId("add-stop").addEventListener("click", () => editStop());
    byId("edit-stop").addEventListener("click", () => editStop(stops.find(({ key }) => key === selectedKey)));
    for (const key of endpointKeys) byId(`edit-${key}`).addEventListener("click", () => editEndpoint(key));
    byId("move-earlier").addEventListener("click", () => moveStop(-1));
    byId("move-later").addEventListener("click", () => moveStop(1));
    byId("remove-stop").addEventListener("click", () => {
      const index = stops.findIndex(({ key }) => key === selectedKey);
      const nextStops = stops.filter(({ key }) => key !== selectedKey);
      replaceDraft({ stops: nextStops, endpoints }, nextStops[index]?.key || nextStops[index - 1]?.key, `${stops[index].title} removed.`);
    });
    byId("cancel-editor").addEventListener("click", () => dialog.close());
    byId("pick-location").addEventListener("click", startPicker);
    titleInput.addEventListener("input", () => titleInput.setCustomValidity(""));
    areaInput.addEventListener("change", () => {
      pickedPoint = editing?.areaId === Number(areaInput.value) ? { areaId: editing.areaId, at: editing.at } : null;
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && picking) closePicker();
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const key = editing?.key;
      const locationOnly = Object.hasOwn(endpointLabels, key);
      const title = titleInput.value.trim();
      if (!locationOnly && !title) {
        titleInput.setCustomValidity("Enter a stop title.");
        titleInput.reportValidity();
        return;
      }
      const areaId = Number(areaInput.value);
      const at = pickedPoint?.areaId === areaId ? pickedPoint.at : areaPoint(areas.get(areaId));
      if (locationOnly) {
        endpoints = { ...endpoints, [key]: { areaId, at } };
        dialog.close();
        save(`${endpointLabels[key]} moved to ${areaName(areaId)}.`);
        showOnMap(at);
        byId(`edit-${key}`).focus();
        return;
      }
      const stop = { key: key || crypto.randomUUID(), title, areaId, at, time: timeInput.value };
      if (editing) stops = stops.map((previous) => previous.key === stop.key ? stop : previous);
      else stops.push(stop);
      selectedKey = stop.key;
      dialog.close();
      save(`${title} ${editing ? "updated" : "added"}.`);
      focusSelected();
    });
    byId("download-draft").addEventListener("click", download);
    byId("import-draft").addEventListener("click", () => importInput.click());
    importInput.addEventListener("change", async () => {
      const [file] = importInput.files;
      if (!file) return;
      try {
        const next = parseDraft(JSON.parse(await file.text()));
        replaceDraft(next, next.stops[0]?.key, "Draft imported.");
      } catch {
        setStatus("Choose a valid Chicago storyboard draft.", true);
      } finally {
        importInput.value = "";
      }
    });
  }

  function start(geo, route, demographics) {
    const areaLayer = byId("community-areas");
    const stats = new Map(demographics.areas.map(({ id, population, income }) => [id, { population, income }]));
    byId("tooltip-source").textContent = `${demographics.estimatePeriod} ACS · ${demographics.incomeCurrency}`;
    areas = new Map(geo.features.map(({ properties, geometry }) => {
      const id = Number(properties.area_id);
      const name = displayNames[properties.area_name] || properties.area_name;
      const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
      const path = svg("path", { class: "community-area", "data-area": id });
      areaLayer.append(path);
      return [id, { name, polygons, path, ...stats.get(id) }];
    }));
    bounds = getBounds(Array.from(areas.values()).flatMap(({ polygons }) => polygons.flat(2)));
    for (const [id, area] of Array.from(areas).sort((a, b) => a[1].name.localeCompare(b[1].name))) {
      areaInput.add(new Option(area.name, id));
    }
    const areaCount = byId("area-count");
    areaCount.textContent = `${areas.size} community areas`;
    areaCount.hidden = false;

    originals = new Map(route.stops.map((stop, i) => [stop.key, { ...stop, previous: route.stops[i - 1]?.key }]));
    defaultEndpoints = Object.fromEntries(endpointKeys.map((key) => {
      const { at } = originals.get(key);
      return [key, { at, areaId: locateArea(at) }];
    }));
    endpoints = defaultEndpoints;
    stops = route.stops.filter(({ key }) => !Object.hasOwn(endpointLabels, key)).map(({ key, time, at }) => ({
      key, time, at, title: titles[key] || key, areaId: locateArea(at),
    }));
    try {
      const draft = localStorage.getItem(storageKey);
      if (draft) {
        ({ stops, endpoints } = parseDraft(JSON.parse(draft)));
        setStatus("Draft restored from this browser.");
      } else {
        setStatus("Edits save in this browser.");
      }
    } catch {
      setStatus("Original stops loaded. Download a draft to keep a copy of your edits.");
    }
    selectedKey = stops[0]?.key;
    render();
    drawMap();
    new ResizeObserver(drawMap).observe(map);
    bindControls();
    bindMap();
    storyPanel.setAttribute("aria-busy", "false");
    for (const id of ["add-stop", "download-draft", "import-draft"]) byId(id).disabled = false;
  }

  const dataPath = new URL("../data/", document.currentScript.src);
  async function load(file) {
    const response = await fetch(new URL(file, dataPath));
    if (!response.ok) throw new Error(`Could not load ${file} (${response.status})`);
    return response.json();
  }

  Promise.all([load("community_areas.geojson"), load("route.json"), load("community_demographics.json")])
    .then(([geo, route, demographics]) => start(geo, route, demographics))
    .catch((error) => {
      console.error(error);
      storyPanel.setAttribute("aria-busy", "false");
      byId("empty-stops").textContent = "Could not load the journey. Open this page from the site or a local web server.";
    });
})();
