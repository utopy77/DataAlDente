# Pedaling Around Chicago’s Neighborhoods

Jekyll and D3 tell the story of a day on a Divvy bike. D3 drives the route, map and charts in the browser. The analysis lives in the separate [project repository](https://github.com/epfl-ada/ada2026-ada-2026-project-group-58).

## Preview the site

```sh
bundle install
bundle exec jekyll serve --baseurl ""
```

Open <http://localhost:4000/>. Append `?motion=reduce` to preview the reduced-motion mode. The site also respects the operating system’s motion preference. Turn on **Magnetic scroll** at the bottom right to read one stable passage at a time. Keep scrolling to move to the next passage or to read the rest of a passage that is taller than the reading area.

## Edit the story and route

- [index.md](index.md) contains the intro, prose, figures and section titles. Each `.stop` section has a `data-stop` key matching an entry in [route.json](assets/data/route.json). Keep both in the same order when moving stops. Use `{: data-reading-break="true"}` after a paragraph to start a new passage in Magnetic scroll mode.
- In the route file, `at` is the stop’s position in `[longitude, latitude]` order. The optional `ride` array holds intermediate points from the previous stop. On reorder, review the changed legs. These points describe the narrative route.
- `view` accepts `"city"`, `{"areas": [7, 32]}` for a view fitted to community areas, or `{"center": [longitude, latitude], "km": 2}` for a custom framing. `highlight` outlines and labels community areas. `light` accepts `dawn`, `morning`, `day`, `rain`, `dusk` and `night`. Omit `time` when the narration gives no time.
- [ride.js](assets/js/ride.js) contains the map looks and the common scroll distance for each leg. A marker such as `{: data-map="flow-evening"}` after a Markdown paragraph switches the map at that point. Add `data-map-once="true"` to switch once on the way down and keep that selection when scrolling back. [charts.js](assets/js/charts.js) associates a `data-chart` value with the visual built inside that element.
- The last three stops have titles and route entries. Remove the `stop--draft` class and add the content when the prose is available.

## Refresh the notebook exports

The site uses the saved outputs of `results.ipynb` at analysis commit `bdea26a51762b7bf21954acff2854165e2aeb6b3`. Run the exporter with Python 3.10 or newer and Pillow installed.

```sh
python3 scripts/export_results.py "/path/to/Github Repo/ada2026-ada-2026-project-group-58/results.ipynb"
```

The exporter reads the notebook’s saved outputs and writes [story_data.json](assets/data/story_data.json) and three images in [assets/figures](assets/figures). The accumulation visual uses the six neighborhoods in the notebook’s observed-versus-modeled table. The daily rhythms charts redraw the curves from the notebook’s saved figures. The values are approximate because those outputs are PNGs. Each chart links to its source figure. If the plot geometry changes, check the pixel calibration in the exporter before refreshing. The rain visual uses the matched-hours table, and the income visual uses the Pearson correlation table and the saved results per station per operating day. The exporter checks the map’s area IDs and station positions against the notebook’s saved station map.

If the analysis changes, rerun the affected cells in the analysis repository, save the notebook with its outputs, run the exporter, and check the numbers in the prose. Only the compact exports and the existing map assets are needed to serve the website.
