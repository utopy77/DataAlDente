"""Export the saved results used by the site without rerunning the notebook."""

import argparse
import base64
import json
import re
import struct
from html import unescape
from io import BytesIO
from pathlib import Path
from statistics import median

from PIL import Image


SITE = Path(__file__).resolve().parents[1]


def output(cells, cell_id, mime):
    for item in cells[cell_id]["outputs"]:
        if mime == "stream" and item["output_type"] == "stream":
            return "".join(item["text"])
        if mime in item.get("data", {}):
            return item["data"][mime]
    raise ValueError(f"Cell {cell_id} has no saved {mime} output")


def table(cells, cell_id):
    html = "".join(output(cells, cell_id, "text/html"))
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", html, flags=re.S)
    fields = [
        [unescape(value.strip()) for value in re.findall(r"<t[dh]>(.*?)</t[dh]>", row)]
        for row in rows
    ]
    headers, *body = fields
    return {row[0]: dict(zip(headers[1:], row[1:], strict=True)) for row in body}


def array(data):
    formats = {"i1": "b", "f4": "f", "f8": "d"}
    return [
        value for (value,) in struct.iter_unpack(
            "<" + formats[data["dtype"]], base64.b64decode(data["bdata"])
        )
    ]


def png_bytes(content):
    return base64.b64decode("".join(content))


def trace_curve(image, box, color, count, zero_y, units_per_pixel, digits, *, ignore=None):
    """Read plotted samples from the saved image when the notebook only displays the figure."""
    left, top, right, bottom = box
    pixels = image.load()
    samples = []
    # Antialiasing reduces saturation. Channel differences preserve the curve's hue.
    target = (color[0] - color[1], color[1] - color[2])
    magnitude = target[0] ** 2 + target[1] ** 2

    def matches(pixel):
        rg, gb = pixel[0] - pixel[1], pixel[1] - pixel[2]
        strength = (rg * target[0] + gb * target[1]) / magnitude
        return strength > 0.27 and abs(rg * target[1] - gb * target[0]) < 0.025 * magnitude

    for hour in range(count):
        column = round(left + (right - left) * hour / (count - 1))
        for offset in (0, -1, 1, -2, 2, -3, 3, -4, 4):
            x = column + offset
            hits = [
                y for y in range(top, bottom + 1)
                if left <= x <= right
                and not (ignore and ignore[0] <= x <= ignore[2] and ignore[1] <= y <= ignore[3])
                and matches(pixels[x, y])
            ]
            if hits:
                value = (zero_y - median(hits)) * units_per_pixel
                samples.append(round(value, digits))
                break
        else:
            samples.append(None)

    # Near a crossing or the horizontal axis the source image can hide one line.
    # Only bridge short interior gaps with visible samples on both sides.
    visible = [index for index, value in enumerate(samples) if value is not None]
    if not visible or visible[0] != 0 or visible[-1] != count - 1:
        raise ValueError("A curve endpoint is missing; check the figure calibration")
    for before, after in zip(visible, visible[1:]):
        span = after - before
        if span > 5:
            raise ValueError("A long stretch of a curve is missing; check the figure calibration")
        for index in range(before + 1, after):
            fraction = (index - before) / span
            samples[index] = round(samples[before] + fraction * (samples[after] - samples[before]), digits)
    return samples


def rhythm_results(figures):
    weekly = Image.open(BytesIO(png_bytes(figures["weekly-flows.png"]))).convert("RGB")
    riders = Image.open(BytesIO(png_bytes(figures["rider-profiles.png"]))).convert("RGB")
    if weekly.size != (1293, 537) or riders.size != (1418, 490):
        raise ValueError("The rhythm figures changed size; check the axis calibration")

    blue, orange = (37, 125, 224), (244, 114, 48)
    flow = {
        area: trace_curve(weekly, (89, 35, 1282, 456), color, 168, 245.8, 1 / 211.5, 2)
        for area, color in ((7, orange), (32, blue))
    }
    profiles = {}
    for period, left, right in (("weekday", 81, 733), ("weekend", 756, 1407)):
        # The legend sits inside the weekday plot. Its swatches are not data.
        ignore = (590, 91, 631, 123) if period == "weekday" else None
        profiles[period] = {
            rider: trace_curve(
                riders, (left, 76, right, 431), color, 24, 432, 1000 / (432 - 115), -1,
                ignore=ignore,
            )
            for rider, color in (("Customer", blue), ("Subscriber", orange))
        }
    return {"netFlow": flow, "riderProfiles": profiles}


