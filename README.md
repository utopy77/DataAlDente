# Pedaling Around Chicago’s Neighborhoods

Jekyll and D3 tell the story of a day on a Divvy bike. D3 drives the route, map and charts in the browser. The analysis lives in the separate [project repository](https://github.com/epfl-ada/ada2026-ada-2026-project-group-58).

## Preview the site

```sh
bundle install
bundle exec jekyll serve --baseurl ""
```

Open <http://localhost:4000/>. Append `?motion=reduce` to preview the reduced-motion mode. The site also respects the operating system’s motion preference.

## Edit the story and route

- [index.md](index.md) contains the intro, prose, figures and section titles. Each `.stop` section has a `data-stop` key matching an entry in [route.json](assets/data/route.json). Keep both in the same order when moving stops.
- In the route file, `at` is the stop’s position in `[longitude, latitude]` order. The optional `ride` array holds intermediate points from the previous stop. On reorder, review the changed legs. These points describe the narrative route.
- `view` accepts `"city"`, `{"areas": [7, 32]}` for a view fitted to community areas, or `{"center": [longitude, latitude], "km": 2}` for a custom framing. `highlight` outlines and labels community areas. `labelAnchors` can position a label at a specific `[longitude, latitude]` by area ID. `light` accepts `dawn`, `morning`, `day`, `rain`, `dusk` and `night`. Omit `time` when the narration gives no time.
- [ride.js](assets/js/ride.js) contains the map looks and the common scroll distance for each leg. A marker such as `{: data-map="flow-evening"}` after a Markdown paragraph switches the map at that point. Add `data-map-once="true"` to switch once on the way down and keep that selection when scrolling back. [charts.js](assets/js/charts.js) associates a `data-chart` value with the visual built inside that element.
- A stop can open a city view with a `data-map-overview-open` button. Mark where **Continue ride** resumes reading with `data-map-overview-resume`, and where scrolling closes the view with `data-map-overview-end`. The map look and data check are in `ride.js`.
- The Mobility Profiles cards keep their titles and descriptions in `index.md`. Each `data-profile-id` matches a cluster ID in the notebook export. Colors, area counts, the map highlight, and the results table use that same ID.

## Refresh the notebook exports

The site uses the saved outputs of `results.ipynb` at analysis commit `bdea26a51762b7bf21954acff2854165e2aeb6b3`. Run the exporter with Python 3.10 or newer and Pillow installed.

```sh
python3 scripts/export_results.py "/path/to/Github Repo/ada2026-ada-2026-project-group-58/results.ipynb"
```

The exporter reads the notebook’s saved outputs and writes [story_data.json](assets/data/story_data.json) and the source images in [assets/figures](assets/figures). The accumulation visual uses the six neighborhoods in the notebook’s observed-versus-modeled table. The daily rhythms charts redraw the curves from the notebook’s saved figures and link to those figures. The rain charts use the matched-hours table. The interactive rain map estimates each neighborhood’s percentage decrease from the shared color scale in the [saved notebook figure](assets/figures/rain-by-area.png). Both rain map views use the same scale. If the figure geometry changes, check the pixel calibration in the exporter before refreshing. The income chart uses the saved Pearson correlations, and the map uses the community-area income estimates. The mobility charts use the saved PCA coordinates and silhouette scores. The mobility map uses the five group assignments from the notebook’s Plotly map, and the results table uses the saved cluster medians for all four time windows. The exporter checks the map’s area IDs and station positions against the notebook’s saved station map.

The two final chapters use the saved income ranges and Kruskal–Wallis results, the matched station-hour table, and the station-availability clustering summary. The exporter checks that the two availability runs produce the same groups before exporting changes relative to the original profiles for the map.

If the analysis changes, rerun the affected cells in the analysis repository, save the notebook with its outputs, run the exporter, and check the numbers in the prose. Only the compact exports and the existing map assets are needed to serve the website.
