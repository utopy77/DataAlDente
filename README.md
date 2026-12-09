# DataAlDente: How Chicago moves by bike

Data story for the ADA 2026 project *Profiling Chicago's neighborhoods through bike-sharing movements*.

- **Live site:** https://utopy77.github.io/DataAlDente/
- **Analysis (notebook and code):** https://github.com/epfl-ada/ada2026-ada-2026-project-group-58

This repo only contains the website. Data and analysis stay in the project repo; here we only add
exported figures and small JSON files.

## Publish on GitHub Pages (once)

1. Push this repo to GitHub (it must be **public**).
2. On GitHub: *Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)` → Save*.
3. After 1–2 minutes the site is at https://utopy77.github.io/DataAlDente/. Every push to `main` rebuilds it
   (progress under the repo's *Actions* tab).
4. Put that URL at the top of the project repo's README (required for the submission).

`baseurl` in `_config.yml` must stay `/DataAlDente` (the repo name). If you rename the repo, change it too.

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

## Where things are

| File | What it is |
|---|---|
| `index.md` | The story. Write Markdown; text in `[brackets]` are placeholders to replace. |
| `_layouts/default.html` | Page frame: header, footer, scripts. |
| `_includes/figure.html` | Snippet to insert a figure (image or interactive Plotly HTML) with a caption. |
| `assets/figures/` | Figures exported from the notebook. |
| `assets/data/community_areas.geojson` | Simplified boundaries of the 77 community areas (45 KB). |
| `assets/data/story_steps.json` | What the scrolling map shows at each step of the story. |
| `assets/js/scrolly-map.js` | Draws the sticky map and updates it while scrolling (d3 + scrollama). |
| `assets/css/style.css` | All styling. |

## Adding a figure

In the notebook, `save_figure(fig, "name")` from `src/utils/plot_utils.py` writes `figures/name.png`
(matplotlib) or `figures/name.html` (Plotly). Copy the file into `assets/figures/`, then in `index.md`:

```liquid
{% include figure.html src="/assets/figures/name.png" caption="What the reader should notice." %}
{% include figure.html iframe="/assets/figures/name.html" height="650" caption="..." %}
```

Add `wide=true` to let a figure use the full page width. Interactive Plotly maps are ~2 MB each,
so keep them few.

## The scrolling map

Each `<section class="scrolly">` in `index.md` has a map pinned next to the text. Each
`<div class="step" data-step="KEY">` inside it switches the map to the state `KEY` in
`assets/data/story_steps.json` when the reader scrolls to it. A state can be:

```json
"flow-morning": {
  "label": "Weekday morning rush",
  "legend": "Long-run share of bikes",
  "format": ".0%",
  "values": { "32": 0.40, "8": 0.25, "28": 0.17 }
}
```

- `values`: a number per `area_id` → blue color scale (add `"diverging": true` for values around 0, like net flow).
- `categories`: a label per `area_id`, e.g. `{"32": "Downtown hubs"}` → one color per category (at most 8).
- `highlight`: a list of `area_id`s → those areas in blue.
- `todo`: a note shown while the data isn't exported yet.
- `label` (map title), `legend` (scale title), `format` ([d3-format](https://d3js.org/d3-format), e.g. `".0%"`, `",.0f"`).

Areas missing from `values`/`categories` are drawn in gray. To see any state without scrolling,
run `document.querySelector(".scrolly").scrollyRender("flow-morning")` in the browser console.

### Exporting map data from the notebook

With both repos side by side in the same folder, run this from the project notebook:

```python
import json

STEPS = "../DataAlDente/assets/data/story_steps.json"
story = json.load(open(STEPS))

pi = stationary_distributions["weekday_morning_rush"]          # Series indexed by area_id
story["steps"]["flow-morning"] = {
    "label": "Weekday morning rush",
    "legend": "Long-run share of bikes",
    "format": ".0%",
    "values": {str(int(a)): float(v) for a, v in pi.items()},
}

story["steps"]["profiles"] = {
    "label": "Mobility profiles",
    "categories": {str(int(a)): f"Cluster {c}" for a, c in zip(pca_result["area_id"], pca_result["cluster"])},
}

json.dump(story, open(STEPS, "w"), indent=2, ensure_ascii=False)
```