def export(notebook):
    cells = {cell["id"]: cell for cell in json.loads(notebook.read_text())["cells"]}
    boundaries, stations = output(cells, "df91a2bc", "application/vnd.plotly.v1+json")["data"]
    all_ids = array(boundaries["locations"])
    names = dict(zip(boundaries["hovertext"], all_ids, strict=True))
    coverage = output(cells, "8c398ae3", "stream")
    trip_counts = [int(value) for value in re.findall(r": (\d+)\s*$", coverage, flags=re.M)]
    total, kept, excluded = trip_counts
    areas_with_trips = int(output(cells, "568e868f", "stream").strip())
    outside = int(re.search(r": (\d+)", output(cells, "382a69e6", "stream"))[1])
    total_stations = len(stations["text"])

    income_map, = output(cells, "c9495a3c", "application/vnd.plotly.v1+json")["data"]
    area_ids = array(income_map["locations"])
    income_pop = array(income_map["customdata"])
    areas = [
        {"id": area_id, "income": round(income), "population": int(population)}
        for area_id, income, population in zip(
            area_ids, array(income_map["z"]), income_pop[1::2], strict=True
        )
    ]
    if len(areas) != areas_with_trips or total != kept + excluded:
        raise ValueError("Notebook counts and data do not agree")

    # These two map assets use simplified boundaries and the existing spatial join.
    # Verify they still describe the same areas and station locations.
    data_dir = SITE / "assets/data"
    geo = json.loads((data_dir / "community_areas.geojson").read_text())
    if {int(f["properties"]["area_id"]) for f in geo["features"]} != set(all_ids):
        raise ValueError("The map boundaries need refreshing")
    notebook_stations = set(zip(
        stations["text"],
        (round(lon, 5) for lon in array(stations["lon"])),
        (round(lat, 5) for lat in array(stations["lat"])),
        strict=True,
    ))
    marker_rows = json.loads((data_dir / "stations.json").read_text())
    if len(marker_rows) != total_stations - outside or any(
        (name, lon, lat) not in notebook_stations
        for lon, lat, _, name in marker_rows
    ):
        raise ValueError("The map station locations need refreshing")

    flow = [
        {"id": names[name], **{key: float(value) for key, value in row.items()}}
        for name, row in table(cells, "70f62e61").items()
    ]
    rain = [
        {
            "period": row["Period"], "rider": row["Rider type"],
            "dry": float(row["Dry rides/hour"]), "rainy": float(row["Rainy rides/hour"]),
            "drop": float(row["Drop (%)"]),
        }
        for row in table(cells, "fd20db4b8ab687b9").values()
    ]
    correlations = table(cells, "5650fc55")
    per_station = [
        float(value) for value in re.findall(
            r"(?m)^Correlation trips per station per day, .* ([\d.]+)$",
            output(cells, "bfef71f043a24754", "stream"),
        )
    ]
    correlations["Departures per station per operating day"] = dict(
        zip(("2013-2019", "2017-2019"), per_station, strict=True)
    )
    income = [
        {"measure": measure, "periods": {year: float(value) for year, value in row.items()}}
        for measure, row in correlations.items()
    ]

    data = {
        "_about": "Saved outputs from results.ipynb. See scripts/export_results.py.",
        "trips": {
            "total": total, "bothEndsInArea": kept, "excluded": excluded,
            "areasWithTrips": areas_with_trips, "areasTotal": len(all_ids),
            "stationsTotal": total_stations, "stationsInAreas": total_stations - outside,
        },
        "areas": areas,
        "flow": flow,
        "rain": rain,
        "income": income,
    }
    figures = {
        "weekly-flows.png": output(cells, "1134eb1c", "image/png"),
        "rider-profiles.png": output(cells, "2245fc2d", "image/png"),
    }
    data["rhythms"] = rhythm_results(figures)
    rain_figures = [item["data"]["image/png"] for item in cells["fdcbb7864127a02d"]["outputs"]]
    figures["rain-by-area.png"] = rain_figures[1]
    figure_dir = SITE / "assets/figures"
    figure_dir.mkdir(exist_ok=True)
    for filename, content in figures.items():
        (figure_dir / filename).write_bytes(png_bytes(content))
    (data_dir / "story_data.json").write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("notebook", type=Path)
    export(parser.parse_args().notebook)
