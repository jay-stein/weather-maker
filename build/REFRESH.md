# Monthly refresh of the season-ahead report and the 2027 best guess

About the 23rd of each month, once the forecasters have published. The report always covers the next three full months, as long as they fall inside 2027.

1. **Start clean.** Clone the repo, or `git pull --rebase`. Other threads push here too. Read the latest version number (`v=` in index.html) and use the next one.
2. **Forecast runs.** Let M be this month and D the 22nd, or the last day whose four runs are complete. For this year and each of the eight years before it run `build/cfs_get.py YEAR cYEAR.npz M D`, three at a time (about two minutes). Every file needs at least 36 of 40 runs for each month.
3. **How far to trust them.** Run `build/season_check.py SITE FORECASTS M OBSERVED`. It prints the best `trust` and `keep` for the next three seasons, near the equator and elsewhere. Put them into `outlook` in `data/official.json`, by calendar month, rounded to about 0.05. Lean towards less: never set `keep` above 1 or above what the test gives, and halve it if the chances with it did not come true. Then rewrite the three sentences in `tests` from the same printout.
4. **Numbers.** Run `build/seas_apply.py SITE FORECASTS YEAR M 2027`. Months already past keep their last forecast. For the report's charts, run `build/cfs_runs.py YEAR M D RUNS/rYEAR.npz` for the same nine years (three at a time, about 170 MB each), then `build/season_data.py SITE RUNS YEAR M OBSERVED`, which rewrites `data/season/`. Update `nearShort`, `farShort` and `rainShort` in `tests` too: they are the short reasons in the report's trust table.
5. **Official outlooks.** Look up the newest from each source below, and open the forecaster's own page. Replace `world` and `here`, with each one's date and link. Leave out anything that could not be read or that no longer covers the season. Never guess a figure.
   - Bureau of Meteorology: bom.gov.au/climate/ahead/outlooks/ and bom.gov.au/climate/enso/
   - NOAA: El Niño chances at cpc.ncep.noaa.gov/products/analysis_monitoring/enso/roni/probabilities/, and the US seasonal outlook (third Thursday)
   - WMO Global Seasonal Climate Update
   - Met Office three-month outlook for contingency planners. The PDF link is on metoffice.gov.uk/services/government/contingency-planners and its name changes each time, so take it from that page. The next one after December 2026 is due on 1 February 2027.
   - Environment and Climate Change Canada, and the Met Office global temperature forecast
6. **El Niño path.** Update `nino` (relative Niño 3.4, °C, one value for each month of 2027) from the observed months and the middle of NOAA's chances, and `made`, `read`, `runs`, `months` (0 is January) and `ends`. If the Pacific has changed, fix the wording about El Niño in `index.html` (the best guess page), and in `MODEL.md`.
7. **Check.** Raise the version number everywhere. Open the report on phone and desktop widths at about 30 places on every continent, download the PDFs, and look at every page of a few: each PDF should be five full pages with no words touching. No errors, no `NaN`, and no claim that disagrees with its source.
8. **Publish** by commit, `git pull --rebase` and push. Then check the live page.

After September the three months run into 2028, which `season.js`, `worker.js` and `outlook.json` cannot do yet.
