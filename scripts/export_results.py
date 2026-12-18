"""Export the saved results used by the site without rerunning the notebook."""

import argparse
import base64
import json
import math
import re
import struct
from collections import Counter, defaultdict
from html import unescape
from io import BytesIO
from pathlib import Path
from statistics import median

from PIL import Image, ImageDraw, ImageFilter


SITE = Path(__file__).resolve().parents[1]
PCA_CELL = "a19e2eed"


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


def pca_figure_html(figure):
    figure_json = json.dumps(figure, separators=(",", ":")).replace("<", "\\u003c")
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>PCA of Chicago Community Areas · Notebook figure</title>
  <style>body {{ margin: 0; }} #figure {{ width: min(100%, 700px); height: clamp(380px, 96svh, 700px); margin: auto; }}</style>
  <script src="https://cdn.plot.ly/plotly-4.1.1.min.js"></script>
</head>
<body>
  <div id="figure" aria-label="PCA of Chicago Community Areas"></div>
  <script type="application/json" id="notebook-data">{figure_json}</script>
  <script>
    const figure = JSON.parse(document.getElementById("notebook-data").textContent);
    const {{ width, height, ...layout }} = figure.layout;
    Plotly.newPlot("figure", figure.data, {{ ...layout, autosize: true }}, {{ responsive: true }});
  </script>
</body>
</html>
"""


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


def numerical_charts(source, area_ids):
    """Validate the compact numerical output generated in the analysis notebook."""
    data = json.loads(source.read_text())
    net_flow = data["netFlow"]
    rider_profiles = data["riderProfiles"]
    rain_areas = data["rainAreas"]
    riders = {"Customer", "Subscriber"}

    def valid_samples(values, count, minimum, maximum):
        return len(values) == count and all(
            math.isfinite(value) and minimum <= value <= maximum for value in values
        )

    if set(net_flow) != {"7", "32"} or not all(
        valid_samples(values, 168, -1, 1) for values in net_flow.values()
    ):
        raise ValueError("Expected 168 hourly net-flow values for Lincoln Park and the Loop")
    if set(rider_profiles) != {"weekday", "weekend"} or not all(
        set(profiles) == riders and all(valid_samples(values, 24, 0, math.inf) for values in profiles.values())
        for profiles in rider_profiles.values()
    ):
        raise ValueError("Expected 24 hourly trip averages for each rider type and day type")
    if set(rain_areas) != riders or not all(
        set(values) == {str(area) for area in area_ids}
        and all(math.isfinite(value) and value <= 100 for value in values.values())
        for values in rain_areas.values()
    ):
        raise ValueError("Expected one rain result per analyzed area and rider type")
    return {"netFlow": net_flow, "riderProfiles": rider_profiles}, rain_areas


def rain_area_results(figure, geometry, expected_count):
    """Read the flat neighborhood colors against the saved rain figure's shared scale."""
    image = Image.open(BytesIO(png_bytes(figure))).convert("RGB")
    if image.size != (931, 608):
        raise ValueError("The rain figure changed size; check the map and color scale calibration")

    features = geometry["features"]
    shapes = {
        int(feature["properties"]["area_id"]): (
            feature["geometry"]["coordinates"]
            if feature["geometry"]["type"] == "MultiPolygon"
            else [feature["geometry"]["coordinates"]]
        )
        for feature in features
    }
    points = [point for polygons in shapes.values() for shell, *_ in polygons for point in shell]
    west = min(point[0] for point in points)
    east = max(point[0] for point in points)
    south = min(point[1] for point in points)
    north = max(point[1] for point in points)

    swatches = defaultdict(list)
    for x in range(270, 662):
        swatches[image.getpixel((x, 544))].append(x)
    # The two labeled ticks used to calibrate the scale are 0% and 70%.
    percentages = {color: round((median(xs) - 270) * 70 / (624 - 270)) for color, xs in swatches.items()}
    blank = (217, 217, 217)

    result = {}
    for rider, left in (("Customer", 47), ("Subscriber", 542)):
        data = {}
        panel = image.crop((left, 82, left + 342, 499))

        def to_pixel(point):
            lon, lat = point
            return ((lon - west) * 341 / (east - west), (north - lat) * 416 / (north - south))

        for area, polygons in shapes.items():
            mask = Image.new("L", panel.size)
            draw = ImageDraw.Draw(mask)
            for shell, *holes in polygons:
                draw.polygon(list(map(to_pixel, shell)), fill=255)
                for hole in holes:
                    draw.polygon(list(map(to_pixel, hole)), fill=0)
            # Read the dominant solid fill away from borders and antialiasing.
            interior = mask.filter(ImageFilter.MinFilter(5))
            if interior.getbbox():
                mask = interior
            bounds = mask.getbbox()
            panel_pixels = struct.iter_unpack("BBB", panel.crop(bounds).tobytes())
            pixels = Counter(
                color for color, inside in zip(panel_pixels, mask.crop(bounds).tobytes(), strict=True)
                if inside and (color in percentages or color == blank)
            )
            if not pixels:
                raise ValueError(f"No rain figure color at area {area}; check the map calibration")
            color = pixels.most_common(1)[0][0]
            if color != blank:
                data[str(area)] = percentages[color]

        if len(data) != expected_count:
            raise ValueError(f"{rider}: expected {expected_count} rain areas, found {len(data)}")
        result[rider] = data

    if result["Customer"].keys() != result["Subscriber"].keys():
        raise ValueError("The rain maps have different matched areas")
    return result


