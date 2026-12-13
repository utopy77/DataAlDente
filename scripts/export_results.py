"""Export the saved results used by the site without rerunning the notebook."""

import argparse
import base64
import json
import re
import struct
from html import unescape
from pathlib import Path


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
    rain_figures = [item["data"]["image/png"] for item in cells["fdcbb7864127a02d"]["outputs"]]
    figures["rain-by-area.png"] = rain_figures[1]
    figure_dir = SITE / "assets/figures"
    figure_dir.mkdir(exist_ok=True)
    for filename, content in figures.items():
        (figure_dir / filename).write_bytes(base64.b64decode("".join(content)))
    (data_dir / "story_data.json").write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("notebook", type=Path)
    export(parser.parse_args().notebook)
