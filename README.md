# Weather maker

A web page that makes one to five synthetic years of half-hourly weather for 20 world cities: temperature, humidity, rain, wind and sunshine, in any year from 2025 to 2150. It has what-if dials, an animated sky, climate descriptions, warming projections and a CSV download.

Live at https://jay-stein.github.io/weather-maker/

There is no build step or server. To try it on your own computer, run `python3 -m http.server` in this folder and open http://localhost:8000. Opening `index.html` directly does not work, because browsers block the data files.

## Files

| File | What it is |
|---|---|
| `index.html`, `app.js` | The page |
| `engine.js` | The model. It also runs in Node |
| `worker.js` | Runs the model in the background |
| `data/cities.json` | Each city's numbers, climate description, local warming, long records and test results |
| `data/patterns.json`, `data/weather.json`, `data/library.json` | The shared real days from 47 cities: temperature, then humidity, wind, cloud and rain |
| `data/gmst.json` | World warming by year for four emissions paths |
| `build/` | The Python scripts that made the data, for reference |

## The numbers

**Temperature, 100 numbers.** Eight for each month: average maximum and minimum, the spread of each, the lean of each, persistence, and the lean of day-to-day changes. Four for the year: latitude, warmest hour, year-to-year spread, and clock time of solar noon.

**Other weather, seven for each month.** Average dew point and its spread, rain total, days with rain, wind overnight and in the afternoon, and share of possible sunshine.

## How the weather hangs together

This is a statistical model, not a physical one. Each simulated day borrows its temperature pattern, humidity, wind, cloud and rain timing from the same real day in a similar month somewhere else. Yesterday's warmth and wetness decide which real days are likely today. `build/check_wx.py` compares the result with the records.

## Projections

- World warming to 2100: a two-layer energy-balance model tuned to IPCC AR6 WGI Table SPM.1. After 2100 it is adjusted towards the CMIP6 models that ran on to 2150 (seven for SSP1-2.6, six for SSP5-8.5). SSP2-4.5 and SSP3-7.0 have too few long runs, so they use adjustments borrowed from those two. Nothing after 2100 is an IPCC product.
- Local warming by month, day and night: 13 CMIP6 models. Change in day-to-day spread: 11 models. Change in rain: the median of 13 models.
- Relative humidity, wind and cloud are held as they are today.
- `build/regional.py` compares the result with published projections for Singapore and Perth.

## Sources

NOAA Integrated Surface Database, NOAA GHCN-Daily, CMIP6, RCMIP forcing, IPCC AR6. Cairo rain is from climatestotravel.com, and yearly sunshine hours are national averages listed on Wikipedia.