def cluster_groups(figure):
    return {
        int(trace["name"]): (trace["colorscale"][0][1], array(trace["locations"]))
        for trace in figure["data"] if trace["name"] != "No data"
    }


def cluster_membership(groups):
    membership = {}
    for group, (_, members) in groups.items():
        for area in members:
            if area in membership:
                raise ValueError(f"Area {area} belongs to more than one mobility profile")
            membership[area] = group
    return membership


def mobility_results(cells, area_ids):
    pca, = output(cells, PCA_CELL, "application/vnd.plotly.v1+json")["data"]
    variance = re.search(r"Variance explained by the first two PCs: ([\d.]+)%", output(cells, PCA_CELL, "stream"))
    cluster_cell = "8d613fc4"
    groups = cluster_groups(output(cells, cluster_cell, "application/vnd.plotly.v1+json"))
    medians = table(cells, cluster_cell)
    windows = ["weekday_morning_rush", "weekday_evening_rush", "friday_saturday_night", "weekend_afternoon"]
    membership = cluster_membership(groups)
    profiles = []
    for group, (color, members) in groups.items():
        row = medians[str(group)]
        if len(members) != int(row["Areas"]):
            raise ValueError(f"The map and the profile table disagree on the size of cluster {group}")
        profiles.append({
            "id": group, "color": color, "count": len(members),
            "medians": {
                window: {
                    "netFlow": float(row[f"net_flow_{window}"]),
                    "stationaryProbability": float(row[f"pi_{window}"]),
                    "entropy": float(row[f"H_{window}"]),
                }
                for window in windows
            },
        })
    pca_areas = array(pca["customdata"])
    if sorted(pca_areas) != sorted(membership) or set(membership) != set(area_ids):
        raise ValueError("The saved PCA and mobility maps cover different community areas")
    points = [
        {"id": area, "pc1": round(x, 6), "pc2": round(y, 6), "profile": membership[area]}
        for area, x, y in zip(pca_areas, array(pca["x"]), array(pca["y"]), strict=True)
    ]

    # The saved table has a second header row naming its index (k).
    scores = table(cells, "c2c1cea2")
    silhouette = [
        {"k": int(k), "features": float(row["12 standardized features"]),
         "pca": float(row["First 2 PCs"]), "pcaOnFeatures": float(row["First 2 PCs (scored on 12 features)"])}
        for k, row in scores.items() if k.isdecimal()
    ]
    if len(profiles) not in {row["k"] for row in silhouette}:
        raise ValueError("The silhouette table is missing the selected mobility group count")
    return {"varianceExplained": float(variance[1]), "profiles": profiles, "areas": points, "silhouette": silhouette}


