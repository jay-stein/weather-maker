# How the weather is made

This is the full description of the model behind [Weather maker](https://jay-stein.github.io/weather-maker/). It covers what is measured, how a year is simulated, which probability distributions are used and where, how it was tested, what is new about it, and what it gets wrong. The code is in [`engine.js`](engine.js) (the simulator) and [`build/`](build) (the fitting).

It is a **statistical** model. It holds no equations of air moving, only patterns learned from records. It has not been peer reviewed.

**Contents:** [In one minute](#in-one-minute) · [What is known about a place](#what-is-known-about-a-place) · [The library of real days](#the-library-of-real-days) · [Making one day](#making-one-day) · [The other weather](#the-other-weather) · [Which distributions are used](#which-distributions-are-used) · [Chance and seeds](#chance-and-seeds) · [Climate change and what-ifs](#climate-change-and-what-ifs) · [Tests](#tests) · [What is new and what is standard](#what-is-new-and-what-is-standard) · [Limits](#limits) · [Where to look in the code](#where-to-look-in-the-code)

## In one minute

1. Each place is squeezed into a **profile** of about 400 numbers: usual highs and lows by month, how much they vary, how long warm spells last, the shape of the day, rain, wind and so on.
2. A shared **library** holds about 530,000 real days from 300 airports. Temperatures in it are stored as "how unusual", not in degrees.
3. To simulate a place, the model finds the library months whose *statistics* look most like it, anywhere in the world.
4. It then builds the year a day at a time. It looks at the last few simulated days, finds 30 real days that followed something similar, and picks one by chance.
5. That day's pattern is stretched to the place's own averages and spread. Its rain, wind, cloud and humidity come along with it.

```mermaid
flowchart LR
  A[Place profile<br>about 400 numbers] --> B[8 most similar<br>library months, for each month]
  L[Library<br>530,000 real days] --> B
  B --> C[30 real days that<br>followed similar weather]
  S[The last few<br>simulated days] --> C
  C -->|one picked by chance| D[Rescale to the<br>place's own climate]
  D --> S
  D --> E[Humidity, cloud, wind, rain,<br>thunder, gusts, direction, snow]
```

## What is known about a place

Measured from NOAA airport reports, 2010 to 2024.

| Numbers | Count | Meaning |
|---|---|---|
| `max`, `min` | 24 | Average daily high and low, each month, °C |
| `sdmax`, `sdmin` | 24 | Their day-to-day standard deviation |
| `skmax`, `skmin` | 24 | Their skewness: do surprises lean hot or cold? |
| `lag` | 12 | Correlation between one day's temperature and the next |
| `drop` | 12 | Skewness of day-to-day changes. Below 0 means it warms slowly and cools fast |
| `lat`, `peak`, `noon`, `yearsd` | 4 | Latitude, warmest time of day in sun time, clock time of solar noon, spread between years |
| `shape` | 120 | The usual shape of the day: 10 numbers a month (see below) |
| `dew`, `sddew` | 24 | Dew point and its spread |
| `windlow`, `windhigh`, `windk` | 36 | Wind overnight and in the afternoon, and its Weibull shape |
| `rain`, `wet`, `heavy` | 25 | Monthly rain, days with rain, and how far big days outgrow ordinary ones |
| `sun` | 12 | Share of possible sunshine |
| `sudden` | 36 | Leanings towards days with sharp falls, big drops since yesterday, and sharp rises |
| `tail` | 10 | Corrections for rare heat and cold |
| `gust`, `peaks` | 17 | Gust strength, and how the windiest days differ from the model's |
| `storm`, `stormhour` | 20 | Thunder, by month and time of day |

That is 400 numbers. There are also 96 pointers and weights saying which library months to borrow from (8 for each month), and small corrections from a practice run.

**Shape of the day.** A usual day is scaled so that the average low is 0 and the average high is 1. All places' shapes are then summed up with principal components: one average shape and 10 ways of departing from it (`data/shape.json`). Four were enough for a good average day, but 10 were needed to get steep mornings right.

**It can be squeezed much further.** For average temperature, 20 numbers a person can explain do about as well as the full monthly set.

## The library of real days

`build/air_lib.py` picks 300 airports that are as different from each other as possible. One airport in five was never allowed in, so that it could be used for testing.

For each library airport, month and half hour $h$, a real temperature $T$ becomes

$$z_h = \frac{T_h - \mu_h}{\sigma_h}$$

where $\mu_h$ and $\sigma_h$ are the usual value and the spread at that airport, month and time of day. A $z$ of 2 means "unusually warm for here and now". This is what lets a day from Texas stand in for a day in Perth. Every day is stored as 48 values of $z$, plus the weather of that same day in 3-hour steps: dew point, wind, cloud and rain.

Each day also carries a **state**: six numbers for what came before it.

$$s = (\text{last half hour},\ \text{evening},\ \text{afternoon},\ \text{early morning},\ \text{average the day before},\ \text{average of 7 days})$$

## Making one day

### 1. Find similar months

Each place and month is compared with every library month, on ten features: the log of the two spreads and of the daily range, both skews, `lag`, `drop`, day length, the warmest time of day, and average temperature. The 8 closest are kept, with more weight on the closer ones:

$$w_i \propto \frac{1}{d_i^2 + d_1^2 + 0.5}$$

Location plays no part, except through day length. A Perth January borrows from January in Argentina, but also from July in Algeria and May in eastern China.

### 2. Learn how one day leads to the next

Inside those 8 months, a weighted linear regression predicts each half hour from the state of the days before:

$$\hat z_h(s) = b_{0h} + \sum_{k=1}^{6} b_{kh}\  s_k$$

This is the *autoregressive* part, in the family of the classic "today is a bit like yesterday" model.

### 3. Pick a real day

The 30 library days whose state is closest to the simulated one are found (squared distance, plus 4 times the squared difference in yesterday's wetness). One is drawn with odds

$$P(q) \propto \frac{w_{\text{month}(q)}}{\text{rank}_q + 2}\ \exp(\beta_1\ \text{fall}_q + \beta_2\ \text{drop}_q + \beta_3\ \text{rise}_q)$$

- The first part favours closer days and better-matching months.
- The exponential part is the place's **leaning**. *Fall* and *rise* are the day's sharpest 90-minute changes. *Drop* is how much cooler its afternoon would be than expected. The $\beta$ values change by month. They were found by simulating, comparing with the records, nudging and repeating (`build/suddenfit.js`).

### 4. Keep the surprise, not the day

The model does not paste the real day in. It takes the real day's **surprise**, meaning what the regression failed to predict, and adds that to the prediction for the simulated weather:

$$z_h = \hat z_h(s_{\text{sim}}) + (z^{\text{real}}_h - \hat z_h(s_{\text{real}}))$$

So weather joins up from day to day, and new sequences appear that never happened anywhere. This is why no bell curve is needed for daily temperature: the "noise" is a real day's own surprise, with its true lopsidedness and its true path through the day.

### 5. Back to degrees

$$T_h = \mu_h + \sigma_h\  z_h + D_t$$

$\mu$ and $\sigma$ are the place's own, sliding smoothly between months in a way that keeps each monthly average exact. $D_t$ is a slow drift that makes whole seasons and years warm or cool. It follows

$$D_t = \rho D_{t-1} + \sigma_D\sqrt{1-\rho^2}\ \varepsilon_t,\qquad \rho = e^{-1/180},\ \varepsilon_t \sim N(0,1)$$

with $\sigma_D$ set so that years differ as much as they do in the records (`yearsd`).

### 6. Correct the rare days

Fifteen years of reports say little about a once-in-20-years day. So about 1,950 long daily records were read. Extreme value theory (see below) gives the size of a usual yearly extreme and a once-in-20-years one. Places without a long record borrow from similar and nearby ones. Beyond the mark that 1 day in 20 passes, each day's excess is stretched or shrunk to match.

A 40-year practice run then removes any leftover drift in the average highs and lows.

## The other weather

All of it comes from the *same borrowed day* as the temperature. That is what makes hot days dry, storms humid and wet days dull without separate rules for each pair.

- **Humidity.** The borrowed dew point, in units of "how unusual", is rescaled to the place's own dew point and spread. It can't go above the air temperature.
- **Rain: does it fall?** Borrowed days are ranked by wetness. If a place has 6 wet days in a month, rain falls on the borrowed days in the wettest 6/30.
- **Rain: how much?** The more extreme the rank, the more rain. With $E$ the rank turned into an exponential variable, $R = r_0 + c\ E^{\ h}$, where $h$ is `heavy`, about 1.24 for a typical place. This is a Weibull curve with shape $1/h \approx 0.8$, moved up by the smallest wet-day amount $r_0$.
- **Rain: when?** In the borrowed day's wettest 3-hour blocks, broken into uneven bursts.
- **Wind.** The borrowed day only says how unusual the wind is. That position is then read off the place's own Weibull curve. Each place's windiest days get a further stretch, so that yearly peaks match its records.
- **Gusts.** $G = V + 0.415\ g\ V\ e^{0.33\ \eta}$, with $g$ the place's own number and $\eta$ a normal variable that lingers from one half hour to the next. Thunder makes gusts stronger.
- **Wind direction.** A sea breeze can't be borrowed from another coast. So each place remembers 48 of its own real days a month, and takes directions from one that was about as warm, windy and wet. Which days get picked leans on temperature, so the mix of directions came out skewed. A correction fixes that: for each season and three-hour block, `build/turnmap.js` compares 20 simulated years with the airport's reports and finds the smallest turns that make the two mixes match (optimal transport on a circle). The page applies those turns, blending between seasons and blocks.
- **Thunder.** A logistic regression gives each day a chance of thunder, from its wetness, dew point, warmth, evening change and wind. One rule is shared by the world, with a starting level for each place and month.
- **Cloud and sun.** Borrowed cloud is bent to match the place's sunshine. Clear-sky sunlight follows Haurwitz (1945).
- **Snow.** Rain turns to snow around a wet-bulb temperature of 1 °C. The pack settles, and melts by 3 mm of water a day for each degree above freezing.
- **Wet bulb** follows Stull (2011) and **feels like** follows Steadman (1994).

## Which distributions are used

| Where | Distribution | Why |
|---|---|---|
| Daily temperature | **None.** Real surprises are resampled | Daily highs are often lopsided. Their skewness is beyond ±0.5 in 32% of place-months, so a normal curve would miss heat spikes and cool snaps |
| Slow drift between seasons and years | **Normal**, first-order autoregressive, 180-day memory | Yearly averages are sums of many days, which are close to normal |
| Rare heat and cold | **Generalised extreme value**, fitted with L-moments | The standard result for the largest value in a long block of time |
| Wind speed | **Weibull**, own shape each month | A long-standing fit for wind. The shape is mostly 1.1 to 2.2, median 1.7. A shape of 2 is also called a Rayleigh curve |
| Half-hourly wobble in the wind | **Normal**, autoregressive, about an hour | Fills in between 3-hourly values |
| Rain on a wet day | **Weibull** with shape about 0.8, shifted | Heavier-tailed than an exponential curve |
| Rarest downpours, used in fitting | **Generalised extreme value**, fitted with L-moments | Daily rain usually has a heavy tail |
| Extra strength of a gust | **Log-normal**, autoregressive | Gusts can't be weaker than the average wind, and are skewed upwards |
| Thunder on a day | **Bernoulli**, with a logistic regression | A yes or no event with a changing chance |
| Which real day to borrow | **Discrete**, weighted by rank and leaning | This is the main source of chance |
| Bursts of rain within a day | **Uniform**, raised to the 5th power | A few big bursts and many small ones. A simple recipe, not a fitted one |

So a normal distribution is used, but only for small or slow things. It never decides how hot a day is on its own.

## Chance and seeds

The model is random but repeatable. A seed (the **seed number** on the page) starts a small pseudo-random generator, mulberry32. Temperature, rain, wind wobble, thunder, gusts and direction each get their own stream made from the same seed. So changing one does not disturb the others.

The same place, settings, seed and version give the same year. The same seed is also used for today's climate and the future one, so the two can be compared day by day with chance held still. A seed does not carry over between places in any useful way: seed 5 in Perth and seed 5 in Sydney are not the same weather system.

Results can change when the model or its data is updated. For work that must be repeated exactly, keep the CSV or a copy of the code.

## Climate change and what-ifs

- **World warming** follows the IPCC's assessed figures to 2100, through a two-layer energy-balance model. Beyond 2100 it leans on the few climate models that ran on. Nothing after 2100 is an IPCC product. The High path is the exception, described next.
- **The Middle path** (SSP2-4.5, about 2.8 °C in 2100) is labelled "closest to where we're heading" because [Climate Action Tracker](https://climateactiontracker.org/publications/warming-projections-global-update-2026/) puts current policies at 2.7 °C in its 2026 update. It is the nearest of the four paths, not a forecast or a most likely outcome.
- **The High path** is "High" from the scenarios made for the next round of climate models: ScenarioMIP for CMIP7, [van Vuuren and others, 2026](https://doi.org/10.5194/gmd-19-2627-2026), with emissions from GCAM ([George and others, 2026](https://zenodo.org/records/24045910)). It supposes that climate policies are rolled back. In December 2026 it replaced SSP3-7.0, which reached 4.1 °C here in 2100. `build/high.py` takes the year-by-year warming from the paper's own [published runs](https://github.com/chrisroadmap/cmip7-scenariomip) of the FaIR simple climate model (841 versions; MIT licence, Benjamin Sanderson). It joins them to the Middle path's history at 2023, where the scenarios start. It then scales the warming after 2023 to land on the 2100 figures [Carbon Brief](https://www.carbonbrief.org/explainer-the-cmip7-emissions-scenarios-and-how-they-explore-future-climate-change) gives for FaIR: 3.3 °C, with a 5–95% range of 2.6 to 4.4. The scaling is small: 0.97 for the best estimate, 1.06 for the low end and 0.96 for the high end. The raw runs give 3.45 °C, and the GCAM authors 3.4.
- **The paths are not on quite the same footing.** In FaIR, SSP3-7.0 reaches 3.7 °C in 2100, not 4.1. So about half of the drop from the old High path is lower emissions, and the rest is the change of simple model. The gap between Middle and High is probably a little too small for the same reason. Local patterns still come from CMIP6 models, because few CMIP7 runs exist yet.
- **Local warming** uses pattern scaling: degrees of local change for each degree of world warming, by month, separately for days and nights. It is the middle of 13 CMIP6 models.
- **Spread and rain** also scale with world warming, from 11 and 13 models.
- **Downpours** grow by 7% for each degree, while smaller falls shrink or grow to keep the month's total.
- **No double counting.** Profiles describe about 2010 to 2024, so only warming since then is added.
- **El Niño, the Indian Ocean dipole and the North Atlantic Oscillation** shift monthly temperature and rain by amounts fitted on 1959 to 2022. A link is kept only if it beats 95% of the same fits with the years shifted.
- **The mixer** is imaginary. It bends the same inputs and is not a projection.

### The best guess for 2027

The best guess page has one setting that follows official outlooks, read on 24 December 2026. They are kept in `data/official.json` and refreshed about once a month (`build/REFRESH.md`). The setting disappears once 2027 is over.

| Part | What is used | Source |
|---|---|---|
| El Niño, Jan to Dec | 2.6, 2.2, 1.5, 0.9, 0.4, 0, -0.3, then -0.5 °C, compared with the rest of the tropics | [Bureau of Meteorology](https://www.bom.gov.au/climate/enso/), 22 December (2.9 °C now), then our reading of the middle of [NOAA's chances](https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso/roni/probabilities/). After August is our assumption. |
| Temperature lean of each place, Jan to Sep | 40 runs, compared with the same model's December forecasts of 2018 to 2025 | [NOAA CFSv2](https://registry.opendata.aws/noaa-cfs/), started 14 to 23 December 2026 (`build/cfs_get.py`, `build/seas_apply.py`, `data/outlook.json`) |
| Indian Ocean dipole | 0 | Bureau of Meteorology: near neutral |
| North Atlantic Oscillation | 0 | Cannot be forecast this far ahead |
| World temperature | 1.43 °C above 1850 to 1900 | [Met Office](https://www.metoffice.gov.uk/about-us/news-and-media/media-centre/weather-and-climate-news/2026/2027-heading-for-a-global-temperature-record): 1.70 °C (1.58 to 1.82), less about 0.1 °C for each degree of El Niño, because El Niño is added place by place |

Forecast centres differ. The [IRI at Columbia](https://forecast.ccsr.columbia.edu/forecasts/enso/forecast) expects a warmer Pacific later in 2027 than NOAA does.

**Mixing the two.** A month's temperature lean is part seasonal forecast and part what past El Niños did there. The forecast's share is 65% for January to March, 50% for April to June and 35% for July to September near the equator (within 20° of latitude). It is 25%, 50% and 30% beyond 27°, with a smooth change between. Usual warming is taken off the forecast first, so it is not counted twice. Beyond 27°, the whole lean for January to March is then halved, because the test on whole seasons below showed it was about twice too big. Rain, and October to December, use past El Niños only.

**Test of the seasonal forecasts.** `build/seas_check.py` compared December forecasts for 2019 to 2026 with real monthly averages from GHCN-Daily stations, one station for each 2.5° box so that crowded countries do not dominate. Each year was compared with the other seven. Typical miss (root mean square) in a month's average temperature, °C:

| Places | Months | Ordinary year | El Niño links only | With seasonal forecasts |
|---|---|---|---|---|
| Within 23.5° of the equator (68) | Jan to Mar | 0.92 | 0.89 | 0.84 |
| | Apr to Jun | 0.98 | 0.97 | 0.95 |
| | Jul to Sep | 0.76 | 0.75 | 0.74 |
| Elsewhere (643) | Jan to Mar | 2.74 | 2.75 | 2.73 |
| | Apr to Jun | 1.61 | 1.61 | 1.57 |
| | Jul to Sep | 1.34 | 1.34 | 1.33 |

The shares were chosen on these same eight years, so the true gain is probably a little smaller. For rain (518 boxes) the forecasts gave no clear gain, so they are not used. Eight years is a short test, and one model is weaker than the many-model averages that forecast centres use.

**The El Niño links alone.** `build/after_elnino.py` tried the El Niño part on 2024, the year after the last strong El Niño and later than the years used for the fit (1959 to 2022). It used what the Pacific really did in 2024, so a true forecast would do a little worse. Across the airports with enough data for 2024, the correlation with each month's real temperature was only 0.22. Where the push was above 0.3 °C, the typical miss fell from 2.27 to 2.14 °C and the direction was right 63% of the time. So it leans the odds a little. It is not a forecast of any day, week or month.

### The season-ahead report

The opening page (`season.js` writes it, `seasondraw.js` draws it). It covers January to March 2027 for any place, on the page and as a PDF made in the browser with [jsPDF](https://github.com/MrRio/jsPDF).

**How it works.** The worker makes 120 seasons in three climates with the same run of weather, in batches shared between processor cores (the answer does not depend on how many there are): 1991 to 2020, today, and the season ahead, which uses the best guess above. The chance of a warmer season is how far the season ahead sits above the 1991 to 2020 average, measured against the usual spread from year to year, on a bell curve. Rain works the same way, on cube roots. Chances are rounded to 5% and never given as more than "over 90%". The three-month words from official forecasters are typed into `data/official.json`, with dates and links, and don't affect the numbers.

**The forty runs.** `build/cfs_runs.py` reads all 40 CFSv2 runs, and the same dates in the eight years before, 360 runs and about 1.09 billion values: temperature, rain and sea surface for nine months, and sunshine, soil water, moisture in the air, sea-level pressure and the height of the 500 hPa surface for three. NOAA ran the model. We only read its output. `build/season_data.py` turns that into `data/season/`, 3 MB for every place and the maps. Each run is compared with the average of the eight past forecasts, so "warmer" on those charts means warmer than the model's recent forecasts, not than 1991 to 2020. The report's odds use only the part of the temperature lean that passed the tests below, and none of the runs' rain. How good the model is at sunshine, soil water and moisture has not been tested here, and the report says so.

**Where the runs are made.** NOAA's operational models run on [Dogwood in Manassas, Virginia, and Cactus in Phoenix, Arizona](https://www.noaa.gov/news-release/noaa-completes-upgrade-to-weather-and-climate-supercomputer-system), twin HPE Cray supercomputers rated at 14.5 petaflops each after the August 2023 upgrade. [One is the primary and the other the backup](https://www.noaa.gov/news-release/us-supercomputers-for-weather-and-climate-forecasts-get-major-bump). CFSv2 has been operational since March 2011. It starts 16 runs a day: four to nine months (00, 06, 12 and 18 UTC), three to one season (00 UTC) and nine to 45 days ([Saha and others, 2014](https://origin.cpc.ncep.noaa.gov/products/people/wd51hd/vddoolpubs/AMS_Jclim_2014_2185-2208_CFSv2.pdf)). The archive for 22 December 2026 shows the same pattern, with each nine-month run fully posted about 11 hours after its start time. The atmosphere is T126, about 100 km, with 64 layers. NOAA lists CFSv2 as [slated for retirement](https://vlab.noaa.gov/web/osti-modeling/legacy-model-retirement), with no date, and has had its successor, the [Seasonal Forecast System](https://epic.noaa.gov/?p=37688), in trial use since March 2026. Check for that at each monthly refresh.

**A second model.** The European Centre's SEAS5 (1 November starts, 51 runs, 25 before 2017) is read from [Planette's open copy](https://registry.opendata.aws/planette_c3s_seasonal_forecast_data/) of the Copernicus archive. `build/seas5_check.py` scores January to March against long station records, one place for each 2.5 degree box, and redraws whole years 2,000 times to see whether a gain could be luck (80% range in brackets).

| January to March | Gain | Years |
|---|---|---|
| Temperature near the equator: NOAA, Europe and past El Niños in equal thirds, against the old mix without Europe | typical miss 3.7% smaller (2.8 to 4.6%), better in 7 of 8 years | 2019 to 2026 |
| Rain near the equator: Europe and past El Niños in halves, stretched by 1.3, against past El Niños alone | 3.6% smaller (2.0 to 5.2%), better in 32 of 45 years. No gain in 2019 to 2026 alone | 1982 to 2026 |
| Temperature elsewhere: equal thirds against the old mix | none (0.3% worse to 2.9% worse, by how much is kept) | 2019 to 2026 |
| Temperature in Australia | 0.3% (−1.4 to 2.1%), so no clear gain | 2019 to 2026 |
| Rain elsewhere | 0.9% (0.2 to 1.6%), too small to use | 1982 to 2026 |

So the blend is used from January to March near the equator only, fading out between 20 and 27 degrees, with the rain stretched by 1.2 to be careful. The best guess for 2027 uses it too. Over 45 years, SEAS5 leaned the right way on temperature 68% of the time near the equator, 64% in Australia and 55% beyond the tropics. The 45-year tests are against each place's own trend. SEAS5's runs are a month older than NOAA's, and still did a little better near the equator.

**The Bureau's and the UK's models, for Australia.** ACCESS-S2 (Bureau of Meteorology, [Wedd and others, 2022](https://publish.csiro.au/ES/fulltext/ES22026)) and GloSea6 (UK Met Office) come from the [Copernicus Climate Data Store](https://cds.climate.copernicus.eu/datasets/seasonal-monthly-single-levels). Both use 1 December starts. `build/c3s_check.py` adds each to the mix the report used before, as one more equal share. Change in the typical miss, January to March (80% range in brackets):

| | Both, 1994 to 2017 | UK only, 2021 to 2026 |
|---|---|---|
| Temperature in Australia | 4.4% smaller (2.0 to 6.6%) | 3.5% smaller (1.8 to 5.0%) |
| Temperature near the equator | 1.1% smaller (0.6 to 1.7%) | 1.0% bigger (0.5% smaller to 2.7% bigger) |
| Temperature elsewhere | 1.7% smaller (0.4 to 2.9%) | 0.3% bigger (0.8% smaller to 1.4% bigger) |
| Rain in Australia | 1.7% smaller (0.1 to 3.5%) | no clear change |

The first test flatters the newcomers, because its NOAA runs are older than the ones the report uses. The second uses the fresher runs, but covers six years, and the Bureau's model has no December starts to test there. Only Australian temperature gained in both, so only that changed.

In Australia the January to March lean is now the plain average of five things: NOAA, Europe, the Bureau, the UK and past El Niños. It is not halved there. Over the 24 years the full lean cut the typical miss by 8.6%, and the old rule by 2.7% in the south. Its chances came true at least as often as claimed: 57% given, 56% happened; 64%, 75%; 74%, 88%. The Bureau's and the UK's models share much of their code, so they are not fully independent. Their past runs cover 1993 to 2016, so `build/aus_apply.py` takes off 0.48 °C of world warming, made local, to set them beside the others. The UK's own forecasts for 2021 to 2026 sat 0.34 °C above its 1993 to 2016 average over Australia, so that is about right and if anything cautious.

**The same test for later seasons, for Australia.** Run in December 2026 on 1993 or 1994 to 2016, at 34 or 35 places, each with starts one month before the season. "Miss cut" is how much smaller the typical temperature miss is than assuming a usual season.

| Season | Miss cut: NOAA and past El Niños | All five, not halved | Bureau and UK added to the first mix | Better in this share of redraws | Better years | All five beat the mix without the Bureau and UK, share of redraws | Europe's model alone, miss cut | Use the Bureau and UK? |
|---|---|---|---|---|---|---|---|---|
| February to April | 8.2% | 14.5% | +5.7% | 100% | 15 of 23 | 80% | 16.3% | yes |
| March to May | 7.7% | 14.2% | +5.6% | 99% | 13 of 24 | 77% | 19.3% | yes |
| April to June | 6.7% | 15.7% | +7.6% | 96% | 12 of 24 | 76% | 22.5% | yes |
| May to July | 6.9% | 15.3% | +7.9% | 98% | 15 of 24 | 90% | 19.1% | yes |
| June to August | 11.6% | 15.9% | +4.7% | 100% | 16 of 24 | 97% | 16.1% | yes |
| July to September | 9.9% | 9.6% | +0.1% | 50% | 13 of 24 | 28% | 6.5% | no |
| August to October | 8.5% | 10.5% | +2.1% | 98% | 17 of 24 | 70% | 9.0% | yes |
| September to November | 8.7% | 10.6% | +2.1% | 95% | 13 of 24 | 73% | 9.2% | yes |
| October to December | 9.5% | 12.6% | +3.2% | 100% | 15 of 24 | 84% | 11.9% | yes |

They helped in eight of the nine, most from February to August. In July to September they added nothing, so that season should go back to the older mix. The gains from August to November are about 2%, and with nine seasons tested one of the smaller ones could be luck. The Bureau's and UK's own part is less certain than the whole: once Europe's model is in the mix, they added more in 70% to 97% of redraws. Europe's model alone beat all five in the first five of these seasons, by up to 7 points, which a future version could look into. As with January to March, the NOAA runs in this test are older than the ones the report uses, which flatters the newcomers. Each monthly refresh repeats its season's test before anything changes.

**Drought.** `droughtpage.js` asks if the 12 months to the end of the season will rank in the driest tenth on the place's own record, the Bureau of Meteorology's [level for a serious shortage](https://www.bom.gov.au/climate/drought/drought-definitions.html) (the driest twentieth is severe). Nine of those months are already measured. The other three come from the report's 120 seasons, scaled to the same rain record. Rain comes from a gauge where one is recent and long enough (1,225 places), then CHIRPS in Africa (300), then GPCP, whose cells are about 250 km wide (1,884). ERA5 fills the newest weeks, scaled to each place's usual, and days not yet measured get the usual rain. Satellite cells can take in wet mountains beside a dry town, as at Lima, so a cell is used only if its usual year is 0.6 to 1.67 times the place's own. That leaves 194 places with no drought page.

`build/drought_build.py` replayed 1991 to 2026 at 3,345 places, borrowing the last three months from other years:

| Chance given | 0% | 5% | 17% | 36% | 61% | 85% | 98% |
|---|---|---|---|---|---|---|---|
| Drought followed | 0% | 6% | 17% | 38% | 65% | 86% | 97% |

The skill score is 0.53 (0.51 to 0.55), where 0 is no better than always saying the average. That comes from rain already fallen, not from the forecast. GPCP and gauges typically differ by 12 places in 100 on how a year ranks, so places without a gauge are less certain. This is a shortage of rain only: it knows nothing of dams, rivers, groundwater or water restrictions, and it does not count the extra thirst of warmer air. Places with under 100 mm a year get no drought chance.

**Snow.** The report mentions snow only where the place's own record since 1950 has at least one likely snow day every two years: 1 mm or more of rain or melted snow with a high of 3 °C or less, or snow lying on a day of 8 °C or less, counted as a fifth of a day because it lingers. Ski fields need three a year. Without a record, the coldest month's average low decides (−2 °C, and −4 °C for skiing).

**The next few weeks, for Australia.** `weeks.js` writes the page from `data/weeks.json`, which `build/weeks_now.py` makes from the European Centre's 46-day forecast: 101 runs a day at 1.5 degrees, read from [dynamical.org's open copy](https://registry.opendata.aws/) of the ECMWF Data Store, about three days behind. `build/weeks_past.py` and `build/weeks_fit.py` compare 1,204 of the same model's past forecasts (10 runs each, every six days, 2006 to mid 2025, from [Planette](https://registry.opendata.aws/ifs-s2s-forecast-data/)) with daily records at 62 Australian places. Each seven days is judged against the same dates in other years, within nine days. The share of the lean to believe is learned from the other years. A chance is given only while the lean cut the squared miss by at least 4%, and by at least 2% at the low end of the range over years.

| Seven days starting | Warmth right side of usual, south | tropics | Rain, south | tropics |
|---|---|---|---|---|
| 5 days after the forecast began | 78% | 77% | 69% | 69% |
| 12 days after the forecast began | 64% | 66% | 58% | 60% |
| 19 days after the forecast began | 59% | 62% | 54% | 57% |
| 26 days after the forecast began | 56% | 59% | 52% | 55% |

Chances came true about as often as claimed at every range. On 119 of 2026's real forecasts, warmth still helped to the third week and rain to the second, but weeks came out warmer than usual more often than the later chances said (58% against 52% for highs in the third week), because "usual" is 2006 to 2025 and the climate has warmed since the middle of it.

**Down to luck.** The page "Next few weeks" calls a week down to luck by the same rule: from the first week that cuts the squared miss by less than 4% (or under 2% at the low end of the range over years), every later week is luck too and shows only the usual. Outside the tropics, warmth beats luck for weeks starting up to 23 days after the forecast began and rain up to 13. In the tropics it is all 38 days tested for warmth and 19 for rain. The page counts from tomorrow, so an older forecast reaches luck sooner.

**Single days, and the first week, for Australia.** These come from the European Centre's 15-day forecast (51 runs, about a day behind), because the 46-day copy is three to four days old. `build/days_past.py` reads every fourth forecast from October 2020 on, 566 in all, and `build/days_fit.py` fits a line at each place for highs and lows, and one logistic curve for rain of 1 mm or more. Every score below is from years left out of the fitting. Days are shown while the forecast cut the squared miss of both highs and lows by at least a quarter, which is ten days after it began.

| Days after the forecast began | High, typical miss | Low, typical miss | Rain chance, skill over the usual chance |
|---|---|---|---|
| Quoting the usual | 2.6 °C | 2.4 °C | 0% |
| 1 | 0.9 °C | 1.3 °C | 46% |
| 2 | 1.0 °C | 1.3 °C | 45% |
| 4 | 1.2 °C | 1.4 °C | 35% |
| 6 | 1.5 °C | 1.6 °C | 24% |
| 8 | 1.8 °C | 1.9 °C | 14% |
| 10 | 2.1 °C | 2.1 °C | 8% |

The 8 in 10 ranges held 80 to 84% of days. The first week as a whole, starting two days after the forecast began, was on the right side of usual 84% of the time for highs and 76% for rain in the south, and 79% and 72% in the tropics.

**Places a visitor adds.** They are not in `data/weeks.json`. `weeks_now.py` also writes `data/spot.gz`: maps over Australia of how far each new forecast is from what the same model usually says in that cell, at that time of year and that many days ahead (0.5 degrees for the 15-day forecast, which cost 0.03 °C on the first day against its full 0.25, and 1.5 for the 46-day one). The usual comes from `build/days_grid.py` (565 past forecasts) and `build/weeks_grid.py` (1,204). `weeks.js` reads the maps at the exact latitude and longitude, between the four nearest cells, and puts that departure on the place's own monthly numbers. `build/spot_fit.py` learns how much of it to believe from the 62 listed places.

Before v42 the page borrowed from up to three listed places nearby. `build/days_spot.py` compared the two by treating each listed place as if it had been added, scored in years left out of the fitting. Typical miss of the high:

| Days ahead | Nearest listed place | Listed place's own correction | Borrowing from around it | Read at the spot |
|---|---|---|---|---|
| 1 | within 120 km | 0.9 °C | 1.1 °C | 1.1 °C |
| 1 | 120 to 400 km | 0.9 °C | 1.5 °C | 1.1 °C |
| 1 | over 400 km | 1.0 °C | 2.2 °C | 1.1 °C |
| 5 | within 120 km | 1.3 °C | 1.4 °C | 1.4 °C |
| 5 | 120 to 400 km | 1.3 °C | 1.6 °C | 1.4 °C |
| 5 | over 400 km | 1.5 °C | 2.2 °C | 1.6 °C |

Lows and rain improved too, most where places are far apart. With both places and years left out (`spot_fit.py`), chances of rain came true about as claimed for the first week, then a little less often than claimed when high (said 82%, came 69%, on day nine). The first week was on the right side of usual 77% (tropics) and 83% (south) of the time for highs. Weeks two to four (`build/spot_weeks.py`) scored about the same as at listed places, and their chances came true as claimed.

Typed monthly highs are official averages. The page's own numbers come from airport reports every half hour or hour, which read 0.7 °C lower on average, so typed places are moved down by that before the fit and the correction puts it back. Averages typed wrongly, or from a cooler period, carry straight through.

**What it means for people.** Two pages count the season in things people plan around. `life.js` reads 60 made-up seasons for today's climate and 60 for the season ahead, half hour by half hour with humidity, wind and sun, and `lifepages.js` picks what matters at the place and writes the words.

| Count | Threshold | Source |
|---|---|---|
| Heat stress, dangerous heat | heat index in the shade of 32.2 °C, 39.4 °C | [US National Weather Service](https://www.weather.gov/ama/heatindex?) |
| Hot school days | 32.2 °C between 9 am and 3 pm on a weekday | [Goodman and others, 2018](https://www.nber.org/digest/aug18/w24639.shtml) |
| Dairy cow stress | temperature + 0.36 × dew point + 41.2, at 72, 78 and 82 | [Dairy Australia levels](https://publish.csiro.au/AN/fulltext/AN22334), [equation](https://ageconsearch.umn.edu/record/284953/files/AFBM-Vol-14-Paper-3-Henty-and-Griffith-1uj7jwl.pdf) |
| Crop heat | 35 °C (maize pollen), 30 °C where 35 is rare | [Hatfield and Prueger, 2015](https://doi.org/10.1016/j.wace.2015.08.001) |
| Frost risk | airport low of 2 °C or less | [Western Australia's agriculture department](https://www.agric.wa.gov.au/frost/science-frost-and-frequently-asked-questions?nopaging=1) |
| Spraying hours | daylight, wind 3 to 20 km/h, Delta T 2 to 8, no rain now or in the next two hours | [GRDC](https://groundcover.grdc.com.au/weeds-pests-diseases/weeds/spray-safely-to-reduce-drift-risk-this-summer) (the rain rule is ours) |
| Water a green field uses | Penman-Monteith grass reference, at sea-level pressure | [FAO 56](https://www.fao.org/4/x0490E/x0490e07.htm) |
| Snowmaking hours | wet bulb of −2 °C or less, air cooled 6.5 °C per 1,000 m | [López-Moreno and others](https://core.ac.uk/download/304691455.pdf) |

`build/life_check.js` makes the same counts from real airport reports at 125 cities, January to March 2010 to 2024, without rain. Typical miss, in days out of 90: heat stress 2.5, dangerous heat 3.7, hot nights 1.8, hot school days 1.2, cow stress 0.8 to 2.4, frost 3.1, days of 35 °C or more 3.4 (too few), days with three good spraying hours 4.8. Spraying hours were out by 26 in about 400, water use by 3 mm in 250. Against daily rain records at 66 cities, rain days were out by 1.8 and days of 10 mm by 0.8. Real seasons vary more: the made-up 8 in 10 range held only 64% of them. So each half of a range is stretched by 1.5 (2 for spraying), which held 81% overall. The range also allows for the forecast lean being out by half. This tests today's climate, not the forecast. Tropical coasts with odd humidity, such as Caracas and Bali, are the weakest.

**Error bands.** The fair range on each chance is the middle 8 of 10 results when the warming (by a quarter), the lean (by a half, plus 0.1 °C) and the usual spread (by a tenth) are nudged at random 600 times. The range on a hottest day adds the luck of having only 120 seasons to a shift of 0.4 °C. In the chart of where the uncertainty comes from, the luck of the weather and the 120 seasons are measured. The other sizes are our own estimates.

**The real record.** The history chart uses the place's nearest long daily record within 40 km, the same files as the real past weather pages, favouring one that reaches today. A season counts with 55 days of temperature and at least 14 in each month. The bar for the coming season sits halfway between the warming the model works out and what that station measured in the last ten years, plus the lean. The chance of a record-warm season comes from the same bar. It has not been tested on past years.

**Spread.** At 152 places with long records, January to March averages vary 1.03 times as much in the made-up weather as in real years. Rain totals vary only 0.77 times as much, so the report spreads them out by 1.3 (`build/season_spread.py`).

**Do the chances come true?**

- *Warming alone.* For 2016 to 2024 the model gives a 65% average chance of beating the 1991 to 2020 average at 130 of those places. It really happened 71% of the time.
- *Seasonal lean, near the equator.* In 2019 to 2026, January to March chances averaging 65% came true 72% of the time, and those averaging 74% came true 79% of the time (`build/season_check.py`, using December forecasts, each year against the others).
- *Seasonal lean, elsewhere.* Chances averaging 64% came true only 55% of the time. The whole lean was two to five times too big, depending on how the parts are weighted, so it is halved for January to March.
- *April to June.* Fair everywhere: chances averaging 64% came true 62% of the time beyond the tropics.
- *Rain, January to March.* Strong leans were rare. Outside the tropics, 55 chances averaging 63% came true 80% of the time. In the tropics, 64 chances averaging 63% came true 66% of the time. Neighbouring places share the same weather, so these are fewer independent tests than they look.

**Limits.** One forecast model, eight test years, and only one strong El Niño among them. The check of the seasonal lean used recent years as its yardstick, not 1991 to 2020. The report disappears from the page after 31 March 2027 unless it is refreshed (`build/REFRESH.md`).

## How freak was that?

The page gives the odds of an event in any one year, in the climate of 1951 to 1980, now, and in 2050 (`freak.js`; numbers from `build/freak_years.py` and `build/freak_bake.py`).

**Events.** A run of 1, 2, 3, 4, 5 or 7 days at or above a temperature, the same for nights at or below one, or a rain total over that many days.

**Why not count simulated years?** That was tried first. Against 155 long records, three-day hot spells at the 1 in 50 level came out about 4 times too rare. Most of that is measurement. Official highs come from a thermometer that catches the very peak of the day, and this model learns from airport reports every half hour or hour. On the same days at the same airports, official summer highs average 0.5 °C more. With that gap taken off, single hot days come out right, and three-day spells are still about 1.8 times too rare at 1 in 50. Real records avoid both problems.

**The curve.** The most extreme value of each year follows a generalised extreme value curve with three numbers:

- *Average*: from the place's own record, 1950 to 2025, once the warming is taken out.
- *Spread* (second L-moment): for heat and rain, half from its own record and half from others within a few hundred kilometres. For cold, 80% its own.
- *Shape*: one worldwide number for each kind and length of event. For heat and rain it is lowered by 0.03, because short records make rare events look a little too rare.

**Moving it with the climate.** Each kind of extreme has its own speed. Averaged over the world's long records, for each degree a place warmed since 1950:

| Kind | Change |
|---|---|
| Hottest day, or hot spell, of the year | about +0.8 °C |
| Coldest night, or cold spell, of the year | about +1.75 °C |
| Wettest day or days | about +5.5% for each degree the *world* warmed |

Heat and cold use the records near each place, pulled towards these averages where there are few. Hot extremes warmed fastest in western Europe and slowest in the United States. From now to 2050 the climate models take over: the hottest (or coldest) month's warming and its change in spread, on the emissions path chosen on the Future tab.

**The range** is the middle 90% of 400 tries that allow for a short record, an uncertain shape and an uncertain speed of warming (25%). It does not cover everything that could be wrong.

**Places without a long record nearby** use this model's own simulated years, moved by their usual gap from real records. They are much rougher, and the page says so.

**Test on hidden years** (`build/freak_test.py`). Curves were fitted on odd years and judged on even years, then the other way round. The table shows how often events really happened, divided by how often they should have. 1.00 is perfect. Each 4° box counts once.

| Event | 1 in 5 | 1 in 10 | 1 in 20 | 1 in 50 | 1 in 100 |
|---|---|---|---|---|---|
| Hottest day (1,681 records) | 0.99 | 0.96 | 0.96 | 0.98 | 1.03 |
| 3 hot days | 0.98 | 0.96 | 0.98 | 1.00 | 1.10 |
| 7 hot days | 0.97 | 0.93 | 0.96 | 1.06 | 1.25 |
| Coldest night (1,655) | 0.95 | 0.91 | 0.91 | 1.00 | 1.19 |
| 3 cold nights | 0.95 | 0.91 | 0.94 | 1.02 | 1.21 |
| Wettest day (1,926) | 1.07 | 1.10 | 1.13 | 1.14 | 1.10 |
| Wettest 3 days | 1.07 | 1.12 | 1.14 | 1.13 | 1.14 |

Since 1995 the coldest nights came a little less often than claimed (about 0.75 times at 1 in 20 and rarer).

**Against a published study.** For Portland's 46.7 °C in June 2021 this gives about 1 in 4,000 in that year's climate, shown as rarer than 1 in 1,000. [World Weather Attribution](https://www.worldweatherattribution.org/wp-content/uploads/NW-US-extreme-heat-2021-scientific-report-WWA.pdf) gave about 1 in 700 for the airport, with a lower bound of 1 in 70. Their fit is a separate piece of work with different choices.

**Not covered:** tropical cyclones as such, tornadoes, bursts shorter than a day, and events over a region rather than at one place.

## Expert mode

Expert mode runs the same model many times and hands over numbers (`expert.js`, and `many` and `whole` in `worker.js`).

- **Many years.** 10 to 500 separate years, made in blocks of ten. Each block has its own seed, so any one year can be remade without the rest. The climate is fixed at the chosen year for the whole run. Years can start in January, July, September or October. 29 February is left out.
- **Probability of exceedance (POE).** Years are ranked. A 10% POE is the value beaten by one simulated year in ten.
- **Degree days.** Heating: the sum of max(0, set point − day's average). Cooling: the sum of max(0, day's average − set point). The day's average can be eight three-hourly readings from 3 am to midnight, halfway between the high and low (the Bureau of Meteorology's way), or all 48 half-hours.
- **Reference years.** For any measure, the simulated year closest to the 90%, 50% or 10% POE (and 1% with 200 years or more). The typical year is stitched from 12 typical months, chosen by the Finkelstein–Schafer statistic: the average gap between a month's own distribution of daily values and that of all simulated years. Weights: high 5%, low 5%, average 10%, dew point 20%, wind 10%, sunlight 50%. The usual persistence check is left out. Joins are eased over six hours.
- **Real years.** Daily temperatures from 2010 to 2024 for 239 places (`data/real`, made by `realyears.py`). Months with gaps are scaled up. Years missing over 30 days, or half of any month, are left out.

**Check** (`degcheck.js`, 222 places with at least eight real years, 40 simulated years in the climate of the records). Typical miss at a place, with what luck alone would give:

| July-to-June year | Miss | Luck |
|---|---|---|
| Heating degree days, 18 °C | 26 (2.0%) | 20 (1.6%) |
| Cooling degree days, 18 °C | 21 (2.2%) | 17 (1.7%) |
| Hottest day | 0.4 °C | 0.3 °C |
| Coldest night | 0.5 °C | 0.2 °C |

Degree days leave out places with fewer than 50 a year. The spread of yearly totals is 7% too small for heating and 4% for cooling, once each place's warming trend is taken out of the real years. It was 12% before the year-to-year drift was widened by a tenth everywhere (`YEARLY` in `engine.js`). The 10% and 90% POE values therefore sit very slightly too close to the middle.

## Tests

The honest yardstick is how much **real odd years differ from real even years** at the same place. No model fitted to one half can be expected to beat that by much on the other. "Hidden" means the model never saw those years, or never saw that airport.

**The full test** (`retest.sh`, 24 December 2026). One run of the finished model, all parts together: 242 airports that lend no days to the library, every number taken from odd years only, 28 simulated years beside the real even years. Rain uses the 172 with a gauge nearby.

| What | Usual value | Typical miss | Real odd against even years | Miss in the worst tenth |
|---|---|---|---|---|
| Average monthly highs | 22.6 °C | 0.68 °C | 0.60 | 0.98 |
| Average monthly lows | 12.7 °C | 0.54 °C | 0.49 | 0.91 |
| Usual day, each half-hour | | 0.23 °C | 0.17 | 0.32 |
| Day-to-day spread of highs | 3.6 °C | 0.34 °C | 0.32 | 0.50 |
| Hottest 1% of days | 35.4 °C | 0.56 °C | 0.50 | 1.27 |
| Coldest 1% of nights | −1.4 °C | 0.55 °C | 0.69 | 1.69 |
| Days above 30 °C | 105 | 4.1 | 4.0 | 11.9 |
| Days above 35 °C | 30 | 2.6 | 2.1 | 9.4 |
| Nights above 20 °C | 118 | 3.7 | 2.8 | 10.7 |
| Frosts | 50 | 4.3 | 4.0 | 10.8 |
| Heatwaves a year | 2.2 | 0.64 | 0.63 | 1.63 |
| Days that cool 5 °C within an hour | 20.7 | 2.5 | 1.4 | 9.6 |
| Days that warm 5 °C within an hour | 18.5 | 2.1 | 1.4 | 7.1 |
| Rain in a year | | 6.5% | 4.7% | 17.7% |
| Rain in a month | 92 mm | 17.5 mm | 13.9 | 36.2 |
| Wet days in a month | 7.9 | 1.0 | 0.85 | 1.6 |
| Average wind | | 1.9% | 1.7% | 5.1% |
| Windiest 1% of days | | 5.5% | 2.8% | 20.0% |
| Strongest 1% of gusts | | 5.5% | 2.9% | 21.5% |
| Thunder days | 39 | 1.9 | 2.4 | 6.9 |
| Wind direction, share of the time | | 7.5% | 5.2% | 11.1% |

Some parts beat the odd-against-even mark because their numbers are pooled with neighbours or long records. The wind direction row was tested again after the correction described above was added; it was 12.7% without it. The weak spots are the strongest winds and gusts, and sudden changes, which come out about 12% too rare.

**Earlier tests of single parts**, on hidden years: once-in-20-years hot day 0.65 °C (real odd against even years 0.66), once-in-20-years cold night 1.0 °C (1.07), wettest day of the year 6% (6%).

### Future hot days

`build/hotcheck.py` asks whether warming the model gives the same number of hot days as the climate models do. The reference takes each city's real record and warms every day by the change that each of 11 CMIP6 models shows for that month and that part of the distribution, scaled to the same world warming. For 2080 to 2099 on SSP5-8.5:

| Days above | Cities | Climate models, middle | This model | Typical gap |
|---|---|---|---|---|
| 30 °C | 151 | 136 a year | 136 | 2.9 days |
| 35 °C | 155 | 90 | 89 | 2.7 days |
| 40 °C | 74 | 49 | 47 | 2.3 days |

The model's own warming comes from many of the same climate models, so this tests the method, not the climate models. As an outside check, [CSIRO and the Bureau of Meteorology](https://www.climatechangeinaustralia.gov.au/media/ccia/2.2/cms_page_media/176/CCIA_Australian_cities_1.pdf) give Perth 63 days above 35 °C (50 to 72) around 2090 on RCP8.5, and this model gives 63.

### Fine trim

Errors in today's climate carry into the future. `build/fine.js` runs every place for 180 years in three rounds and corrects what is left over in each month's average high and low (`trim.max`, `trim.min`) and in their day-to-day spread (`trim.loud`). At the 190 cities the typical miss in monthly averages fell from 0.28 to 0.15 °C, and in the yearly count of days above 35 °C from 1.7 to 1.4. Real odd and even years sit about 1.6 days either side of their average.

## What is new and what is standard

Weather generators are a mature field, more than 40 years old. Most parts here are standard tools.

**Standard**
- Generating weather from yesterday's weather plus noise goes back to Richardson (1981). In that family the noise is normal ([Wilks and Wilby's review, 1999](https://perso.univ-rennes1.fr/valerie.monbet/doc/Wilks&Wilby.pdf)).
- Picking tomorrow from real days that followed similar weather is nearest-neighbour resampling: [Rajagopalan and Lall, 1999](https://typeset.io/papers/a-k-nearest-neighbor-simulator-for-daily-precipitation-and-4bqcofkfew), and KNMI's [Rhine basin generator](https://www.knmi.nl/research/publications/rainfall-generator-for-the-rhine-basin-multi-site-generation-of-weather-variables-by-nearest-neighbour-resampling).
- Weibull wind, extreme value theory, L-moments, logistic regression and pattern scaling are all textbook methods.
- Covering the world from a few numbers is not new either. [GWGEN](https://gmd.copernicus.org/preprints/gmd-2017-42/gmd-2017-42-manuscript-version5.pdf) makes daily weather anywhere from six monthly values. [Meteonorm](https://meteonorm.meteotest.ch/assets/downloads/mn82_theory.pdf), a commercial product, has long made hourly weather for any place.

**Closest relatives**
- [Mehrotra, Westra and others, 2012](https://digital.library.adelaide.edu.au/dspace/bitstream/2440/70001/1/hdl_70001.pdf), in Australia, make daily rain for places without a gauge by borrowing from nearby stations picked for likely similarity. Its companion paper does the same within the day. That is close to the idea of this library, for rain.
- [A recent hourly generator for Germany](https://hess.copernicus.org/articles/27/3957/2023/) also mixes fitted curves with resampled days.

**Less usual here.** We have not found a published generator that combines these, though our search was short and was not a full literature review.
- One shared library of real days for the whole world, matched on *statistics* and not on location, and stored as "how unusual" so that any place can use any day.
- Whole half-hourly days borrowed together with their humidity, wind, cloud and rain.
- Leanings that tilt the odds of each borrowed day, fitted so that sudden cool changes and sudden heat come about as often as they should.
- About 400 numbers a place, small enough to run in a phone's browser, including for a file a visitor brings.

**Not cutting edge.** Current research works on weather that moves across a whole map at once ([temperature over France, 2025](https://ascmo.copernicus.org/articles/11/203/2025/)), and on deep generative models trained on huge archives ([TemperatureGAN](https://arxiv.org/pdf/2306.17248), [diffusion models guided by weather stations](https://arxiv.org/pdf/2406.16947v3.pdf)). This model does neither. We have not run it against any of the generators named here, so we can't say it is better or worse.

A fair summary is a new arrangement of well-known parts, tested with some care, and not a scientific breakthrough.

## A place from monthly temperatures alone

"Describe a place" needs only 12 average highs and 12 average lows. `helpers` in `station.js` scores every place as the typical gap in its monthly temperatures (°C), plus its distance divided by 200 km, plus a penalty for patchy records. The best four lend everything else, weighted by $1/(\text{score}+0.3)$. Then the typed months go in, the lending months are chosen as for any other place, and a 30-year practice run trims the result.

We hid everything but the monthly highs and lows of 121 airports (odd years) and compared 28 simulated years with the even years. Typical miss:

| | Highs and lows | Plus wind clues | Plus record high and low | Averages only | Odd against even |
|---|---|---|---|---|---|
| Monthly highs | 0.69 °C | 0.69 | 0.69 | 0.80 | 0.58 |
| Monthly lows | 0.58 °C | 0.60 | 0.58 | 0.77 | 0.48 |
| Days above 35 °C | 2.7 | 2.0 | 2.4 | 3.7 | 2.0 |
| Hottest day of a year | 0.74 °C | 0.66 | 0.68 | 0.82 | 0.61 |
| Coldest night of a year | 1.14 °C | 1.22 | 0.87 | 1.32 | 1.00 |
| Yearly rain | 11% | 10% | 11% | 11% | 4.8% |
| Average wind | 13% | 9% | 13% | 14% | 1.9% |
| 5 °C drops in an hour, days a year | 4.5 | 3.3 | 4.6 | 5.3 | 1.3 |

- Four places near and alike did better than the nearest one alone, or the most alike anywhere, at every distance tested.
- With every place inside 300 km taken away, yearly rain is out by 17%. Monthly highs and lows barely change, because they were typed.
- A clue picks the lowest, middle or highest third of the world's places. Each was given correctly here. With 3 in 10 wrong, wind gained almost nothing and the afternoon wind got worse, so "Not sure" is the default.
- A typed record is treated as the once-in-20-years extreme.
- A typed count of hot days stretches or shrinks the warm side of the year until that many days pass the mark, then shifts each month so its average stays as typed (`matchHotDays`). At the 121 airports, days above 35 °C went from 2.7 out to 2.0, the same as luck. The hottest day of a year did not improve in a typical place, but the worst misses got smaller. A count above about 60 says little about the hottest days, so a hotter mark works better.
- Wind direction and warming come from the nearest place.

**Twenty Australian towns.** `build/towns.py` picked 20 at random from Bureau of Meteorology stations with full daily records, 25 km or more from every place on the page (through GHCN-Daily, 1995 to 2024). Odd years gave the monthly averages, and even years were the truth. Typical miss:

| | Page | Nearest airport as it is | Odd against even |
|---|---|---|---|
| Days above 35 °C a year | 2.6 | 11.2 | 0.8 |
| Hottest day of a usual year | 1.5 °C | 2.0 | 0.8 |
| Coldest night of a usual year | 0.8 °C | 1.6 | 0.3 |
| Frosty nights a year | 1.2 | 2.0 | 0.3 |
| Yearly rain, total not typed | 23% | 26% | 2.9% |
| Yearly rain, total typed | 5.6% | | 2.9% |

Typing the number of days above 35 °C cut that miss from 2.6 to 2.1 days, and the hottest day's from 1.5 to 1.1 °C. Esperance went from 2 days to 12 (10 real, 11 typed) and its hottest day from 36.6 to about 42 °C (42.4 real). Days above 30 °C got slightly worse, 3.7 out against 2.8.

Without that clue, it does worst where the sea holds most days mild but inland air sometimes breaks through (Esperance: 2 days above 35 °C against 10 real), and on Montague Island and Cape Otway, where nights came out too cold. At Lake Victoria the highest temperature in 30 years was 53 °C, about 6 °C beyond the real record. Making the rare extremes follow the lenders more closely was tried and dropped, because it made records worse at 121 airports worldwide.

## Limits

- **Each place stands alone.** A front crossing Adelaide does not reach Melbourne the next day.
- **Sudden changes** are still too rare: across the 190 main cities, days that warm 5 °C within an hour come about 18% too seldom, and those that cool as fast 17%.
- **Highs are readings, not official maximums.** On average, official summer highs are about 0.5 °C above the highest airport report of the day (155 airports). "How freak was that?" uses official values, and the simulated weather does not.
- **Three-day hot spells are slightly mild.** The hottest one of a year is about 0.2 °C cooler than in the same airports' own reports. A worldwide fix that ties neighbouring days closer together was tested. It gained only 0.1 °C and made the hottest single day 0.1 °C too cool, so it was left out (`build/spell_gap.py`).
- **The library ends in 2024.** Truly new kinds of weather can't appear. Future days are today's days, shifted and stretched.
- **Future wind, cloud and humidity** patterns are held as they are now.
- **Hot-day counts follow the airport.** Where an official study uses another station, counts can differ a lot. Singapore is the clearest case: about 105 days above 35 °C late this century on the highest emissions, against 252 to 351 in the national study, whose baseline is already about 21 a year against fewer than one at the airport.
- **Snowfall totals** come out too high, so only days with snow are shown.
- **Airports are not cities.** Towns are often warmer at night.
- **Some rain is rough.** 671 airports have no good gauge nearby and use the ERA5 reconstruction.
- It is not a forecast, and it is not fit for safety or engineering design without independent checking.

## Where to look in the code

| Step | In `engine.js` | Fitted by |
|---|---|---|
| Similar months | `features`, `search` | `build/pack.js`, `build/air_pack.js` |
| One day to the next | `memory` | worked out in the browser |
| Picking a day | `simulate` | `build/suddenfit.js` |
| Shape of the day | `plan` | `build/dayshape.py` |
| Rare heat and cold | `bend` | `build/longtails.py`, `tailpool.py`, `tailfit.py` |
| Rain, humidity, sun | `weather` | `build/air_rain.py`, `rainpool.py` |
| Wind and gusts | `windy`, `stretch`, `gusts` | `build/weibull.py`, `gustfit.py`, `peaks.py` |
| Direction | `directions`, `bent` | `build/windbank.py`, `roses.py`, `turnmap.js` |
| Thunder | `stormy` | `build/thunderfit.py`, `stormpool.py`, `stormlevel.js` |
| Snow | `snowpack` | `build/snow.py` |
| Climate change | `changes` | `build/gmst.py`, `high.py`, `pattern.py`, `spread.py`, `cycles.py` |
| A visitor's own file, or typed monthly temperatures | `station.js` | worked out in the browser |

To run it in Node: `const E = require("./engine.js")`, then see `build/jumprun.js` for a short working example.

Full credits for data and research are in the [credits page](https://jay-stein.github.io/weather-maker/#perth/about.credits). Created by Jay Stein, built with Claude (Anthropic).

## Real past weather 

Nothing on these pages is simulated except the drawing. Each day's high, low, rain and snow depth come from a weather station in NOAA GHCN-Daily, within 40 km and 150 m of height where that is known. Where that record is thin, highs and lows come from the airport's own reports (NOAA Global Surface Summary of the Day). Readings that failed NOAA's checks are left out, except Sydney's 45.3 °C on 14 January 1939, which is a genuine record.

**Filing readings under the right day.** Sources differ over which date a reading belongs to. Highs and lows for 2010 to 2024 were compared with hourly airport reports, one day earlier and one day later. That led to these corrections:

- Highs from the UK stations in the European collection are moved one day later.
- Australian rain, read at 9 am, is moved to the day before, so a day's rain runs from 9 am to 9 am.
- Highs and rain read in the morning in the United States and Canada are moved to the day before.
- Highs reported at midnight Greenwich time in Latin America are moved to the day before.
- Lows worked out from airport reports east of 95° E are moved one day later.

NOAA's station list also has the wrong sign on the longitude of about 40 stations within a degree of Greenwich, including Heathrow, Bordeaux and Valencia. Those were put right.

**Comparisons.** “Usual” is the average high within a week of the date, over about 30 years around it at the same station. Seasons are ranked only against others at the same station with at least 85% of days recorded.

**Checks.** Sixteen well-known days were looked up through the page, such as Melbourne on 13 January 1939 (45.6 °C) and 7 February 2009 (46.4 °C), Heathrow on 19 July 2022 (40.2 °C) and Darwin on Cyclone Tracy's Christmas Day in 1974. All matched on the day.

**Limits.** Records are shown as measured. Station moves, older thermometers and growing cities affect comparisons between distant years. Day labels before 2010 follow the same rules but could not be checked against hourly reports. Rain and snow are missing at many places outside Australia, North America and Europe. A few errors will remain.
