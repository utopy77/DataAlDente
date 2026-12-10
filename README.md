# DataAlDente: One ride across Chicago

Data story for the ADA 2026 project *Profiling Chicago's neighborhoods through bike-sharing movements*.
The story is told as one bike ride: the reader unlocks a Divvy bike in the morning, stops seven times
across the city, finds one result at each stop, and locks the bike at night.

- **Live site:** https://utopy77.github.io/DataAlDente/
- **Analysis (notebook and code):** https://github.com/epfl-ada/ada2026-ada-2026-project-group-58

This repo only contains the website. Data and analysis stay in the project repo; here we only keep
small JSON files with the numbers the page shows.

## Storyboard

The storyboard lives at `/DataAlDente/storyboard/` on GitHub Pages. To open it locally, run
`python -m http.server 8765` from this repository and visit <http://localhost:8765/storyboard/>.

Select a numbered stop on the map or in the list. Use the order controls to move it earlier or
later, or use **Edit stop** to change its title, time, and location. Choose a community area or
pick a precise location by clicking the map. New stops go at the end of the list.
Use **Move unlock** or **Move lockup**, or select a hollow endpoint marker on the map, to move
the start or finish of the ride. Endpoint locations are included when you download a draft.

Drag the map to pan, scroll or pinch to zoom, and use the fit button to see the entire city again.
Hover over a community area or tap it to see its population and estimated median household income.
The tooltip reads `assets/data/community_demographics.json`, which applies the analysis notebook’s
`summarize_area_income` function to all 77 community areas using the 2014–2018 ACS tract data.

The map starts with the original seven story stops and the unlock and lockup points from
`assets/data/route.json`. Existing legs keep their original waypoints while newly connected
stops are joined with dashed lines. Edits save in the current browser. Download the draft as
JSON to share it, and use **Import draft** to open it in another browser.

## Where things are

| File | What it is | Who edits it |
|---|---|---|
| `index.md` | **The text of the story**, one section per stop, in Markdown. | Writers |
| `assets/data/route.json` | **The ride**: each stop's time, place, position, the way there, what the map frames, the light. | Writers |
| `assets/data/story_data.json` | **The numbers** behind the map and the charts. All real; a block marked `"placeholder": true` would be flagged on the page. | Analysts |
| `assets/data/stations.json` | The 602 stations inside the city: `[longitude, latitude, area_id, name]`. | nobody |
| `assets/data/community_areas.geojson` | Simplified boundaries of the 77 community areas. | nobody |
| `assets/js/ride.js` | The map, the bike that follows the scroll, the light of the day, the rain. | only for a new map look |
| `assets/js/charts.js` | The chart of each stop. | only for a new chart |
| `assets/css/style.css` | All styling, including the colors of each time of day. | rarely |
| `_layouts/default.html` | Page frame: map container, bike computer, footer, scripts. | rarely |
| `_includes/figure.html` | Optional snippet to insert a notebook figure (PNG or Plotly HTML) with a caption. | rarely |

You never need JavaScript to change text, swap data, or move a stop.

## Edit the text of a stop

Open `index.md`. Each stop looks like this, always with the same five parts:

```markdown
<section class="stop" data-stop="rain" markdown="1">

Stop 6 · Rain and rider types
{: .kicker}

You reach the lake and turn north. [...] What changes within the same neighborhood when it rains?
{: .ride-there}

## Rain cuts Customers' rides by 56% and Subscribers' by 39%

Explanation, one or two paragraphs.

<div class="chart" data-chart="rain"></div>

**What this doesn't show.** The caveat.
{: .caveat}

</section>
```

1. **The ride there** (`{: .ride-there}`): how you get to the stop. It carries the linking question.
2. **The headline finding** (`##`): one sentence with the result.
3. **The visual** (`<div class="chart" ...>`): drawn by `charts.js`. Put it before or after the explanation.
4. **The explanation**: one or two short paragraphs.
5. **The caveat** (`{: .caveat}`): what the result does not show.

Rules that keep GitHub's Markdown happy:

- Write each paragraph on **one line**, and put the `{: ...}` line directly under it.
- Keep a blank line before and after every HTML tag (`<section>`, `<div>`, `</section>`).
- The time and place above each stop ("16:30 · Near South Side") come from `route.json`, not from `index.md`.
- A paragraph followed by `{: data-map="flow-evening"}` switches the map when the reader reaches it.
  The looks that exist: `flow-morning`, `flow-evening`, `groups-A` … `groups-G`.
- Only use numbers that are in `story_data.json` or in the notebook.

## Update the numbers from the notebook

Every chart runs on our real results. These three blocks of `story_data.json` were computed from the
raw trips with the same steps as the notebook:

| Block | Used by | What it holds |
|---|---|---|
| `rhythm` | Stop 1 chart and map | Net flow for each of the 168 hours of the week, for Lincoln Park (7) and the Loop (32) |
| `flow` | Stop 2 chart and map | Long-run share of bikes for the 45 areas, mornings and evenings, overall and per year |
| `tripsPer1000` | Stop 5 scatter | Trips started per 1,000 residents, for the 45 areas |

If the analysis changes, run this at the end of `results.ipynb`, with both repos side by side in the
same folder. To try out a chart with made-up numbers, add `"placeholder": true` to its block: the
page then shows a **PLACEHOLDER DATA** flag until you remove it.

```python
import json

DATA = "../DataAlDente/assets/data/story_data.json"
story = json.load(open(DATA, encoding="utf-8"))

# --- Stop 1: hour-by-hour net flow (168 values per area, hour 0 = Monday 00:00)
name_to_id = {name: int(i) for name, i in zip(all_areas["area_name"], all_areas["area_id"])}
story["rhythm"] = {
    "unit": "(arrivals - departures) / (arrivals + departures), hour 0 = Monday 00:00",
    "areas": {
        str(name_to_id[name]): (
            net_flow[net_flow["area_name"] == name]
            .sort_values("week_hour")["Normalized net flow"].round(3).tolist()
        )
        for name in ["LINCOLN PARK", "LOOP"]          # the two areas the text talks about
    },
}

# --- Stop 2: long-run share of bikes, every area, both windows, 2013-2019 and per year
windows = {"morning": "weekday_morning_rush", "evening": "weekday_evening_rush"}
as_dict = lambda pi: {str(int(a)): round(float(v), 4) for a, v in pi.items()}
for key, window in windows.items():
    story["flow"]["windows"][key]["share"] = as_dict(stationary_distributions[window])
story["flow"]["byYear"] = {
    key: {str(year): as_dict(yearly[year][1][window]) for year in yearly}
    for key, window in windows.items()
}

# --- Stop 5: trips started per 1,000 residents (same definition as correlate_income_with_trips)
starts = valid_trips.groupby("start_area_id").size()
starts.index = starts.index.astype(int)
population = areas_with_income.set_index("area_id")["total_population"]
per_1000 = (1000 * starts.reindex(population.index).fillna(0) / population).dropna()
story["tripsPer1000"] = {
    "r": round(float(correlate_income_with_trips(valid_trips, areas_with_income)), 2),
    "scale": "log",                                   # the Loop has over 4,000 times the lowest area
    "values": {str(int(a)): round(float(v), 1) for a, v in per_1000.items()},
}

json.dump(story, open(DATA, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
```

After exporting, reread the text of stops 1, 2 and 5 against the new charts.

Other things you can change in `story_data.json` without code:

- `areas`: income, population, mobility group (`"group": "A"` … `"G"`) and station count per area.
- `groupNames`: add `"groupNames": {"A": "Group A", "C": "Downtown and lakefront"}` to rename groups
  everywhere at once. Keep the names neutral: the groups describe how bikes move, nothing more.
- `rain`, `nearby`, `groupStability`, `trips`: copied from the notebook's tables.

## Move or add a stop on the route

Everything about the ride is in `assets/data/route.json`. One entry per stop, in riding order:

```json
{
  "key": "rain",
  "time": "16:30",
  "place": "Near South Side",
  "light": "rain",
  "view": { "areas": [33, 32, 35] },
  "at": [-87.61776, 41.86521],
  "ride": [[-87.583, 41.7958], [-87.5815, 41.804], [-87.588, 41.813]]
}
```

