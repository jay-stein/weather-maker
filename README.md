# Weather maker

A web page that makes one to five synthetic years of half-hourly weather for thousands of places: 190 main cities and some 3,400 airports: temperature, humidity, rain, wind and sunshine, in any year from 2025 to 2150. It has a world map, what-if dials, climate cycle dials (El Niño, Indian Ocean dipole, North Atlantic Oscillation), an animated sky, climate descriptions, warming projections and a CSV download.

Live at https://jay-stein.github.io/weather-maker/

**[How the weather is made](MODEL.md)** is the full description of the model: every step, the formulas and distributions, the tests, what is new and what is not, and the limits. **[Add your own station](https://jay-stein.github.io/weather-maker/guide.html)** is a guide for people with their own readings.

Created by Jay Stein, built with Claude (Anthropic). Full credits for data, research and ideas are on the Credits page, under About.

The site opens on a home page with two ways in. **Explore** is for curious visitors: a page of links sorted by question, from the season ahead to past birthdays. **Generate data** is for people who need files: one year on a single page (choose, adjust, look, compare, download), many years at once, or a place of your own. **About** holds the accuracy tests and credits. `PARTS` in `app.js` says which page sits where. `MOVED` sends addresses from the earlier layout to where that page went. Each page keeps its older address, such as `#perth/climate.since`, whose first word is its set in `PAGES` and not the part it is shown in. `build/preview.sh` makes a copy to try in `next/`.

There is no build step or server. To try it on your own computer, run `python3 -m http.server` in this folder and open http://localhost:8000. Opening `index.html` directly does not work, because browsers block the data files.

## Files

| File | What it is |
|---|---|
| `index.html`, `app.js` | The page |
| `engine.js` | The model. It also runs in Node |
| `worker.js` | Runs the model in the background |
| `past.js`, `data/past.json`, `data/past/*.gz` | The real past weather pages: real daily weather, one small file a weather station |
| `station.js`, `guide.html` | Turns a visitor’s file into a place, and the guide to doing it |
| `MODEL.md` | How the model works, in detail |
| `data/cities.json` | The list of main cities |
| `data/city/*.json` | One file per city: its numbers, description, local warming, climate cycle links, long records and test results |
| `data/airports.json`, `data/air/*.json` | The list of airports, and one file each |
| `data/twins.json` | Today’s monthly highs, lows and rain for every place, used to find climate twins |
| `data/land.json` | Outline for the map (Natural Earth) |
| `data/days/` | The shared real days: one file for each month of each of 300 airports (about 530,000 days in all). A page loads only the 96 or so that one place borrows from |
| `data/shape.json` | The average shape of a day and the ten ways it usually varies |
| `data/gmst.json` | World warming by year for four emissions paths (`build/gmst.py`, `extend.py`, then `high.py`) |
| `build/` | The Python scripts that made the data, for reference |

## The numbers

**Temperature, 100 numbers.** Eight for each month: average maximum and minimum, the spread of each, the lean of each, persistence, and the lean of day-to-day changes. Four for the year: latitude, warmest hour, year-to-year spread, and clock time of solar noon.

**Other weather, eight for each month.** Average dew point and its spread, rain total, days with rain, wind overnight and in the afternoon, the Weibull shape of the wind, and share of possible sunshine.

**In 20 numbers.** The profile repeats itself a lot. `build/named20.py` shows that 20 numbers a person can explain, with the latitude, do nearly as well as the full profile. `build/geography.py` shows that latitude, altitude and distance to the sea alone miss monthly highs and lows by about 2.5 °C.

## Airports

`build/airports.py` measures each airport from NOAA reports, 2010 to 2024. Rain comes from the best NOAA gauge within 40 km (`build/air_rain.py`), or from ERA5 where there is none. Sunshine is estimated from ERA5 cloud, corrected towards the published hours of nearby cities. `build/air_build.py` and `build/air_pack.js` make the page's files.

## Heatwaves and cold waves

`build/air_lib.py` picks 300 airports as different from each other as possible and cuts their days for the library. One airport in five is never picked, so it can be used for testing. `build/pack.js` chooses the months each place borrows and writes the page's files. `build/lib_test.py` tests libraries on 100 airports they never saw: profiles from odd years, compared with even years. Monthly highs are off by 0.6 °C, against 0.5 °C between the real odd and even years. The shape of the day (`build/dayshape.py`, four numbers a month when this was tested, ten now) is off by 0.3 °C, against 0.2 °C.

The future days, worst week and days above a temperature come from 30 simulated years in three climates (now, the chosen path, and strong cuts), all with the same run of weather.

**Rare extremes.** `build/longtails.py` reads long daily records near the airports, `build/tailpool.py` estimates once-in-20-years heat and cold for every place, and `build/tailfit.py` stores a small correction in each place's file (`tail`). `build/tailtest.py` learns from odd years and checks on even ones: the 1-in-20-year hot day misses by 0.65 °C (1.05 before) and the cold night by 1.0 °C (2.35 before). Real odd and even years differ by 0.66 and 1.07 °C.

**Fine trim and future hot days.** `build/fine.js` corrects the leftover error in each month's average high, low and spread, then `build/tails.js` and `build/tailfit.py` are run again. `build/hotmodels.py`, `build/hotsim.js` and `build/hotcheck.py` compare future hot days with 11 climate models.

**Downpours.** `build/longrain.py` reads long rain gauges, and `build/rainpool.py` gives each place one number (`heavy`) for how far its wettest days reach beyond an ordinary wet day. On hidden years the usual yearly wettest day misses by 6% and the 1-in-20-year day by 10%, much like real odd against even years (6% and 12%). In 60-year runs at 160 places the yearly wettest day was 28% too big before and is 1% too big now (`build/rainrun.js`, `build/rainscore.py`). As the world warms, the wettest days grow by about 7% a degree, whatever the yearly total does.

**Snow.** The engine splits rain and snow by wet-bulb temperature, then settles and melts the pack. `build/snow.py` and `build/snowcheck.js` compare days with 2.5 cm or more on the ground with station records: about 4 days a year too few on average, and 17 days out for a typical city (one city's record looks unreliable).

**Weather twins.** `data/twins.json` holds 36 numbers for each place. The weather twin, on the report and on its own page, favours one that is far away or over the equator. The climate twins page finds the nearest match to the projected climate.

`build/waves.py` compares waves and extremes in the records and in the simulation. The page counts three or more days in a row past the limit that 1 day in 20 passes in this year's climate.

## Climate twins

The idea comes from the climate analogues tool of CSIRO and the Bureau of Meteorology. The page compares 12 months of highs, lows and rain, counted from midwinter, across all places.

## How the weather hangs together

This is a statistical model, not a physical one. Each simulated day borrows its temperature pattern, humidity, wind, cloud and rain timing from the same real day in a similar month somewhere else. Yesterday's warmth and wetness decide which real days are likely today. `build/check_wx.py` compares the result with the records.

## Wind

Wind speeds follow a Weibull curve with each city's own shape for each month. The borrowed day only says how unusual the wind is at that hour. `build/weibull.py` fits recorded and simulated wind in all 190 cities: the average shape is 1.70 in the records and 1.72 in the simulation, and the curve is never more than 7 percentage points from the records.

## Climate cycles

`build/cycles.py` fits monthly temperature and rain, 1959 to 2022, to El Niño, the Indian Ocean dipole and the North Atlantic Oscillation together, with trends removed. A link is kept only if it beats 95% of the same fits with the years shifted, and it is shrunk by what chance alone would give. The dials hold one phase for the whole run.

## Projections

- World warming to 2100: a two-layer energy-balance model tuned to IPCC AR6 WGI Table SPM.1. After 2100 it is adjusted towards the CMIP6 models that ran on to 2150 (seven for SSP1-2.6, six for SSP5-8.5). SSP2-4.5 has too few long runs, so it uses an adjustment borrowed from those two. Nothing after 2100 is an IPCC product.
- The High path is not from the IPCC's set. It is the High scenario of ScenarioMIP for CMIP7 ([van Vuuren and others, 2026](https://doi.org/10.5194/gmd-19-2627-2026)), added by `build/high.py`, which replaced SSP3-7.0 in December 2026. MODEL.md says how.
- Local warming by month, day and night: 13 CMIP6 models. Change in day-to-day spread: 11 models. Change in rain: the median of 13 models.
- Relative humidity, wind and cloud are held as they are today.
- `build/regional.py` compares the result with published projections for Singapore and Perth.

## Sources

NOAA Integrated Surface Database, NOAA GHCN-Daily, CMIP6, RCMIP forcing, IPCC AR6. ERA5 through WeatherBench 2. Rain for about 50 cities comes from national weather service averages listed on Wikipedia, and Cairo's from climatestotravel.com (`build/normals.py`). Yearly sunshine hours are national averages listed on Wikipedia.

**Wind direction, gusts and thunder.** `build/windgrab.py` reads 15 years of airport reports again. `build/windbank.py` keeps 48 real days of directions for each place and month (`data/wind/KEY.bin`), and `build/gustfit.py` fits one gust number a place, allowing for airports that only report strong gusts. `build/thunderfit.py` fits one shared rule for which days bring thunder, `build/stormpool.py` fills in airports that under-report it, and `build/stormlevel.js` turns storm days into starting levels. `build/windrun.js` and `build/windscore.py` test all of it on years left out: the wind rose is off 10% of the time (6% between real odd and even years), and thunder days 4 a year (3). `build/hourrain.py` checks how rain bunches within a day.

Wind directions get a final correction (added in v21): `build/roses.py` works out how often the wind comes from each direction, by season and time of day, and `build/turnmap.js` adds the turns that match it to `data/wind/KEY.bin`. Run both again after refitting a place.

**Describe a place.** `station.js` (`helpers`, `fromMeans`, `fromMonths`) builds a place from 12 monthly highs and lows, borrowing the rest from four places that are near and alike. `build/borrow.js` makes the list it searches (`data/borrow.json`); run it again after refitting. `build/monthtest.js` and `build/monthscore.py` test it on hidden airports, and `build/towns.py`, `build/towntest.js` and `build/townscore.py` on Australian towns.

**Add your own station.** `station.js` reads a CSV in the browser (headings, date order, units, UTC or local time), puts it on a half-hourly grid, measures the profile and picks lending months from `data/lenders.json` (made by `build/libfeatures.js`). `worker.js` runs it; the finished profile is kept in the browser's local storage. `build/stationcsv.py` and `build/stationtest.js` load 24 airports as if they were uploads and compare them with hidden years.

**Fingerprints.** The hour-by-month colour charts follow an idea by WeatherSpark.com, with our own data and colour bands. `build/prints.py` makes the thumbnails in `data/prints.json`.

**Since 1950.** `build/since.py` adds yearly temperatures from Berkeley Earth’s 1 degree land grid to each place’s file (`since`, hundredths of a degree against 1951 to 1980). At 53 cities with long station records, the yearly ups and downs match with a correlation of 0.95. Stations warmed 0.2 °C more on average, partly because cities trap heat. The lines to 2100 add the page’s own projection to the average of 2015 to 2024.

**Sudden cool changes.** `build/suddenreal.py` reads how sharp each month's quick falls (90 minutes) and drops from one day to the next are. `build/suddenfit.js` then gives each place 36 leanings (`numbers.sudden`) towards library days with sharp falls, drops since yesterday, and sharp rises, by simulating, comparing and nudging. `build/suddenapply.py` fills in airports with patchy reports from their neighbours and writes the files. `build/suddenscore.py` tests it: fitted on odd years and scored on even years at 180 airports, falls of 5 °C within an hour miss by 4.1 days a year (9.1 before, 1.9 between real odd and even years), and 10 °C drops in the daily maximum by 0.6 (1.2 before, 0.6). Rises of 5 °C within an hour miss by 4.4 days (8.7 before, 2.0 between real odd and even years); that also needed a sharper usual day, so `build/dayshape.py` now keeps 10 numbers a month instead of 4.

**Windiest days.** Borrowed days made each place's strongest winds too tame. `build/gustreal.py` finds the levels that recorded daily peaks stay under on 50, 90, 98 and 99.7% of days, `build/gustrun.js` finds the same for the model, and `build/peaks.py` stores the ratios (`numbers.peaks`, for wind and gusts) that `stretch()` in engine.js applies. Airports that rarely report gusts, or file them in the wrong unit, use their own wind record and their neighbours. Fitted on odd years and tested on even years at 235 airports, the yearly peak gust misses by 5% (11% before; 5% between real odd and even years).

**Many years.** Under Generate data, this page offers typed-in settings, 10 to 500 simulated years at once, 90/50/10% probabilities of exceedance, heating and cooling degree days with your own set points, reference years and CSV files. The page is `expert.js`; the years are made in `worker.js`. `build/realyears.py` writes real daily temperatures for the main cities and Australian airports to `data/real`, and `build/degcheck.js` compares simulated and real years. [MODEL.md](MODEL.md) has the definitions and the check.

**Weather mixer.** Step 2 of Generate data stacks nudges, scenes and climate cycles onto the chosen year, using the same dials as its fine controls. Scenes such as Heatwave year also pick the most extreme of 40 possible years. The place a mix “feels like” is the closest match on 12 months of highs, lows and rain. Mixes are imaginary and are not projections.

**Next few weeks and next few months.** These are two pages under Explore. `weeks.js` writes the weeks (Australia only), which appear without waiting for the simulation. They open on the expected temperatures and rain; how far ahead the forecast beats luck comes last. The months are the season-ahead report below. Each has its own PDF.

**Season ahead.** `season.js` writes an eight-page report, with two pages by `life.js` and `lifepages.js` on daily life, farming and snow, a drought page by `droughtpage.js` from `data/drought/`, and `seasondraw.js` draws its charts and maps, once for the page and once for the PDF. The forecast runs behind it are in `data/season/` (`build/cfs_runs.py`, then `build/season_data.py`). It covers January to March 2027 at any place, and saves it as a PDF with a copy of jsPDF (MIT licence) in `pdf/`. The report's font is a cut-down, renamed copy of Source Sans 3 (SIL Open Font License), with Archivo for headings (same licence). Official outlooks are typed into `data/official.json`. `build/season_check.py` tests the chances on 2019 to 2026, and `build/season_spread.js` with `build/season_spread.py` checks the spread between seasons.

**Best guess for 2027.** A page under Explore follows the official El Niño and world temperature outlooks read on 24 December 2026, and NOAA’s CFSv2 seasonal temperature forecasts for each place (`data/outlook.json`). See MODEL.md for the numbers, sources and a check on 2024.

**How freak was that?** Under Fun. Pick a hot spell, cold spell or big rain, and see its odds in the climate of 1951 to 1980, now and in 2050. MODEL.md has the method and the test.

**Made-up weather is labelled.** A line under the tabs says on each page what is made up, modelled or measured. Downloaded files are named `made-up_…` and have a `made_up` column.

**Past.** Real weather, not made up: every birthday, a whole season or any day. It covers 3,599 of the 3,603 places. `build/past_*.py` make the files, in this order: `past_cover.py` (stations near each place), `past_pick0.py`, `past_grab.py` (read them from NOAA GHCN-Daily), `past_qc.py` (clean), `past_gsod.py` and `past_far.py` (airport reports for places with a thin record), `past_gs2.py`, `past_pick.py` (up to three stations a place, four for main cities) and `past_bake.py` (write). `past_lag.py` and `past_glag.py` compare day labels with hourly reports, and `past_scan.py` checks every finished file against its source. The paths in them are the working folder they were run in. MODEL.md has the corrections.