def income_profile_results(cells, mobility):
    cell = "a524296c"
    rows = [
        {"id": int(group), "count": int(row["areas"]),
         "low": float(row["lowest"]), "median": float(row["median"]), "high": float(row["highest"])}
        for group, row in table(cells, cell).items() if group.isdecimal()
    ]
    sizes = {profile["id"]: profile["count"] for profile in mobility["profiles"]}
    if {row["id"]: row["count"] for row in rows} != sizes:
        raise ValueError("The income and mobility tables have different cluster sizes")
    all_groups, restricted = [
        {"h": float(h), "p": float(p)}
        for h, p in re.findall(r"Kruskal-Wallis: H = ([\d.]+), p = ([\d.]+)", output(cells, cell, "stream"))
    ]
    return {"groups": rows, "tests": {"all": all_groups, "restricted": restricted}}


def station_results(cells, mobility):
    nearby = [
        {"trips": row["Trips at nearby stations"], "condition": row["Condition"],
         "conditionRate": float(row["Trips/hour in condition"]), "availableRate": float(row["Trips/hour when available"]),
         "difference": float(row["Difference in trips/hour"])}
        for row in table(cells, "18cac9141365ec34").values()
    ]
    counts = table(cells, "cebf60d7c6eac674")
    summary = {
        "knownTrips": int(counts["Trips with snapshots at both ends"]["Count"]),
        "availableTrips": int(counts["Trips with bikes and docks at both ends"]["Count"]),
        "areas": int(counts["Areas in both runs"]["Count"]),
        "pairsBefore": int(counts["Pairs grouped together before"]["Count"]),
        "pairsAfter": int(counts["Pairs still grouped together"]["Count"]),
    }
    maps = [item["data"]["application/vnd.plotly.v1+json"] for item in cells["b6f76b63fcb41f73"]["outputs"]]
    known, available = [cluster_membership(cluster_groups(figure)) for figure in maps]
    original = {area["id"]: area["profile"] for area in mobility["areas"]}
    if original.keys() != known.keys() or known.keys() != available.keys() or len(available) != summary["areas"]:
        raise ValueError("The three station availability maps cover different community areas")
    if known != available or summary["pairsBefore"] != summary["pairsAfter"]:
        raise ValueError("The availability runs no longer match; update the comparison in the story")
    changes = {area: {"original": original[area], "available": profile} for area, profile in available.items()
               if original[area] != profile}
    return {"nearby": nearby, "summary": summary, "changes": changes}


RAIN_QUANTITIES = {
    "Customer drop (%)": "Customer",
    "Subscriber drop (%)": "Subscriber",
    "Customer - Subscriber gap (pp)": "gap",
    "Difference in gap (pp)": "gapDifference",
}
INCOME_MEASURES = {
    "Morning departures per 1,000 residents": "morning",
    "Evening arrivals per 1,000 residents": "evening",
    "Departures per station per day": "station",
}
INCOME_STATISTICS = {
    "Pearson r": "pearson",
    "Spearman rho": "spearman",
    "Pearson r, distance controlled": "pearsonDistance",
    "Spearman rho, distance controlled": "spearmanDistance",
}
INCOME_PERIOD_CELLS = {"2013-2019": "d9f20a84", "2017-2019": "e4b76c12"}


def rain_interval_results(cells):
    """Bootstrap intervals of the rain drops, keyed by period then quantity."""
    intervals = defaultdict(dict)
    for row in table(cells, "b2d48c06").values():
        intervals[row["Period"]][RAIN_QUANTITIES[row["Quantity"]]] = {
            "estimate": float(row["Estimate"]), "low": float(row["CI low"]), "high": float(row["CI high"]),
        }
    return dict(intervals)