- `at`: where the bike stops, as `[longitude, latitude]` (right-click a place in Google Maps, copy
  the coordinates, and swap them: Google gives latitude first).
- `ride`: points the bike rides through on its way **from the previous stop to this one**. The line
  is drawn as a smooth curve through them. Leave `[]` for a straight line.
- `time`: shown above the stop and on the bike computer, which counts up between stops.
- `place`: shown above the stop. The bike computer shows the community area under the bike instead.
- `light`: `dawn`, `morning`, `day`, `rain`, `dusk` or `night`. `rain` makes it rain on the page.
- `view`: what the map frames at this stop: `"city"`, `{"areas": [ids]}` to fit some community
  areas, or `{"center": [lon, lat], "km": 2}` for a close-up 2 km wide.

**Move a stop:** change `at`, then adjust the `ride` points of this stop and of the next one so the
line still makes sense. The kilometres, the bike computer and the income profile of stop 4 follow.

**Add a stop:**

1. Add an entry to `route.json` at the right place in the list, with a new `key`.
2. Add a `<section class="stop" data-stop="THE-KEY" markdown="1">` to `index.md` at the same place,
   with the five parts above.
3. For the map, add `"highlight": [area ids]` to the entry: those areas are drawn in blue with
   their names. That is all a stop needs.
4. For a chart, either include a figure exported from the notebook (see `_includes/figure.html`),
   or add a function to `charts.js` and reference it with `<div class="chart" data-chart="name">`.

**Remove a stop:** delete its section from `index.md`. The route still passes through it. To remove
it from the route too, delete its entry and move its `ride` points to the start of the next stop's.

The page warns in the browser console when `route.json` and `index.md` disagree.

Stop 7's illustration (the full dock and the stations within 500 m) is set by `"dock"` at the
bottom of `route.json`: the exact name of a station from `stations.json`, and the radius in meters.

## How the page works

- While a stop's section travels up from the bottom of the screen, the bike rides from the previous
  stop and the map glides to the stop's `view`. When the section reaches the reading line (about
  60% down the screen) the stop becomes active: the light changes and the map takes that stop's look.
  Everything is computed from the scroll position, so it works the same backwards.
- On narrow screens the map sticks to the top and the text scrolls underneath.
- With "reduce motion" switched on in the system settings (or `?motion=reduce` added to the
  address, for testing), the bike and the map jump from stop to stop, nothing pulses, the hourly
  chart does not play by itself and it does not rain.
- Colors: every color is a CSS variable that changes with `light` (top of `style.css`). Data uses
  two hues only, blue and orange, checked for colorblind readers on every background.
  **Subscribers are always blue and Customers always orange.**
- Each chart has a "Show the numbers" table underneath, so no value depends on hovering.

## Publish on GitHub Pages (once)

1. Push this repo to GitHub (it must be **public**).
2. On GitHub: *Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)` → Save*.
3. After 1–2 minutes the site is at https://utopy77.github.io/DataAlDente/. Every push to `main` rebuilds it
   (progress under the repo's *Actions* tab).
4. Put that URL at the top of the project repo's README (required for the submission).

`baseurl` in `_config.yml` must stay `/DataAlDente` (the repo name). If you rename the repo, change it too.
There is no build step: GitHub's own Jekyll turns `index.md` into the page, and d3 loads from a CDN.

## Preview locally (optional)

macOS's built-in Ruby is too old, so install a recent one first:

```bash
brew install ruby
```

Then, from this folder (`brew info ruby` tells you how to put the new Ruby first in your PATH):

```bash
bundle install
bundle exec jekyll serve
```

Open http://localhost:4000/DataAlDente/. Pages rebuild automatically when you save a file.

## Adding a notebook figure

In the notebook, `save_figure(fig, "name")` from `src/utils/plot_utils.py` writes `figures/name.png`
(matplotlib) or `figures/name.html` (Plotly). Copy the file into `assets/figures/`, then in `index.md`:

```liquid
{% include figure.html src="/assets/figures/name.png" caption="What the reader should notice." %}
{% include figure.html iframe="/assets/figures/name.html" height="650" caption="..." %}
```

Notebook figures keep their own white background and colors, so they will not follow the light of
the day. Interactive Plotly maps are ~2 MB each, so keep them few.
