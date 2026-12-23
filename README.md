# Synthetic city weather

A web page that makes a synthetic year of half-hourly temperature for 20 world cities, from 100 numbers per city, in any year from 2025 to 2150.

## Put it online with GitHub Pages

1. Make a public repository and upload everything in this folder, keeping the `data` folder.
2. In the repository, open Settings, then Pages.
3. Under "Build and deployment", choose "Deploy from a branch", then `main` and `/ (root)`, and save.

The page appears at `https://YOUR-NAME.github.io/REPOSITORY/` after a minute or two. There is no build step or server.

To try it on your own computer, run `python3 -m http.server` in this folder and open http://localhost:8000. Opening `index.html` directly does not work, because browsers block the data files.

## Files

| File | What it is |
|---|---|
| `index.html`, `app.js` | The page |
| `engine.js` | The model. It also runs in Node |
| `worker.js` | Runs the model in the background |
| `data/cities.json` | Each city's 100 numbers, local warming, long records and test results |
| `data/patterns.json`, `data/library.json` | The shared day patterns, from 47 cities |
| `data/gmst.json` | World warming by year for four emissions paths |
| `build/` | The Python scripts that made the data, for reference |

## The 100 numbers

Eight for each month: average maximum and minimum, the spread of each, the lean of each, persistence, and the lean of day-to-day changes. Four for the year: latitude, warmest hour, year-to-year spread, and clock time of solar noon.

## Sources

NOAA Integrated Surface Database, NOAA GHCN-Daily, CMIP6 (13 models), RCMIP forcing, and IPCC AR6 WGI Table SPM.1. World warming to 2150 comes from a two-layer energy-balance model tuned to the IPCC values, and is not an IPCC product after 2100.

The page itself explains the method, its accuracy and its limits.