def income_robustness_results(cells):
    """Correlations between income and each ride rate, with intervals, keyed by period, measure and statistic."""
    bounds = {"estimate": "estimate", "CI low": "low", "CI high": "high"}
    results = {}
    for period, cell_id in INCOME_PERIOD_CELLS.items():
        html = "".join(output(cells, cell_id, "text/html"))
        head, *body = re.findall(r"<tr[^>]*>(.*?)</tr>", html, flags=re.S)
        measures = [unescape(v.strip()) for v in re.findall(r"<th>(.*?)</th>", head) if v.strip()]
        period_results = {key: defaultdict(dict) for key in INCOME_MEASURES.values()}
        statistic = None
        for row in body:
            labels = [unescape(v.strip()) for v in re.findall(r"<th[^>]*>(.*?)</th>", row)]
            if len(labels) == 2:  # The statistic's name spans its three rows
                statistic = INCOME_STATISTICS[labels[0]]
            values = [float(v) for v in re.findall(r"<td>(.*?)</td>", row)]
            for measure, value in zip(measures, values, strict=True):
                period_results[INCOME_MEASURES[measure]][statistic][bounds[labels[-1]]] = value
        results[period] = {key: dict(value) for key, value in period_results.items()}
    return results


def ride_rate_results(source, area_ids):
    """Per-area ride rates and distance to downtown for the income scatter, from the numerical export."""
    rates = json.loads(source.read_text()).get("rideRates")
    if not rates:
        return None
    expected = {str(area_id) for area_id in area_ids}
    if set(rates) != set(INCOME_PERIOD_CELLS) or any(set(areas) != expected for areas in rates.values()):
        raise ValueError("Ride rates must cover both periods and every area")
    return rates


def export(notebook, chart_data=None):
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

    mobility = mobility_results(cells, area_ids)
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
        "rainIntervals": rain_interval_results(cells),
        "incomeRobustness": income_robustness_results(cells),
        "mobility": mobility,
        "incomeProfiles": income_profile_results(cells, mobility),
        "stationAvailability": station_results(cells, mobility),
    }
    figures = {
        "weekly-flows.png": output(cells, "1134eb1c", "image/png"),
        "rider-profiles.png": output(cells, "2245fc2d", "image/png"),
        "arrival-shares.png": output(cells, "70f62e61", "image/png"),
        "silhouette-scores.png": output(cells, "c2c1cea2", "image/png"),
        "income-by-cluster.png": output(cells, "a524296c", "image/png"),
        "income-ride-rates.png": output(cells, "d9f20a84", "image/png"),
    }
    rain_figures = [item["data"]["image/png"] for item in cells["fdcbb7864127a02d"]["outputs"]]
    figures["rain-rider-types.png"], figures["rain-by-area.png"] = rain_figures
    if chart_data:
        data["rhythms"], data["rainAreas"] = numerical_charts(chart_data, area_ids)
        data["hasNumericalChartData"] = True
        ride_rates = ride_rate_results(chart_data, area_ids)
        if ride_rates:
            data["rideRates"] = ride_rates
    else:
        data["rhythms"] = rhythm_results(figures)
        data["rainAreas"] = rain_area_results(figures["rain-by-area.png"], boundaries["geojson"], areas_with_trips)
    figure_dir = SITE / "assets/figures"
    figure_dir.mkdir(exist_ok=True)
    for filename, content in figures.items():
        (figure_dir / filename).write_bytes(png_bytes(content))
    pca_figure = output(cells, PCA_CELL, "application/vnd.plotly.v1+json")
    (figure_dir / "mobility-pca.html").write_text(pca_figure_html(pca_figure), encoding="utf-8")
    (data_dir / "story_data.json").write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("notebook", type=Path)
    parser.add_argument("--chart-data", type=Path, help="Numerical chart data exported from the notebook")
    args = parser.parse_args()
    export(args.notebook, args.chart_data)
