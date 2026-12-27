{
const $ = id => document.getElementById(id), MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const NOW = Math.max(2025, Math.min(2150, new Date().getFullYear()));   // the year the page opens on
const KOPPEN = {   // code: [the usual name, what it is like, in plain words]
  Af: ["Tropical rainforest", "Hot and wet all year. No month is dry, and the seasons are hard to tell apart."],
  Am: ["Tropical monsoon", "Hot all year, with a short dry spell and then months of very heavy rain."],
  Aw: ["Tropical savanna", "Warm or hot all year, split into a wet season and a clear dry season."],
  BWh: ["Hot desert", "Very little rain, and hot for much of the year. Days bake and nights can cool quickly."],
  BWk: ["Cold desert", "Very little rain, with warm or hot summers and properly cold winters."],
  BSh: ["Hot semi-arid (hot steppe)", "Warm and mostly dry. There is more rain than in a desert, but too little for forest."],
  BSk: ["Cold semi-arid (cold steppe)", "Mostly dry, with warm summers and cold winters. There is more rain than in a desert, but too little for forest."],
  Csa: ["Hot-summer Mediterranean", "Hot, dry summers and mild, wet winters. Most of the rain comes in the cool half of the year."],
  Csb: ["Warm-summer Mediterranean", "Warm, dry summers and mild, wet winters. Most of the rain comes in the cool half of the year."],
  Csc: ["Cold-summer Mediterranean", "Short, cool, dry summers and chilly, wet winters."],
  Cwa: ["Monsoon-influenced humid subtropical", "Hot, humid, rainy summers and mild, dry winters."],
  Cwb: ["Subtropical highland", "Mild all year because of the height above the sea, with rainy summers and dry, sunny winters."],
  Cwc: ["Cold subtropical highland", "Cool all year because of the height above the sea, with dry winters."],
  Cfa: ["Humid subtropical", "Hot, sticky summers and mild to cool winters, with rain in every season."],
  Cfb: ["Temperate oceanic", "Mild summers and cool, rarely severe winters, with rain spread through the year."],
  Cfc: ["Subpolar oceanic", "Cool, short summers and long, chilly winters that the sea keeps from being severe."],
  Dsa: ["Mediterranean-influenced hot-summer continental", "Hot, dry summers and cold winters, when most of the rain or snow falls."],
  Dsb: ["Mediterranean-influenced warm-summer continental", "Warm, dry summers and cold, snowy winters."],
  Dsc: ["Dry-summer subarctic", "Short, dry summers and long, cold, snowy winters."],
  Dsd: ["Dry-summer subarctic with severe winters", "Short, dry summers and brutally cold winters."],
  Dwa: ["Monsoon-influenced hot-summer continental", "Hot, rainy summers and cold, dry winters."],
  Dwb: ["Monsoon-influenced warm-summer continental", "Warm, rainy summers and long, cold, dry winters."],
  Dwc: ["Monsoon-influenced subarctic", "Short, rainy summers and long, very cold, dry winters."],
  Dwd: ["Monsoon-influenced subarctic with severe winters", "Short, rainy summers and brutally cold, dry winters."],
  Dfa: ["Hot-summer humid continental", "Hot summers and cold, snowy winters, with rain or snow all year."],
  Dfb: ["Warm-summer humid continental", "Warm summers and long, cold, snowy winters, with rain or snow all year."],
  Dfc: ["Subarctic", "Short, cool summers and long, very cold winters."],
  Dfd: ["Subarctic with severe winters", "Short summers and brutally cold winters, among the harshest on Earth."],
  ET: ["Tundra", "Cold all year. Even the warmest month averages below 10 °C, too cold for trees."],
  EF: ["Ice cap", "Below freezing all year."]
};
const typeName = k => (KOPPEN[k] || ["Cold climate"])[0];
function letters(k) {   // what each letter of the code stands for
  const out = [{ A: "Tropical: every month averages at least 18 °C.", B: "Dry: less rain than the heat could evaporate.", C: "Temperate: the coldest month averages between 0 and 18 °C.", D: "Continental: the coldest month averages below 0 °C, but the warmest is above 10 °C.", E: "Polar: no month averages 10 °C." }[k[0]]], S = k[1], b = k[0] === "A";
  out.push(k[0] === "B" ? { W: "Desert: rain is less than half of that dry limit.", S: "Steppe: a bit more rain than a desert." }[S] : k[0] === "E" ? { T: "Tundra: at least one month averages above freezing.", F: "Ice: every month averages below freezing." }[S] : b ? { f: "No dry season: every month gets at least 60 mm.", m: "Monsoon: a short dry spell, made up for by very heavy rain.", w: "A clear dry season." }[S] : { f: "No dry season.", s: "Dry summers.", w: "Dry winters." }[S]);
  if (k[2]) out.push(k[0] === "B" ? { h: "Hot: the year averages 18 °C or more.", k: "Cold: the year averages below 18 °C." }[k[2]] : { a: "Hot summers: the warmest month averages 22 °C or more.", b: "Warm summers: no month averages 22 °C, but at least four reach 10 °C.", c: "Short, cool summers: fewer than four months reach 10 °C.", d: "Severe winters: the coldest month averages below −38 °C." }[k[2]]);
  return out.map((t, i) => [k[i], t]);
}
const kmh = 3.6;
// ramps go from the quiet end to the strong end; rain is squeezed so that light rain shows
const ramp = (...c) => t => { const x = Math.max(0, Math.min(1, t)) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(x)); return [0, 1, 2].map(k => Math.round(c[i][k] + (x - i) * (c[i + 1][k] - c[i][k]))); };
const LAYERS = {
  values: { name: "Temperature", unit: "°C", digits: 1 },
  humidity: { name: "Humidity", unit: "%", digits: 0, lo: 0, hi: 100, at: v => v / 100, paint: ramp([247, 238, 214], [122, 190, 180], [8, 74, 92]) },
  rain: { name: "Rain", unit: "mm", digits: 1, lo: 0, hi: 10, at: v => Math.sqrt(v / 10), paint: ramp([240, 243, 248], [92, 141, 214], [14, 38, 112]) },
  snow: { name: "Snow depth", unit: "cm", digits: 0, lo: 0, hi: 60, at: v => Math.sqrt(v / 60), paint: ramp([226, 222, 212], [150, 184, 226], [54, 66, 150]) },
  wind: { name: "Wind", unit: "km/h", digits: 0, lo: 0, hi: 60, by: kmh, at: v => v / 60, paint: ramp([245, 240, 249], [163, 128, 200], [58, 20, 98]) },
  feels: { name: "Feels like", unit: "°C", digits: 1 },
  gust: { name: "Gusts", unit: "km/h", digits: 0, lo: 0, hi: 100, by: kmh, at: v => v / 100, paint: ramp([245, 240, 249], [206, 120, 170], [90, 8, 50]) },
  solar: { name: "Sunshine", unit: "W/m²", digits: 0, lo: 0, hi: 1050, at: v => v / 1050, paint: ramp([24, 26, 46], [214, 132, 38], [255, 238, 168]) }
};
const pc = v => (v === 1 ? "as usual" : (v > 1 ? "+" : "−") + Math.abs(Math.round((v - 1) * 100)) + "%"), pick = (v, a, z, b) => (v === 0 ? z : (Math.abs(v) > 1 ? "much " : "") + (v < 0 ? a : b));
const DIALS = {   // slider value -> what the model gets
  warm: ["Warmer or colder", -10, 10, 0.5, 0, v => v, v => (v ? (v > 0 ? "+" : "−") + Math.abs(v) + " °C" : "as usual"), "Added to every day and night."],
  rain: ["Drier or wetter", -80, 100, 5, 0, v => 1 + v / 100, v => pc(1 + v / 100), "Picks more rainy or dry days, so warmth, cloud and humidity shift too."],
  swings: ["Steadier or wilder", -50, 60, 5, 0, v => 1 + v / 100, v => pc(1 + v / 100), "How far hot and cold spells stray from usual."],
  seasons: ["Weaker or stronger seasons", -60, 60, 5, 0, v => 1 + v / 100, v => pc(1 + v / 100), "The gap between summer and winter."],
  sun: ["Cloudier or sunnier", -2, 2, 0.5, 0, v => 2 ** v, v => pick(v, "cloudier", "as usual", "sunnier"), "Changes the sky only, not the temperature."],
  humid: ["Drier or damper air", -1.5, 1.5, 0.5, 0, v => v, v => pick(v, "drier", "as usual", "damper"), "Changes how sticky the same heat feels."],
  wind: ["Calmer or windier", -60, 100, 10, 0, v => 1 + v / 100, v => pc(1 + v / 100), "Scales every breeze and gale."],
  storm: ["Less or more thunder", -3, 3, 0.5, 0, v => v, v => pick(v, "less", "as usual", "more"), "Each step makes storm days rarer or more common. It does not add rain."]
};
// The mixer. A scene sets several dials at once, and may ask for the most extreme of 40 possible years.
const PRESETS = {
  "Heatwave year": { icon: "🔥", name: "The Heatwave Year", dials: { warm: 1.5, swings: 45 }, pick: "hot" }, "Deep freeze": { icon: "🧊", name: "The Deep Freeze", dials: { warm: -5, swings: 40 }, pick: "cold" },
  "Big wet": { icon: "🌧️", name: "The Big Wet", dials: { rain: 80, sun: -0.5, humid: 0.5 }, pick: "wet" }, "Drought": { icon: "🏜️", name: "The Long Dry", dials: { rain: -60, warm: 1, sun: 0.5 }, pick: "dry" },
  "Endless spring": { icon: "🌷", name: "Endless Spring", dials: { seasons: -60, swings: -30 } }, "Volcanic winter": { icon: "🌋", name: "Volcanic Winter", dials: { warm: -3, sun: -2, seasons: 10 } },
  "Wild ride": { icon: "🎢", name: "The Wild Ride", dials: { swings: 60, wind: 60, seasons: 30 } }, "Steam room": { icon: "♨️", name: "The Steam Room", dials: { warm: 3, humid: 1.5, rain: 25, wind: -40 } },
  "Storm season": { icon: "⛈️", name: "Storm Season", dials: { storm: 2.5, rain: 40, wind: 30, humid: 0.5 } }
};
const NUDGES = [["🌡️", "Hotter", "warm", 2], ["❄️", "Colder", "warm", -2], ["☔", "Wetter", "rain", 25], ["🌵", "Drier", "rain", -20], ["💨", "Windier", "wind", 25], ["🍃", "Calmer", "wind", -20], ["⚡", "Stormier", "storm", 1], ["☀️", "Sunnier", "sun", 1], ["☁️", "Cloudier", "sun", -1], ["🥵", "Stickier", "humid", 0.5], ["🎭", "Moodier", "swings", 20], ["😌", "Steadier", "swings", -20], ["🏔️", "Bigger seasons", "seasons", 20]];
const OCEANS = [["El Niño", "nino", 2], ["La Niña", "nino", -2], ["Positive dipole", "iod", 2], ["Negative dipole", "iod", -2], ["Strong westerlies", "nao", 2], ["Weak westerlies", "nao", -2]];
const WORDS = { warm: [["Frosty", "Icebox"], ["Scorching", "Furnace"]], rain: [["Parched", "Dust Bowl"], ["Soggy", "Soaker"]], wind: [["Becalmed", "Hush"], ["Blustery", "Gale"]], sun: [["Gloomy", "Grey Blanket"], ["Dazzling", "Sun Trap"]], humid: [["Crisp", "Dry Spell"], ["Sticky", "Sauna"]], swings: [["Steady", "Cruise"], ["Moody", "Rollercoaster"]], storm: [["Hushed", "Quiet Sky"], ["Electric", "Thunderdome"]], seasons: [["Mellow", "Endless Spring"], ["Lopsided", "Two-Faced Year"]], nino: [["La Niña", "La Niña Year"], ["El Niño", "El Niño Year"]], iod: [["Dipole", "Negative Dipole Year"], ["Dipole", "Positive Dipole Year"]], nao: [["Still", "Weak Westerlies"], ["Atlantic", "Strong Westerlies"]] };
const JUMPS = { hot: ["🔥", "Hottest moment", "values", 1, "Hottest"], cold: ["🥶", "Coldest moment", "values", -1, "Coldest"], wet: ["🌧️", "Heaviest rain", "rain", 1, "Wettest"], wind: ["🌬️", "Strongest gust", "gust", 1, "Windiest"], storm: ["⛈️", "Biggest storm", "bolt", 1, "Stormiest"], change: ["🌡️", "Sudden change", "values", 0, "Sharpest drop"] };
const dropAt = (v, i) => (i < 3 ? 0 : v[i - 3] - v[i]);   // how far it has cooled in 90 minutes
const CYCLES = {   // two ends, name, units, what it is
  nino: ["La Niña", "El Niño", "El Niño and La Niña", "A slow warming (El Niño) or cooling (La Niña) of the tropical Pacific that shifts weather around the world every few years.", "°C in the tropical Pacific"],
  iod: ["Negative dipole", "Positive dipole", "Indian Ocean dipole", "Positive means the western Indian Ocean is warmer than usual and the east cooler. It is strongest from about August to November.", "°C between the two sides of the ocean"],
  nao: ["Weak westerlies", "Strong westerlies", "North Atlantic Oscillation", "The pressure gap between the Azores and Iceland. When it is wide, Atlantic winds push mild, wet air into northern Europe. It matters most in winter.", "hPa of pressure gap"]
};
const PATHS = { ssp126: "Strong cuts", ssp245: "Middle path", high: "High", ssp585: "Very high" };
const STOPS = [[-35, 22, 28, 92], [-12, 38, 88, 180], [4, 134, 180, 226], [17, 244, 239, 228], [26, 245, 178, 104], [34, 222, 84, 40], [43, 142, 18, 32], [54, 52, 4, 16]];
function colour(t) {
  let i = 1; while (i < STOPS.length - 1 && t > STOPS[i][0]) i++;
  const a = STOPS[i - 1], b = STOPS[i], f = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
  return [1, 2, 3].map(k => Math.round(a[k] + f * (b[k] - a[k])));
}
let kind = "", tab = "home", layer = "values", view = 0, clock = 9000, playing = 0, dials = {}, cycles = {}, land = "", wanted = "";
let D, G, city, numbers, edited = false, seed = 1, last = null, stats = null, ask = 0, busy = false, timer = 0, downloads = null, libraryReady = false;
const worker = new Worker("worker.js?v=47");
const state = () => ({ city: city.key, year: +$("year").value, path: $("path").value, seed, from: +$("from").value, years: +$("years").value, dials, cycles, layer, numbers: edited ? numbers : null });

// ---- climate ----
const world = (y, path = $("path").value, which = "best") => (y < 2000 ? G[path][which][0] + Freak.worldAt(y) - Freak.worldAt(2000) : G[path][which][y - 2000]);   // the table starts in 2000; averages someone types in can be older
function baseWorld(c, path) { let s = 0, n = 0; for (let y = c.period[0]; y <= c.period[1]; y++) { s += world(y, path); n++; } return s / n; }
const growth = (c, y) => world(y) - baseWorld(c);
const dialled = () => Object.fromEntries(Object.entries(DIALS).map(([k, d]) => [k, d[5](dials[k] || 0)]));
/* The best guess for one coming year, from official outlooks. Update it when they change, and drop it once the year is over.
 * made: when the outlooks were read. world: warming since 1850-1900 without El Nino's own share, deg C: the Met Office's 1.70 for 2027, less 0.1 for each degree of El Nino.
 * nino: the tropical Pacific, January to December, deg C above the rest of the tropics. January is from the Bureau of Meteorology's latest weeks (+2.9 at the peak). To August it is
 * the middle of NOAA's chances for each season, and after that it stays where August leaves it. The Indian Ocean dipole is forecast to be near neutral, and nobody can forecast the NAO that far, so both are 0. */
const OUTLOOK = { year: 2027, unit: 1.086 };   // the rest comes from data/official.json when the page starts. unit: build/cycles.py measures El Nino in steps of 1.086 deg C
let guess = false;
/* NOAA's seasonal forecasts, place by place, January to September (data/outlook.json, build/cfs_get.py). OUTLOOK.trust is how much of a forecast to believe in each month, from a test on 2019 to 2026 (build/season_check.py):
 * near the equator, then everywhere else. What is left over follows the place's own past El Ninos. The forecasts did not help with rain, so rain follows past El Ninos alone.
 * OUTLOOK.keep is how much of the whole lean to keep. Away from the equator, January to March leans came out twice too big in a test on whole seasons, so they are halved.
 * SINCE is the usual warming from the middle of the forecasts' own average years to 2027, deg C of world warming, taken off because the page adds warming itself. */
const SINCE = 0.11;
/* Near the equator the European Centre's SEAS5 runs share the work with NOAA's, for the season they were tested on (build/seas5_check.py, OUTLOOK.europe): its months, its share of the temperature lean, its share of the rain lean, and how much to stretch that rain lean.
 * Together they beat NOAA alone in 7 of 8 years for temperature, and past El Ninos alone over 45 years for rain. Elsewhere they did not help, so nothing changes there. data/europe.json: three monthly leans (deg C / 100), then rain (%).
 * In Australia five things share the January to March temperature lean equally: NOAA, Europe, the Bureau of Meteorology, the UK Met Office and past El Ninos (build/c3s_check.py). Chances made that way came true at least as often as claimed over 24 years, so the lean is not halved there. data/australia.json: three monthly leans from each of Europe, the Bureau and the UK. */
let seasonal = null, europe = {}, aussie = {}, seasonalReady = null;
const loadSeasonal = () => (seasonalReady ||= Promise.all(["../data/outlook.json?v=47", "../data/europe.json?v=47", "../data/australia.json?v=47"].map(u => fetch(u).then(r => r.json()).catch(() => ({})))).then(j => { [seasonal, europe, aussie] = j; }));
function leans() {   // how far the outlooks push each month's temperature here, deg C
  const c = city.cycles && city.cycles.nino, past = OUTLOOK.nino.map((v, m) => (c ? v / OUTLOOK.unit * (c.max[m] + c.min[m]) / 2 : 0)), ready = seasonal || {}, id = ready[city.key] ? city.key : (D.cities.concat(AIR).reduce((a, p) => (kmBetween(p, city) < kmBetween(a, city) ? p : a))).key, f = ready[id], E = OUTLOOK.europe, e = E && europe[id], A = OUTLOOK.australia, home = A && f && aussie[id];
  const edge = Math.max(0, Math.min(1, (Math.abs(city.lat) - 20) / 7)), months = past.map((p, m) => { const at = k => OUTLOOK[k].near[m] * (1 - edge) + OUTLOOK[k].far[m] * edge, k = e ? E.months.indexOf(m) : -1, extra = SINCE * (city.warm.max[m] + city.warm.min[m]) / 2, five = home ? A.months.indexOf(m) : -1; if (five >= 0) return A.keep * (p + (f[m] / 100 - extra) + home.reduce((s, q) => s + q[five] / 100 - extra, 0)) / (2 + home.length) - p; const w = f && f[m] != null ? k < 0 ? at("trust") : at("trust") * edge + E.share * (1 - edge) : 0; const lean = p + (w ? w * (f[m] / 100 - extra - p) : 0) + (k < 0 ? 0 : E.share * (1 - edge) * (e[k] / 100 - extra - p)); return lean * at("keep") - p; });
  const drops = OUTLOOK.nino.map((v, m) => (c ? v / OUTLOOK.unit * c.rain[m] : 0)), rain = drops.map((r, m) => (e && E.months.includes(m) ? r + (1 - edge) * (E.stretch * (r + E.rain * (e[3] / 100 - r)) - r) : r));
  return { months, total: past.map((p, m) => p + months[m]), rain, wet: rain.map((r, m) => r - drops[m]) };
}
const changed = y => (guess ? Engine.changes(city, numbers, OUTLOOK.world - baseWorld(city, "ssp245"), { months: leans().months, wet: leans().wet }, { nino: OUTLOOK.nino.map(v => v / OUTLOOK.unit) }) : Engine.changes(city, numbers, growth(city, y), dialled(), cycles));
const tweaked = () => guess || Object.keys(DIALS).some(k => dials[k]) || Object.keys(CYCLES).some(k => cycles[k]);
function range(c, y) {   // city warming since this year, with world and local uncertainty combined
  const g = world(y) - world(NOW), lo = world(y, undefined, "low") - world(NOW, undefined, "low"), hi = world(y, undefined, "high") - world(NOW, undefined, "high"), w = c.warm, mid = g * w.mean;
  return [mid, mid - Math.hypot((g - lo) * w.mean, g * (w.mean - w.lo)), mid + Math.hypot((hi - g) * w.mean, g * (w.hi - w.mean))];
}

// ---- asking the model ----
let waiting = false;   // a change has been made that the model has not been asked about yet
function request(wait = 0) { waiting = true; clearTimeout(timer); timer = setTimeout(send, wait); }
const onReport = () => tab === "future" && page === "season";
function send() {
  if (!libraryReady || !city) return;
  if (guess && !seasonal) { loadSeasonal().then(send); return; }
  if (busy) { timer = setTimeout(send, 60); return; }
  if (onReport() && season.key && !season.report) return;   // the report goes first, and asks again when it is done
  busy = true; waiting = false; const y = +$("year").value; if (document.activeElement !== $("seed")) $("seed").value = seed; address();
  $("msg").textContent = onReport() ? "" : "Simulating…";
  worker.postMessage({ type: "run", id: ++ask, key: city.key, numbers, trim: edited ? null : city.trim, year: y, years: +$("years").value, seed, change: changed(y), today: Engine.changes(city, numbers, growth(city, NOW)) });
}
const KINDS = { "": "Any year", hot: "Hot year", cold: "Cold year", wet: "Wet year", dry: "Dry year" };
let picked = "";
function unusual(k) {   // ask for the hottest (or coldest, wettest, driest) of 40 possible years
  waiting = true;
  if (!libraryReady || !city) return; if (guess && !seasonal) { loadSeasonal().then(() => unusual(k)); return; } if (busy) { setTimeout(unusual, 60, k); return; }
  busy = true; $("msg").textContent = "Making 40 possible years to find one…"; const y = +$("year").value;
  picked = JSON.stringify([dials, cycles, y, city.key, guess]);
  worker.postMessage({ type: "rank", kind: k, key: city.key, numbers, trim: edited ? null : city.trim, year: y, change: changed(y) });
}
function drawKinds() { $("kinds").innerHTML = Object.entries(KINDS).map(([k, n]) => `<button data-k="${k}" aria-pressed="${k === kind}">${n}</button>`).join(""); }
/* Three or more days in a row among the year's hottest 5% (or nights among its coldest 5%), in this year's climate. */
function spells() {
  const v = part("values"), n = daysIn(view), out = { hot: [], cold: [] };
  for (const [name, better, edge] of [["hot", 1, stats.now.hotEdge], ["cold", -1, stats.now.coldEdge]]) {
    let run = 0, best = -99;
    for (let d = 0; d <= n; d++) {
      let x = -99; if (d < n) for (let h = d * 48; h < d * 48 + 48; h++) x = Math.max(x, better * v[h]);
      if (d < n && x > better * edge) { run++; best = Math.max(best, x); }
      else { if (run >= 3) out[name].push([d - run, run, better * best]); run = 0; best = -99; }
    }
  }
  return out;
}
function drawSpells() {
  if (!last || !stats) return; const S = spells(), say = (list, one, many, word) => { if (!list.length) return `It has no ${many}. `; const top = list.slice().sort((a, b) => b[1] - a[1] || Math.abs(b[2]) - Math.abs(a[2]))[0]; return `It has ${list.length === 1 ? "one " + one : list.length + " " + many}${list.length === 1 ? ": " : ". The longest is "}${top[1]} days from ${dateOf(top[0])}, ${word} ${top[2].toFixed(0)} °C. `; };
  $("spells").textContent = (kind ? `This is the ${{ hot: "hottest", cold: "coldest", wet: "wettest", dry: "driest" }[kind]} of 40 possible years. ` : "") + say(S.hot, "heatwave", "heatwaves", "reaching") + say(S.cold, "cold wave", "cold waves", "down to");
  $("spellnote").textContent = `A heatwave here means three or more days in a row above ${stats.now.hotEdge.toFixed(0)} °C, the mark that only 1 day in 20 passes in ${city.name} now. A cold wave is three or more nights below ${stats.now.coldEdge.toFixed(0)} °C.`;
  const w = 100 / daysIn(view); $("waves").innerHTML = ["hot", "cold"].flatMap(k => S[k].map(q => `<i class="${k}" style="left:${q[0] * w}%;width:${q[1] * w}%"></i>`)).join("");
}
worker.onmessage = e => {
  const m = e.data; if (expert && expert.hear(m)) return;
  if (m.type !== "made" && m.key && m.key !== city.key) { if (m.type !== "progress" && m.type !== "future") busy = false; return; }
  if (m.type === "progress") $("msg").textContent = `Fetching the real days ${city.name} borrows from… ${Math.round(100 * m.share)}%`;
  else if (m.type === "loaded") { libraryReady = true; send(); if (isExpert(tab)) expert.open(tab); }
  else if (m.type === "making") { const t = making && making.told ? "te" : "st"; $(t + "note").textContent = m.text; $(t + "bar").value = m.share; }
  else if (m.type === "made") (m.described ? madeTold(m) : madeStation(m)).catch(e => { $(m.described ? "tenote" : "stnote").textContent = e.message; });
  else if (m.type === "unmade") { const t = making && making.told ? "te" : "st"; endMaking(); $(t + "note").textContent = m.message; }
  else if (m.type === "year") { last = m; if (!m.gust) m.gust = m.wind; if (!m.thunder) m.thunder = new Float32Array(m.wind.length);
    m.feels = m.values.map((v, i) => Engine.feels(v, m.humidity[i], m.wind[i])); m.bolt = m.thunder.map((v, i) => v * (1 + m.rain[i])); starts(); view = Math.min(view, m.years - 1); drawWhich(); drawLayers(); clock = Math.min(clock, daysIn(view) * 48 - 1); $("clock").max = daysIn(view) * 48 - 1; drawKinds(); if (stats && stats.key === m.key) { drawSpells(); drawCompare(); } drawStrip(); drawClose(); drawSky(); drawPair(); drawJumps(); drawDemo(); if (tab === "climate") drawDay(); }
  else if (m.type === "stats") { busy = false; stats = m; $("msg").textContent = ""; drawFigs(); drawSpells(); drawCompare(); drawRecord(); }
  else if (m.type === "future") gotFuture(m);
  else if (m.type === "season") gotSeason(m);
  else if (m.type === "rank") { busy = false; if (picked === JSON.stringify([dials, cycles, +$("year").value, city.key, guess])) { seed = m.seed; kind = m.kind; } request(); }
  else if (m.type === "error") { busy = false; fwant = null; $("msg").textContent = "Something went wrong: " + m.message; }
};
worker.onerror = e => { $("msg").textContent = "The model could not start. If you opened this file directly, run it from a web server instead."; };

// ---- charts ----
const NS = "http://www.w3.org/2000/svg";
function frame(svg, x0, x1, y0, y1, o = {}) {
  const w = svg.clientWidth || 600, h = +svg.getAttribute("height"), L = o.left ?? 34, R = o.right ?? 10, T = 14, B = 26;
  const X = v => L + (v - x0) / (x1 - x0) * (w - L - R), Y = v => T + (y1 - v) / (y1 - y0) * (h - T - B);
  const step = o.step || [0.5, 1, 2, 5, 10, 20, 50, 100, 200].find(s => (y1 - y0) / s <= 6) || 500; let s = "";
  for (let v = Math.ceil(y0 / step) * step; v <= y1 + 1e-9; v += step) s += `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${Y(v) + 5}" text-anchor="end">${+v.toFixed(1)}</text>`;
  return { X, Y, w, h, s, base: h - 6 };
}
const line = (pts, c, w = 2, extra = "") => `<polyline points="${pts.map(p => p.map(v => v.toFixed(1)).join()).join(" ")}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" ${extra}/>`;

let first = [0];                                  // the day each simulated year starts on
function starts() { first = [0]; for (let y = 0; y < last.years; y++) first.push(first[y] + Math.round((Date.UTC(last.year + y + 1, 0, 1) - Date.UTC(last.year + y, 0, 1)) / 864e5)); }
const daysIn = v => first[v + 1] - first[v];
const part = (k, a = 0, n = daysIn(view)) => last[k].subarray((first[view] + a) * 48, (first[view] + a + n) * 48);
function drawWhich() {
  $("which").innerHTML = last.years < 2 ? "" : Array.from({ length: last.years }, (_, i) => `<button data-v="${i}" aria-pressed="${i === view}">${last.year + i}</button>`).join("");
}
/* The chosen variable gets the big chart, right under the slider. */
function leadChart() {
  const all = [...document.querySelectorAll(".chart")], top = all.find(c => c.dataset.k === (layer === "gust" ? "wind" : layer)) || all.find(c => c.dataset.k === "values"); if ($("lead").contains(top) && top.dataset.sized) return; top.dataset.sized = 1;
  const order = ["values", "rain", "humidity", "solar", "wind"]; all.sort((a, b) => order.indexOf(a.dataset.k) - order.indexOf(b.dataset.k)).forEach(c => { (c === top ? $("lead") : $("rest")).append(c); c.querySelector("svg").setAttribute("height", c === top ? (innerWidth < 600 ? 205 : 240) : 130); }); if (last) drawClose();
}
function drawLayers() { const white = last && last.snow.some(v => v > 1); if (layer === "snow" && !white) layer = "values"; $("layers").innerHTML = ["values", "feels", "rain", "wind", "gust", "humidity", "solar", "snow"].map(k => [k, LAYERS[k]]).filter(([k]) => k !== "snow" || white).map(([k, l]) => `<button data-k="${k}" aria-pressed="${k === layer}">${l.name}</button>`).join(""); leadChart(); }
function drawStrip() {
  const c = $("strip"), g = c.getContext("2d"), n = daysIn(view), v = part(layer), L = LAYERS[layer]; c.width = n; c.height = 48;
  let lo = L.lo, hi = L.hi; if (!L.paint) { lo = 99; hi = -99; for (const x of v) { if (x < lo) lo = x; if (x > hi) hi = x; } lo = Math.floor(lo); hi = Math.ceil(hi); }
  const paint = L.paint ? x => L.paint(L.at(x * (L.by || 1))) : colour, im = g.createImageData(n, 48);
  for (let d = 0; d < n; d++) for (let h = 0; h < 48; h++) { const [r, gg, b] = paint(v[d * 48 + h]), i = 4 * (h * n + d); im.data[i] = r; im.data[i + 1] = gg; im.data[i + 2] = b; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); c.style.imageRendering = "pixelated";
  $("k0").textContent = lo + " " + L.unit; $("k1").textContent = hi + (L.paint && layer !== "humidity" ? "+ " : " ") + L.unit;
  $("ramp").style.background = "linear-gradient(90deg," + Array.from({ length: 16 }, (_, i) => `rgb(${paint((lo + (hi - lo) * i / 15) / (L.by || 1))})`).join() + ")";
  moveMark();
}
function moveMark() { const w = $("strip").clientWidth; $("mark").style.left = clock / (daysIn(view) * 48) * w + "px"; }
const dateOf = d => { const t = new Date(Date.UTC(last.year + view, 0, 1) + d * 864e5); return t.getUTCDate() + " " + MON[t.getUTCMonth()]; };
const hourOf = h => `${String(h >> 1).padStart(2, "0")}:${h % 2 ? "30" : "00"}`;
function drawClose() {
  const from = Math.min(+$("from").value, daysIn(view) - 14), a = part("values", from, 14), b = part("now", from, 14), every = innerWidth < 600 ? 4 : 2;
  let lo = 99, hi = -99; for (const s of [a, b, part("feels", from, 14)]) for (const v of s) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const ends = f => { let s = ""; for (let d = 0; d < 14; d += every) s += `<text x="${f.X(d)}" y="${f.base}">${dateOf(from + d)}</text>`; return s; };
  const f = frame($("close"), 0, 14, Math.floor(lo - 1), Math.ceil(hi + 1)), pts = (f, s) => Array.from(s, (v, i) => [f.X((i + .5) / 48), f.Y(v)]);
  $("close").innerHTML = f.s + ends(f) + (last.year > NOW || tweaked() ? line(pts(f, b), "var(--cool)", 1.5) : "") + line(pts(f, part("feels", from, 14)), "var(--soft)", 1.4, 'stroke-dasharray="3 3"') + line(pts(f, a), "var(--hot)", 2);
  const sums = Array.from({ length: 112 }, (_, i) => part("rain", from, 14).subarray(i * 6, i * 6 + 6).reduce((x, y) => x + y, 0)), top = Math.max(5, ...sums), r = frame($("c-rain"), 0, 14, 0, top * 1.05), w = (r.w - 44) / 112;
  $("c-rain").innerHTML = r.s + ends(r) + sums.map((v, i) => v > .05 ? `<rect x="${r.X(i / 8)}" width="${Math.max(1.5, w - 1)}" y="${r.Y(v)}" height="${r.Y(0) - r.Y(v)}" fill="var(--cool)"/>` : "").join("");
  const q = frame($("c-humidity"), 0, 14, 0, 100, { step: 50 }); $("c-humidity").innerHTML = q.s + ends(q) + line(pts(q, part("humidity", from, 14)), "var(--cool)", 1.8);
  const u = frame($("c-solar"), 0, 14, 0, 1100, { step: 500, left: 42 }), sp = pts(u, part("solar", from, 14)); $("c-solar").innerHTML = u.s + ends(u) + `<polygon points="${u.X(0)},${u.Y(0)} ${sp.map(p => p.map(v => v.toFixed(1)).join()).join(" ")} ${u.X(14)},${u.Y(0)}" fill="var(--hot)" opacity=".5"/>`;
  const wv = part("wind", from, 14).map(v => v * kmh), gv = part("gust", from, 14).map(v => v * kmh), z = frame($("c-wind"), 0, 14, 0, Math.max(30, ...gv) * 1.22), dir = last.direction ? part("direction", from, 14) : null, gap = innerWidth < 600 ? 24 : 12;
  $("c-wind").innerHTML = z.s + ends(z) + line(pts(z, gv), "var(--hot)", 1.1) + line(pts(z, wv), "var(--soft)", 1.8) + (dir ? Array.from({ length: 336 / gap * 2 }, (_, i) => { const q = Math.min(671, i * gap + gap / 2); return `<g transform="translate(${z.X(q / 48)} 12) rotate(${dir[q] + 180})"><path d="M0-8L5 6L0 3L-5 6Z" fill="var(--ink)"/></g>`; }).join("") : "");
  const th = part("thunder", from, 14); $("c-rain").insertAdjacentHTML("beforeend", Array.from({ length: 112 }, (_, i) => (th.subarray(i * 6, i * 6 + 6).some(v => v) ? `<text x="${r.X((i + .5) / 8)}" y="12" text-anchor="middle" style="font-size:12px">⚡</text>` : "")).join(""));
  $("closenote").hidden = !(last.year > NOW || tweaked()); $("closerhead").textContent = `A closer look: ${dateOf(from)} to ${dateOf(from + 13)}`; drawFortnight(from); const n = daysIn(view); $("win").style.left = from / n * 100 + "%"; $("win").style.width = 1400 / n + "%";
}

// ---- what the charts say, in words ----
const sign = (v, d = 1) => (Math.abs(v) < 0.5 / 10 ** d ? 0 : v).toFixed(d).replace("-", "−");
const monthOn = d => new Date(Date.UTC(last.year + view, 0, 1) + d * 864e5).getUTCMonth(), dayOf = i => Math.floor(i / 48), topAt = v => { let a = 0; for (let i = 1; i < v.length; i++) if (v[i] > v[a]) a = i; return a; };
const apart = (v, warm = "warmer", cool = "cooler") => `${Math.abs(v).toFixed(1)} °C ${v > 0 ? warm : cool}`;
function dailies() { const v = part("values"), r = part("rain"), n = daysIn(view), hi = new Float32Array(n).fill(-99), lo = new Float32Array(n).fill(99), wet = new Float32Array(n); for (let i = 0; i < n * 48; i++) { const d = dayOf(i); if (v[i] > hi[d]) hi[d] = v[i]; if (v[i] < lo[d]) lo[d] = v[i]; wet[d] += r[i]; } return { n, hi, lo, wet }; }
/* This year's months beside the usual ones. Usual is 20 simulated years of today's climate, the same as in the figures below. */
function monthly(D) {
  const M = Array.from({ length: 12 }, () => ({ n: 0, t: 0, rain: 0 })), U = stats.now; for (let d = 0; d < D.n; d++) { const m = M[monthOn(d)]; m.n++; m.t += (D.hi[d] + D.lo[d]) / 2; m.rain += D.wet[d]; }
  return M.map((m, i) => ({ gap: m.t / m.n - (U.max[i] + U.min[i]) / 2, rain: m.rain, usual: U.rainMonth[i] }));
}
function drawStandout() {
  if (!last || !stats || stats.key !== city.key) return; const D = dailies(), M = monthly(D), U = stats.now, S = spells(), sum = v => v.reduce((a, b) => a + b, 0), gap = sum(M.map(m => m.gap)) / 12, rain = sum(D.wet), usual = sum(U.rainMonth), off = usual > 5 ? Math.round(100 * (rain / usual - 1)) : 0, out = [];
  const say = (text, day) => out.push(`<li><span>${text}</span>${day === undefined ? "" : `<button class="linky" data-day="${day}" aria-label="Show ${dateOf(day)}">Show me</button>`}</li>`);
  if (kind) say(`This is the <b>${{ hot: "hottest", cold: "coldest", wet: "wettest", dry: "driest" }[kind]}</b> of 40 possible years.`);
  say(`Overall it is <b>${Math.abs(gap) < 0.15 ? "about as warm as usual" : apart(gap) + " than usual"}</b>, with <b>${Math.round(rain).toLocaleString("en-AU")} mm of rain</b>${usual > 5 ? `, ${Math.abs(off) < 5 ? "close to a usual year" : Math.abs(off) + "% " + (off > 0 ? "more" : "less") + " than usual"}` : ""}.`);
  const odd = M.reduce((a, m, i) => (Math.abs(m.gap - gap) > Math.abs(M[a].gap - gap) ? i : a), 0), first = Array.from({ length: D.n }, (_, d) => d).find(d => monthOn(d) === odd);
  if (Math.abs(M[odd].gap) >= 1) say(`<b>${LONGMON[odd]}</b> is the odd one out, ${apart(M[odd].gap)} than usual.`, first + 8);
  const run = S.hot.slice().sort((a, b) => b[1] - a[1] || b[2] - a[2])[0], chill = S.cold.slice().sort((a, b) => b[1] - a[1] || a[2] - b[2])[0], top = topAt(part("values"));
  if (run) say(`${S.hot.length === 1 ? "One heatwave" : S.hot.length + " heatwaves. The longest"} lasts <b>${run[1]} days</b> and reaches ${sign(run[2], 0)} °C.`, run[0]); else say(`No heatwaves. The hottest day reaches <b>${sign(part("values")[top], 0)} °C</b>.`, dayOf(top));
  if (chill) say(`${S.cold.length === 1 ? "One cold spell" : S.cold.length + " cold spells. The longest"} lasts <b>${chill[1]} nights</b> and drops to ${sign(chill[2], 0)} °C.`, chill[0]);
  const wet = topAt(D.wet); let dry = 0, long = 0, end = 0; for (let d = 0; d < D.n; d++) { dry = D.wet[d] < 0.2 ? dry + 1 : 0; if (dry > long) { long = dry; end = d; } }
  if (D.wet[wet] >= 5) say(`The wettest day brings <b>${Math.round(D.wet[wet])} mm</b>${rain > 20 && D.wet[wet] / rain >= 0.08 ? `, or ${Math.round(100 * D.wet[wet] / rain)}% of the year’s rain` : ""}.`, wet);
  if (long >= 14) say(`The longest dry stretch is <b>${long} days</b>, up to ${dateOf(end)}.`, Math.max(0, end - 6));
  const drop = peakOf("change"), fell = dropAt(part("values"), drop); if (fell >= 7) say(`On ${dateOf(dayOf(drop))} it cools by <b>${Math.round(fell)} °C in 90 minutes</b>.`, dayOf(drop));
  $("standout").innerHTML = out.join("");
}
function drawCompare() {
  if (tab !== "weather" || !last || !stats || stats.key !== city.key) return; drawStandout(); const M = monthly(dailies()), W = M.map(m => m.gap), big = Math.max(1.5, ...W.map(Math.abs)) * 1.15, name = f => (_, m) => `<text x="${f.X(m + 0.5)}" y="${f.base}" text-anchor="middle">${f.w < 480 ? MON[m][0] : MON[m]}</text>`;
  const f = frame($("apart"), 0, 12, -big, big, { left: 40 }), w = (f.X(1) - f.X(0)) * 0.62;
  $("apart").innerHTML = f.s + W.map((v, m) => `<rect x="${f.X(m + 0.5) - w / 2}" width="${w}" y="${f.Y(Math.max(0, v))}" height="${Math.max(1, Math.abs(f.Y(v) - f.Y(0)))}" fill="var(--${v > 0 ? "hot" : "cool"})"><title>${LONGMON[m]}: ${apart(v)} than usual</title></rect>`).join("") + `<line x1="${f.X(0)}" x2="${f.X(12)}" y1="${f.Y(0)}" y2="${f.Y(0)}" stroke="var(--ink)"/>` + MON.map(name(f)).join("");
  const by = W.map((v, m) => [v, m]).sort((a, b) => b[0] - a[0]), up = W.filter(v => v >= 0.5).length, down = W.filter(v => v <= -0.5).length, [a, b] = [by[0], by[11]], close = up + down < 3;
  $("apartsay").textContent = `${close ? "Most months are close to usual." : `${up} month${up === 1 ? " is" : "s are"} at least half a degree warmer than usual, and ${down} ${down === 1 ? "is" : "are"} cooler by as much.`} ${a[0] >= 0.5 ? `${LONGMON[a[1]]} is furthest above, ${apart(a[0])}. ` : ""}${b[0] <= -0.5 ? `${LONGMON[b[1]]} is furthest below, ${apart(b[0])}.` : ""}`;
  const r = frame($("wetter"), 0, 12, 0, Math.max(10, ...M.flatMap(m => [m.rain, m.usual])) * 1.08, { left: 40 }), q = (r.X(1) - r.X(0)) * 0.36, bar = (m, x, v, c) => `<rect x="${r.X(m + 0.5) + x}" width="${q}" y="${r.Y(v)}" height="${r.Y(0) - r.Y(v)}" fill="${c}"/>`;
  $("wetter").innerHTML = r.s + M.map((m, i) => bar(i, -q - 1, m.usual, "var(--soft)") + bar(i, 1, m.rain, "var(--cool)")).join("") + MON.map(name(r)).join("");
  const R = M.map((m, i) => [m.rain - m.usual, i]).sort((x, y) => y[0] - x[0]), more = R[0], less = R[11], mm = v => Math.round(Math.abs(v)) + " mm"; $("wetsay").textContent = [more[0] >= 5 ? `${LONGMON[more[1]]} is the biggest surprise on the wet side, with ${mm(more[0])} more than usual.` : "", less[0] <= -5 ? `${LONGMON[less[1]]} falls shortest, with ${mm(less[0])} less.` : ""].filter(Boolean).join(" ") || "Every month’s rain is close to usual.";
}
/* The two weeks on show, in a sentence for each chart. */
function drawFortnight(from) {
  const v = part("values", from, 14), r = part("rain", from, 14), h = part("humidity", from, 14), s = part("solar", from, 14), g = part("gust", from, 14), days = Array.from({ length: 14 }, (_, d) => d), on = d => dateOf(from + d), H = days.map(d => Math.max(...v.subarray(d * 48, d * 48 + 48))), L = days.map(d => Math.min(...v.subarray(d * 48, d * 48 + 48))), W = days.map(d => r.subarray(d * 48, d * 48 + 48).reduce((a, b) => a + b, 0)), E = days.map(d => s.subarray(d * 48, d * 48 + 48).reduce((a, b) => a + b, 0) / 2000);
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length, rain = W.reduce((a, b) => a + b, 0), wet = W.filter(x => x >= 0.2).length, best = topAt(W), hot = topAt(H), cold = topAt(L.map(x => -x)), gust = topAt(g), sun = topAt(E), dull = topAt(E.map(x => -x)), at = q => mean(days.map(d => h[d * 48 + q])), way = last.direction ? ` from the ${fromWhere(part("direction", from, 14)[gust])}` : "";
  /* Usual for these dates slides from the middle of one month to the middle of the next. */
  let usual = null; if (stats && stats.key === city.key) { const U = stats.now, mid = i => (U.max[(i + 12) % 12] + U.min[(i + 12) % 12]) / 2; usual = mean(days.map(d => { const x = (from + d) / daysIn(view) * 12 - 0.5, i = Math.floor(x); return mid(i) + (x - i) * (mid(i + 1) - mid(i)); })); }
  const gap = usual === null ? 0 : (mean(H) + mean(L)) / 2 - usual; $("fortnight").textContent = `${usual === null ? "" : Math.abs(gap) < 0.5 ? "About as warm as usual for these dates. " : `${apart(gap).replace(/^./, c => c.toUpperCase())} than usual for these dates. `}Days average ${sign(mean(H), 0)} °C and nights ${sign(mean(L), 0)} °C, ${rain < 0.5 ? "and it stays dry" : `with ${rain < 1.5 ? "about 1" : Math.round(rain)} mm of rain over ${wet} day${wet === 1 ? "" : "s"}`}.`;
  const bolt = part("thunder", from, 14).some(x => x);
  $("say-values").textContent = `Hottest on ${on(hot)}, at ${sign(H[hot], 0)} °C. Coolest on ${on(cold)}, at ${sign(L[cold], 0)} °C. Dashes show what it feels like, which depends on wind and damp air.`;
  $("say-rain").textContent = rain < 0.5 ? "Hardly any rain in these two weeks." : `${W[best] > rain * 0.5 && wet > 1 ? `More than half falls on ${on(best)}, ` : `The wettest day is ${on(best)}, `}with ${W[best] < 1.5 ? "about 1" : Math.round(W[best])} mm.${bolt ? " ⚡ marks thunder." : ""}`;
  $("say-humidity").textContent = `About ${Math.round(at(12))}% at 6 am and ${Math.round(at(30))}% at 3 pm. ${at(12) > at(30) + 5 ? "Air feels dampest when it is coolest, so it falls as the day warms." : "It changes little through the day."}`;
  $("say-solar").textContent = `Each hump is one day. ${on(sun)} is the sunniest${E[dull] < E[sun] * 0.6 ? `, and cloud makes ${on(dull)} the dullest` : ", and no day is much cloudier than the rest"}.`;
  $("say-wind").textContent = `The strongest gust is ${Math.round(g[gust] * kmh)} km/h on ${on(dayOf(gust))}${way}. Red is gusts and grey is steady wind. Arrows point where it blows to.`;
}

// ---- the sky ----
const mix = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f)), rgb = (c, a = 1) => `rgba(${c.join()},${a})`;
const PUFFS = Array.from({ length: 26 }, (_, i) => ({ x: (i * 0.618) % 1, y: 0.08 + 0.42 * ((i * 0.7549) % 1), r: 0.6 + 0.7 * ((i * 0.73) % 1), at: (i + 0.5) / 26 }));
const TOWERS = Array.from({ length: 46 }, (_, i) => ({ h: 0.05 + 0.17 * ((i * 0.618 * 7) % 1) * (0.5 + 0.5 * Math.sin(i * 0.29) ** 2), w: 0.7 + 0.5 * ((i * 0.41) % 1) }));
let drift = 0;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;   // no flashes for people who ask for less movement
const POINTS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"], fromWhere = d => POINTS[Math.round(d / 45) % 8];
function drawSky() {
  const c = $("sky"), dpr = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (!last || !w) return;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const i = Math.floor(clock), f = clock - i, end = daysIn(view) * 48 - 1, val = k => { const v = part(k); return v[i] * (1 - f) + v[Math.min(end, i + 1)] * f; };
  const day = Math.floor(clock / 48), time = clock / 2 - day * 24, sun = time - numbers.noon + 12, dec = -0.4091 * Math.cos(2 * Math.PI * (day + 11) / 365.25), la = numbers.lat * Math.PI / 180;
  const up = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos((sun - 12) / 12 * Math.PI)) * 180 / Math.PI;
  const bang = part("thunder")[i] > 0, cloud = bang ? 1 : val("cloud"), rain = val("rain"), wind = val("wind"), t = val("values"), rh = val("humidity");
  const light = Math.max(0, Math.min(1, (up + 8) / 20)) * (bang ? 0.55 : 1), glow = Math.max(0, 1 - Math.abs(up - 1) / 9), ground = h * 0.93;
  const top = mix(mix([9, 12, 32], [52, 120, 198], light), mix([20, 22, 30], [128, 136, 148], light), cloud * 0.85), low = mix(mix(mix([24, 28, 58], [176, 212, 238], light), [240, 138, 74], glow * 0.8), mix([32, 34, 44], [178, 184, 192], light), cloud * 0.85);
  const sky = g.createLinearGradient(0, 0, 0, ground); sky.addColorStop(0, rgb(top)); sky.addColorStop(1, rgb(low)); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  if (light < 0.5) for (let k = 0; k < 90; k++) { g.fillStyle = rgb([255, 255, 255], (0.5 - light) * 1.6 * (1 - cloud) * (0.4 + 0.6 * ((k * 0.37) % 1))); g.fillRect((k * 0.618 % 1) * w, (k * 0.283 % 1) * h * 0.7, 1.6, 1.6); }
  // the sun crosses from left to right; its height on the page is its real height in the sky
  const sx = w * (0.5 + (sun - 12) / 17), sy = ground - Math.max(-0.2, up / 90) * ground * 0.92;
  if (up > -3 && !bang) { const halo = g.createRadialGradient(sx, sy, 4, sx, sy, 110); halo.addColorStop(0, rgb([255, 240, 190], 0.85 * (1 - cloud * 0.8))); halo.addColorStop(1, rgb([255, 240, 190], 0)); g.fillStyle = halo; g.fillRect(sx - 110, sy - 110, 220, 220); g.fillStyle = rgb(mix([255, 176, 92], [255, 246, 214], Math.min(1, Math.max(0, up / 25))), 1 - cloud * 0.6); g.beginPath(); g.arc(sx, sy, 19, 0, 7); g.fill(); }
  const puff = mix(mix([46, 50, 66], [255, 255, 255], light), mix([30, 32, 40], [120, 126, 138], light), Math.min(1, cloud * 0.45 + Math.min(1, rain) * 0.5));
  for (const p of PUFFS) {
    const show = Math.max(0, Math.min(1, (cloud - p.at) * 9 + 0.5)); if (!show) continue;
    const span = w + 320, x = ((p.x * span + drift * (0.6 + p.r * 0.5)) % span + span) % span - 160, y = p.y * h, s = p.r * Math.min(1.2, 0.6 + w / 1600); g.fillStyle = rgb(puff, show * 0.8);
    g.beginPath(); for (const [a, b, q] of [[0, 0, 34], [36, -14, 40], [76, -4, 34], [108, 6, 22], [-28, 8, 22]]) { g.moveTo((x + a * s) + q * s, y + b * s); g.arc(x + a * s, y + b * s, q * s, 0, 7); } g.fill();
  }
  const each = w / TOWERS.length; g.fillStyle = rgb(mix([10, 12, 22], mix([70, 84, 104], [96, 100, 110], cloud), light));
  TOWERS.forEach((b, k) => g.fillRect(k * each, ground - b.h * h, each * b.w + 1, b.h * h + 1)); g.fillRect(0, ground, w, h);
  const lying = val("snow"); if (lying > 0.5) { g.fillStyle = rgb(mix([70, 76, 96], [250, 252, 255], light)); const s = Math.min(12, 3 + lying * 0.25); TOWERS.forEach((b, k) => g.fillRect(k * each, ground - b.h * h - s * 0.4, each * b.w + 1, s * 0.6)); g.fillRect(0, ground - s * 0.3, w, h); }
  if (light < 0.45) { g.fillStyle = rgb([255, 214, 130], 0.85 * (1 - light * 2)); TOWERS.forEach((b, k) => { for (let y = 1; y * 13 < b.h * h - 5; y++) for (let x = 0; x < 2; x++) if ((k * 7 + y * 5 + x * 3) % 4 < 2) g.fillRect(k * each + 5 + x * 10, ground - b.h * h + y * 13 - 5, 4, 5); }); }
  if (rain > 0.05) {
    const snow = t < 1, n = Math.min(420, 50 + rain * 90) * w / 1200, lean = Math.min(0.9, wind / 16), beat = drift * 0.011 + clock * 7; g.strokeStyle = g.fillStyle = snow ? "rgba(255,255,255,.9)" : "rgba(196,216,242,.75)"; g.lineWidth = 1.3; g.beginPath();
    for (let k = 0; k < n; k++) { const x = ((k * 0.618 + beat * lean * 0.05) % 1) * (w + 100) - 50, y = ((k * 0.283 + beat * (snow ? 0.02 : 0.09)) % 1) * h; if (snow) g.fillRect(x, y, 2.6, 2.6); else { g.moveTo(x, y); g.lineTo(x + lean * 13, y + 14); } } g.stroke();
  }
  if (bang) {   // lightning: a still bolt when paused; when playing, one soft flash a second at most, so it stays safe for people sensitive to flicker
    const real = performance.now() / 1100, beat = real % 1, n = playing && !calm ? Math.floor(real) : i;
    if (!playing || calm || beat < 0.25) { if (playing && !calm) { g.fillStyle = rgb([255, 255, 255], 0.25 * (1 - beat / 0.25)); g.fillRect(0, 0, w, h); } let x = w * (0.15 + 0.55 * ((n * 0.618) % 1)), y = h * 0.2; g.strokeStyle = "#fffbe0"; g.lineWidth = 3; g.lineJoin = "round"; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (k % 2 ? -1 : 1) * (12 + 30 * ((n * 0.37 + k * 0.618) % 1)); y += h * 0.095; g.lineTo(x, y); } g.stroke(); }
  }
  const from = last.direction ? part("direction")[i] : null, gust = part("gust")[i] * kmh;
  if (from !== null) {   // a small compass: the arrow points the way the wind is going
    const cx = w - 44, cy = 44; g.fillStyle = "rgba(20,22,34,.45)"; g.beginPath(); g.arc(cx, cy, 31, 0, 7); g.fill(); g.fillStyle = "#fff"; g.font = "600 11px 'Source Sans 3',sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; [["N", 0, -23], ["E", 23, 0], ["S", 0, 23], ["W", -23, 0]].forEach(([a, x, y]) => g.fillText(a, cx + x, cy + y));
    g.save(); g.translate(cx, cy); g.rotate((from + 180) * Math.PI / 180); g.beginPath(); g.moveTo(0, -15); g.lineTo(7, 11); g.lineTo(0, 6); g.lineTo(-7, 11); g.closePath(); g.fillStyle = "#ffd34d"; g.fill(); g.restore();
  }
  const word = bang ? "Thunderstorm" : rain > 0.05 ? (t < 1 ? "Snow" : rain > 3 ? "Downpour" : rain > 0.8 ? "Rain" : "Light rain") : up < -1 ? (cloud > 0.6 ? "Cloudy night" : "Clear night") : cloud > 0.75 ? "Overcast" : cloud > 0.35 ? "Partly cloudy" : "Sunny";
  const fell = dropAt(part("values"), i);
  $("skyhead").textContent = `Made-up ${dateOf(day)}, ${hourOf(Math.min(47, i % 48))}: ${word.toLowerCase()}${fell >= 5 ? `, down ${Math.round(fell)} °C in 90 minutes` : ""}`;
  const wb = rh > 5 && t > -20 ? Engine.wetBulb(t, rh).toFixed(1) + " °C" : "–";
  $("now").innerHTML = [["Temperature", t.toFixed(1) + " °C"], ["Feels like", Engine.feels(t, rh, wind).toFixed(1) + " °C"], ["Humidity", Math.round(rh) + "%"], ["Wet bulb", wb], ["Rain, half hour", rain.toFixed(1) + " mm"], [from === null || wind < 0.5 ? "Wind" : `Wind from the ${fromWhere(from)}`, Math.round(wind * kmh) + " km/h"], ["Gusts", Math.round(gust) + " km/h"], ["Sunlight", Math.round(val("solar")) + " W/m²"]].concat(lying > 0.5 ? [["Snow on the ground", Math.round(lying) + " cm"]] : []).map(x => `<div><b>${x[1]}</b><span>${x[0]}</span></div>`).join("");
  $("clock").value = clock; moveMark();
}
let then = 0;
function tick(ms) {
  if (!playing) return; const dt = Math.min(0.1, (ms - (then || ms)) / 1000); then = ms;
  if (last) { clock += dt * (part("thunder")[Math.floor(clock)] ? 2.5 : 16); if (clock >= daysIn(view) * 48 - 1) { clock = 0; } drift += dt * (8 + part("wind")[Math.floor(clock)] * 9); drawSky(); }
  playing = requestAnimationFrame(tick);
}
function play(on) { if (playing) cancelAnimationFrame(playing); playing = 0; then = 0; $("play").textContent = on ? "Pause" : "Play"; if (on) playing = requestAnimationFrame(tick); }

// ---- figures ----
function drawFigs() {
  const t = stats.then, n = stats.now, y = +$("year").value, r = range(city, y), k = v => v < 10 && v > 0 ? v.toFixed(1) : Math.round(v);
  const F = [["Average temperature", t.mean, n.mean, 1], ["Hottest day of the year", t.top, n.top, 1], ["Coldest night of the year", t.low, n.low, 1], ["Hottest it feels in the year", t.feels, n.feels, 1], ["Days at 30 °C or more", t.hot30, n.hot30], ["Days at 35 °C or more", t.hot35, n.hot35], ["Nights that stay above 20 °C", t.warmNight, n.warmNight], ["Nights at or below 0 °C", t.frost, n.frost], ["Days with snow on the ground", t.white, n.white], ["Rain in the year", t.rain, n.rain, "mm"], ["Wettest day of the year", t.soak, n.soak, "mm"], ["Days with rain", t.rainDays, n.rainDays], ["Days with thunder", t.thunder, n.thunder], ["Strongest gust of the year", t.gust * kmh, n.gust * kmh, "km/h"], ["Hours of sunshine", t.sun, n.sun], ["Average humidity", t.humidity, n.humidity, "%"], ["Days with wet bulb at 26 °C or more", t.muggy, n.muggy]].filter(f => f[3] || Math.max(f[1], f[2]) >= 0.3), show = (f, v) => f[3] === 1 ? v.toFixed(1) + " °C" : f[3] ? Math.round(v).toLocaleString("en-AU") + (f[3] === "%" ? "%" : " " + f[3]) : k(v).toLocaleString("en-AU");
  const some = names => F.filter(f => names.includes(f[0])).map(f => `<div><b>${show(f, f[1])}</b>${f[0]}<span>now ${show(f, f[2])}</span></div>`).join("");
  $("futfigs").innerHTML = y === NOW ? "" : some(["Average temperature", "Hottest day of the year", "Days at 35 °C or more", "Nights that stay above 20 °C", "Nights at or below 0 °C", "Days with snow on the ground", "Rain in the year", "Wettest day of the year"]);
  const main = ["Average temperature", "Hottest day of the year", "Coldest night of the year", "Days at 35 °C or more", "Rain in the year", "Days with thunder"];
  F.push(["Days a year in a heatwave", t.heat, n.heat, 0], ["Average wind", t.wind * kmh, n.wind * kmh, "km/h"]);
  const gapOf = f => { const a = f[1], b = f[2], u = f[3], q = u === 1 ? 1 : 0, v = +(a - b).toFixed(q); return !v ? "as usual" : `${v > 0 ? "▲" : "▼"} ${Math.abs(v).toLocaleString("en-AU")}${u === 1 ? " °C" : u ? (u === "%" ? "%" : " " + u) : ""}, usual ${u === "km/h" ? Math.round(b) + " km/h" : show(f, b)}`; };
  $("whatfigs").innerHTML = ["Average temperature", "Hottest day of the year", "Coldest night of the year", "Days a year in a heatwave", "Rain in the year", "Wettest day of the year", "Days with thunder", "Strongest gust of the year", "Hours of sunshine", "Average wind"].map(name => F.find(f => f[0] === name)).filter(Boolean).map(f => `<div><b>${f[3] === "km/h" ? Math.round(f[1]) + " km/h" : show(f, f[1])}</b>${f[0]}<span>${gapOf(f)}</span></div>`).join(""); $("guessfigs").innerHTML = guess ? main.map(name => F.find(f => f[0] === name)).filter(Boolean).map(f => `<div><b>${show(f, f[1])}</b>${f[0]}<span>${gapOf(f)}</span></div>`).join("") : ""; F.length -= 2; drawMix();
  $("futtext").textContent = y > NOW ? `In ${y} on this path, ${city.name} is projected to be ${r[0].toFixed(1)} °C warmer than now. The range is ${r[1].toFixed(1)} to ${r[2].toFixed(1)} °C.` : `You are looking at today’s climate. Move the slider to see how ${city.name} changes.`;
  $("figs").innerHTML = F.map(f => `<div><b>${show(f, f[1])}</b>${f[0]}<span>${y > NOW || tweaked() ? "this year’s climate: " + show(f, f[2]) : ""}</span></div>`).join("");
  drawRose(); $("figsnote").textContent = "Averages over 20 simulated years. Feels like is for someone in the shade. " + (y > NOW ? `${city.name} is projected to be ${r[0].toFixed(1)} °C warmer in ${y} than now on this path, with a range of ${r[1].toFixed(1)} to ${r[2].toFixed(1)} °C.` : "") + (guess ? ` This is the best guess for ${OUTLOOK.year}, which also leans on the El Niño outlook.` : tweaked() ? " Your what-if dials and climate cycles are added on top, and are not part of any projection." : "") + (F.some(f => f[0].startsWith("Days with wet bulb")) ? " Wet bulb shows how well sweat can cool you. Lab tests put the limit for healthy young people near 31 °C, and harm starts well below that." : "");
}
function drawRecord() {
  const svg = $("record"), H = city.history, t = stats.then, hi = Math.max(...H.hi.map(h => h[0]), ...t.max), lo = Math.min(...H.lo.map(h => h[0]), ...t.min), f = frame(svg, 0, 12, Math.floor(lo - 2), Math.ceil(hi + 2)), w = (f.w - 44) / 12;
  svg.innerHTML = f.s + MON.map((m, i) => { const x = f.X(i + .5); return `<rect x="${x - w * .28}" width="${w * .56}" y="${f.Y(t.max[i])}" height="${Math.max(1, f.Y(t.min[i]) - f.Y(t.max[i]))}" rx="3" fill="var(--hot)" opacity=".55"/><circle cx="${x}" cy="${f.Y(H.hi[i][0])}" r="4.5" fill="var(--hot)"><title>${m} record high ${H.hi[i][0]} °C${H.hi[i][1] ? ", " + H.hi[i][1] : ""}</title></circle><circle cx="${x}" cy="${f.Y(H.lo[i][0])}" r="4.5" fill="var(--cool)"><title>${m} record low ${H.lo[i][0]} °C${H.lo[i][1] ? ", " + H.lo[i][1] : ""}</title></circle><text x="${x}" y="${f.base}" text-anchor="middle">${f.w < 480 ? m[0] : m}</text>`; }).join("");
}
/* The accuracy card: this place's own records beside 40 years from the page (build/proof.py). */
function drawProof() {
  if (tab !== "place" || page !== "proof" || !city) return;
  const p = city.proof, mine = city.air && city.air.mine, src = city.source || {}, svg = $("proofchart"), one = v => (Math.abs(v) < 0.05 ? 0 : v).toFixed(1).replace("-", "−"), day = v => (v > 0 && v < 1 ? "under 1" : String(Math.round(v)));
  $("proofhead").textContent = `How accurate is ${city.name} here?`; $("proofbody").hidden = !p;
  if (!p) { $("proofgrade").textContent = mine ? "Your own place" : "Not enough records"; $("proofgrade").className = "grade mid"; $("proofsay").textContent = mine ? "This card is made for the places that come with the page. How it was made is on the Your own place page." : `Too few complete days were reported at ${city.name} to check the page against them. Treat this place as rough.`; return; }
  const a = p.real, b = p.made, gap = q => a[q].reduce((t, v, m) => t + Math.abs(v - b[q][m]), 0) / 12, miss = (gap("high") + gap("low")) / 2, share = p.days / 5479, close = miss < 0.35 ? "closely" : miss < 0.7 ? "fairly well" : "only roughly", grade = share >= 0.85 && p.years >= 10 ? 0 : share >= 0.6 && p.years >= 6 ? 1 : 2;
  $("proofgrade").textContent = ["Good records", "Some gaps in the records", "Patchy records"][grade]; $("proofgrade").className = "grade " + ["ok", "mid", "low"][grade];
  $("proofsay").textContent = `The page’s usual weather matches this place’s own temperature records ${close}. In a usual month its average high and low are within about ${miss < 0.1 ? "0.1" : miss.toFixed(1)} °C of those measured from ${city.period[0]} to ${city.period[1]}.${grade === 2 ? " The records themselves are thin, though, so the real climate could differ by more." : ""}`;
  const all = [...a.high, ...a.low, ...b.high, ...b.low], f = frame(svg, 0, 12, Math.floor(Math.min(...all) - 2), Math.ceil(Math.max(...all) + 2)), row = (q, c) => line(b[q].map((v, m) => [f.X(m + 0.5), f.Y(v)]), c, 2.5) + a[q].map((v, m) => `<circle cx="${f.X(m + 0.5)}" cy="${f.Y(v)}" r="4.5" fill="var(--bg)" stroke="${c}" stroke-width="2"><title>${MON[m]}: measured ${one(v)} °C, page ${one(b[q][m])} °C</title></circle>`).join("");
  svg.innerHTML = f.s + row("high", "var(--hot)") + row("low", "var(--cool)") + MON.map((m, i) => `<text x="${f.X(i + 0.5)}" y="${f.base}" text-anchor="middle">${f.w < 480 ? m[0] : m}</text>`).join("");
  const mean = (o, q) => o[q].reduce((t, v) => t + v, 0) / 12, some = q => Math.max(a[q], b[q]) >= 1, rows = [["Average high", one(mean(a, "high")) + " °C", one(mean(b, "high")) + " °C"], ["Average low", one(mean(a, "low")) + " °C", one(mean(b, "low")) + " °C"]];
  for (const [q, t] of [["d30", "Days above 30 °C"], ["d35", "Days above 35 °C"], ["warm", "Nights above 20 °C"], ["frost", "Nights below 0 °C"]]) if (some(q)) rows.push([t, day(a[q]), day(b[q])]);
  rows.push(["Hottest 1 day in 100", one(a.p99) + " °C", one(b.p99) + " °C"], ["Coldest 1 night in 100", one(a.p01) + " °C", one(b.p01) + " °C"], ["Rain in a year", Math.round(a.rain).toLocaleString("en") + " mm", b.rain.toLocaleString("en") + " mm"], ["Days with rain", day(a.wet), day(b.wet)]);
  $("prooftable").innerHTML = rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join("");
  const luck = p.luck && (p.luck.high + p.luck.low) / 2, notes = [`The records hold ${p.days.toLocaleString("en")} complete days, ${Math.round(100 * share)}% of ${city.period[0]} to ${city.period[1]}.`];
  if (luck) notes.push(`Weather varies, so no model can match perfectly. In a usual month here, the average of the odd years or the even years sits about ${luck.toFixed(1)} °C from the average of all of them.`);
  if (src.rain === "era5") notes.push("No good rain gauge is nearby. The “measured” rain here comes from a global weather reconstruction (ERA5), which is rougher.");
  else if (src.km > 15) notes.push(`The rain gauge is ${Math.round(src.km)} km away.`);
  if (src.sun === "era5") notes.push("Cloud and sunshine also come from ERA5, as the airport’s reports were too thin.");
  if (Math.min(...a.low) - a.p01 > 10 && Math.min(...a.low) > 15) notes.push("The coldest nights in the records look like faulty readings, so the page doesn’t copy them.");
  $("proofnotes").innerHTML = notes.map(t => `<li>${esc(t)}</li>`).join("");
}
const nice = d => { const t = new Date(d + "T00:00Z"); return t.getUTCDate() + " " + MON[t.getUTCMonth()] + " " + t.getUTCFullYear(); };
function drawCity() {
  drawReport();
  const H = city.history, w = city.warm;
  const row = rowOf(city.key), place = row.state ? `${row.name}, ${row.state}, ${row.country}` : row.name === row.country || row.name.startsWith(row.country) ? row.name : `${row.name}, ${row.country}`; $("title").textContent = place; document.querySelectorAll(".here").forEach(e => { e.textContent = placeName(); }); document.title = `${city.name}: Weather maker`; $("where").textContent = city.air ? (city.air.mine ? `From ${city.air.airport}` : `Measured at ${city.air.airport}`) : ""; $("where").hidden = !city.air; $("wxhead").textContent = `Generate weather for ${city.name}`; $("pickedplace").textContent = place; $("back").textContent = "‹ Explore " + placeName(); $("find").placeholder = `${placeName()} (change)`; $("homeseason").hidden = !PAGES.future.season; $("homespan").textContent = `${LONGMON[season.official.months[0]]} to ${LONGMON[season.official.months[2]]} ${season.official.year}`; drawGuess(); if (tab === "future" && page === "season") drawSeason(); if (tab === "future" && page === "weeks") drawWeeks(); $("futhead").textContent = `${city.name} in the years ahead`; $("rechead").textContent = "What " + city.name + "’s records say";
  $("rectext").textContent = `The hottest day in this record is ${H.hiday[0].toFixed(1)} °C${H.hiday[1] ? ", on " + nice(H.hiday[1]) : ""}. The coldest night is ${H.loday[0].toFixed(1)} °C${H.loday[1] ? ", on " + nice(H.loday[1]) : ""}. ${H.station === "airport reports" ? `No long public record was found, so this uses the airport’s own reports, ${H.first} to ${H.last}` : `Station: ${H.station}, ${H.first} to ${H.last}`}${["sydney", "melbourne", "perth", "tokyo", "beijing", "newyork", "losangeles", "anchorage", "reykjavik", "paris", "moscow", "london"].includes(city.key) || city.air ? "" : ", with gaps and some doubtful readings removed"}.${city.cover < 0.75 ? ` The page’s own numbers for ${city.name} rest on patchy airport reports: only ${Math.round(city.cover * 100)}% of days from ${city.period[0]} to ${city.period[1]} are complete. Treat them as rougher than most.` : ""}`;
  $("recnote").textContent = "Bars run from the average night to the average day in the simulation. " + (city.air && city.air.told ? "Dots are the highest and lowest of the practice run." : "Dots are the hottest and coldest days ever measured in that month at the station.");
  if (city.air && city.air.told) { $("rechead").textContent = "How far " + city.name + " might reach"; $("rectext").textContent = `There are no records here, because this place was described and not measured. The dots are the highest and lowest temperatures of each month in a 15-year practice run. The highest is ${H.hiday[0].toFixed(1)} °C and the lowest is ${H.loday[0].toFixed(1)} °C.`; }
  $("cctext").textContent = `For each 1 °C the world warms, climate models have ${city.name} warming by about ${w.mean.toFixed(1)} °C (${w.lo.toFixed(1)} to ${w.hi.toFixed(1)} across models). ${w.mean > 1.15 ? "That is faster than the world average." : w.mean < 0.9 ? "That is slower than the world average." : "That is close to the world average."}`;
  const order = D.cities.concat(city.air ? [city.air] : []).sort((a, b) => b.pace - a.pace), me = order.findIndex(c => c.key === city.key), shown = [...new Set([0, 1, 2, 3, 4, 5, me - 2, me - 1, me, me + 1, me + 2, ...[6, 5, 4, 3, 2, 1].map(i => order.length - i)])].filter(i => i >= 0 && i < order.length).sort((a, b) => a - b);
  $("speed").innerHTML = shown.map((i, n) => { const c = order[i], on = i === me; return (n && shown[n - 1] !== i - 1 ? `<i>${i - shown[n - 1] - 1} more</i>` : "") + `<button data-c="${c.key}" class="${on ? "sel" : ""}">${esc(c.name)}</button><div class="${on ? "on" : ""}" style="width:${c.pace / 2 * 100}%"></div><span>${c.pace.toFixed(2)} °C</span>`; }).join("");
  $("good").innerHTML = D.cities.slice().sort((a, b) => (b.key === city.key) - (a.key === city.key) || a.name.localeCompare(b.name)).map(c => { const q = c.check; return `<tr class="${c.key === city.key ? "sel" : ""}"><td>${esc(c.name)}</td><td>${Math.round(q[0])} / ${Math.round(q[1])}</td><td>${q[2].toFixed(1)} / ${q[3].toFixed(1)} °C</td><td>${q[4].toFixed(1)} / ${q[5].toFixed(1)} °C</td></tr>`; }).join("");
  twin = null; farReady = drawFarTwin(); drawPlace(); drawProof(); drawSeasons(); drawTwenty(); drawCycles(); drawMixer(); drawWind(); drawClimate(); drawWorld(); drawObs(); drawZonal(); drawTwins();
}
// ---- the map and the search box ----
function drawMap() {
  $("map").innerHTML = `<path d="${land}" fill="var(--land)"/><line x1="0" x2="360" y1="80" y2="80" stroke="var(--line)" stroke-width=".4"/>` + `<path d="${AIR.map(c => `M${(c.lon + 180).toFixed(1)} ${(80 - c.lat).toFixed(1)}h0`).join("")}" stroke="var(--soft)" stroke-opacity=".45" stroke-width=".9" stroke-linecap="round" fill="none"/>` + D.cities.map(c => `<circle cx="${c.lon + 180}" cy="${80 - c.lat}" r="1" fill="var(--soft)"/>`).join("") + '<g id="pin"></g>';
  drawPlace();
}
function drawPlace() {
  const pin = $("pin"); if (!pin || !city) return; const x = city.lon + 180, y = 80 - city.lat, k = 360 / ($("map").clientWidth || 900), room = (at, left, text, size) => (left ? at - text.length * size * 0.56 * k > 4 : at + text.length * size * 0.56 * k < 350), side = (at, left, text, size) => (room(at, left, text, size) ? left : !left), east = side(x, twin ? twin.lon > city.lon : x > 270, city.name, 17);   // labels sit clear of the line between twins
  pin.innerHTML = `<circle class="ping" cx="${x}" cy="${y}" r="${9 * k}" fill="none" stroke="#e0201b" stroke-width="${2 * k}"/><circle cx="${x}" cy="${y}" r="${6.5 * k}" fill="#e0201b" stroke="#fff" stroke-width="${2 * k}"/><text x="${x + (east ? -13 : 13) * k}" y="${y + 6 * k}" text-anchor="${east ? "end" : "start"}" style="font-size:${17 * k}px;stroke-width:${4 * k}px">${esc(city.name)}</text>`;
  if (twin) {   // the weather twin in blue, joined by a dashed line that takes the short way round
    let a = twin.lon + 180; const b = 80 - twin.lat, left = side(a, a < x, twin.name.replace(/ \(.*/, ""), 14), wrap = Math.abs(a - x) > 180 ? (a < x ? 360 : -360) : 0, path = (p, q) => `<path d="M${p} ${y}Q${(p + q) / 2} ${Math.min(y, b) - Math.min(28, Math.abs(p - q) / 5)} ${q} ${b}" fill="none" stroke="#2b5fc0" stroke-width="${1.6 * k}" stroke-dasharray="${5 * k} ${4 * k}"/>`;
    pin.insertAdjacentHTML("afterbegin", path(x, a + wrap) + (wrap ? path(x - wrap, a) : "") + `<circle cx="${a}" cy="${b}" r="${5.5 * k}" fill="#2b5fc0" stroke="#fff" stroke-width="${2 * k}"/>` + (Math.abs(b - y) > 16 * k || Math.abs(a - x) > 60 * k ? `<text x="${a + (left ? -11 : 11) * k}" y="${b + 5 * k}" text-anchor="${left ? "end" : "start"}" style="font-size:${14 * k}px;stroke-width:${4 * k}px">${esc(twin.name.replace(/ \(.*/, ""))}</text>` : ""));
  }
}
const plain = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function search(from = "find", to = "hits") {
  const q = plain($(from).value.trim()), all = ALL, score = c => {
    const n = c.p ||= plain(c.name), x = c.x ||= plain([c.country, c.state, c.airport].filter(Boolean).join(" "));
    if (c.air && c.key.toLowerCase() === q) return 0; if (n === q || n.startsWith(q + " (")) return c.air ? 1 : 0; if (n.startsWith(q)) return 2; if (n.split(/[ (-]/).some(w => w.startsWith(q))) return 3;
    if (q.length > 2 && plain(`${c.name} ${c.state || ""} ${c.country}`).includes(q.replace(/,/g, ""))) return 4; if (q.length > 2 && x.split(" ").some(w => w.startsWith(q))) return 5; return 9;
  };
  const hit = !q ? [] : all.map(c => [score(c), c]).filter(h => h[0] < 9).sort((a, b) => a[0] - b[0] || !!a[1].air - !!b[1].air || a[1].name.length - b[1].name.length || a[1].name.localeCompare(b[1].name)).slice(0, 12).map(h => h[1]);
  $(to).innerHTML = hit.map(c => `<button data-c="${c.key}">${esc(c.name)}<small>&nbsp;${esc([c.state, c.country].filter(Boolean).join(", "))}</small></button>`).join("") || (q ? `<span class="note">“${esc($(from).value.trim())}” is not on the list yet. Tap the map to use the nearest place.</span>` : "");
  return hit;
}

// ---- temperature fingerprints: every hour of the usual year in colour, an idea made popular by WeatherSpark ----
const BANDS = [["Freezing", 0, [58, 60, 140]], ["Very cold", 7, [66, 112, 190]], ["Cold", 13, [104, 165, 214]], ["Cool", 18, [160, 211, 205]], ["Comfortable", 24, [122, 186, 98]], ["Warm", 29, [247, 208, 84]], ["Hot", 35, [238, 128, 50]], ["Sweltering", 99, [172, 30, 46]]];   // each up to this many degrees
const bandOf = t => BANDS.findIndex(b => t < b[1]);
let PRINTS = null, SHAPE = null, rivals = null, rivalsFor = "", wall = "like";
const loadPrints = () => Promise.all([PRINTS || fetch("../data/prints.json?v=47").then(r => r.json()), SHAPE || fetch("../data/shape.json?v=47").then(r => r.json())]).then(([p, s]) => { PRINTS = p; SHAPE = s; return true; }).catch(() => false);
/* The usual temperature at each half hour, by the clock, for the middle of each month in year y. */
function usual(c, y) {
  const n = c.numbers, g = growth(c, y), late = Math.round((n.noon - 12) * 2);
  return n.max.map((_, m) => {
    const hi = n.max[m] + c.warm.max[m] * g, lo = n.min[m] + c.warm.min[m] * g, p = SHAPE.mean.map((v, h) => v + SHAPE.basis.reduce((s, b, k) => s + (n.shape[m][k] || 0) * b[h], 0));
    return p.map((_, h) => lo + (hi - lo) * p[(((h - late) % 48) + 48) % 48]);
  });
}
const MIDS = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];
/* Paint one city: months run left to right, midnight at the bottom to midnight at the top. Returns the share of the year in each band. */
function paintPrint(canvas, c, y) {
  const U = usual(c, y), W = 183, H = 96, share = BANDS.map(() => 0), g = canvas.getContext("2d"); canvas.width = W; canvas.height = H; const img = g.createImageData(W, H), lat = c.numbers.lat, noon = c.numbers.noon;
  for (let x = 0; x < W; x++) {
    const d = (x + 0.5) * 365 / W; let j = MIDS.findIndex(v => v > d); if (j < 0) j = 12; const i = (j + 11) % 12, k = j % 12, a = MIDS[i] - (j ? 0 : 365), b = MIDS[k] + (j === 12 ? 365 : 0), f = (d - a) / (b - a), half = Engine.daylight(lat, d) / 2;
    for (let q = 0; q < H; q++) {
      const at = (H - 0.5 - q) / 2 - 0.5, h = Math.floor(at), e = at - h, v = M => M[(h + 48) % 48] * (1 - e) + M[(h + 1) % 48] * e, w = bandOf(v(U[i]) * (1 - f) + v(U[k]) * f), hour = (at + 0.5) / 2, off = Math.abs(((hour - noon + 36) % 24) - 12), dim = Math.abs(off - half) < 0.13 && w !== 7 ? 0.62 : off > half ? 0.88 : 1, o = 4 * (q * W + x);
      share[w] += 1 / (W * H); for (let z = 0; z < 3; z++) img.data[o + z] = BANDS[w][2][z] * dim; img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0); return share;
}
const printOf = async key => (key === city.key ? city : PRINTS[key] ? Object.assign({ key }, PRINTS[key]) : fetchCity(key));
const most = s => { const i = s.indexOf(Math.max(...s)), nice = s[4]; return `${nice < 0.005 ? "Hardly ever comfortable" : `Comfortable ${Math.round(100 * nice)}% of the time`}${i !== 4 ? `, mostly ${BANDS[i][0].toLowerCase()}` : ""}`; };
const axes = `<span class="hrs"><i>midnight</i><i>noon</i><i>midnight</i></span>`;
async function drawPrints() {
  const me = city, y = +$("year").value; if (!(await loadPrints())) { $("prints").hidden = true; return; } await airReady; await farReady; if (city !== me || tab !== "climate") return;
  if (rivalsFor !== city.key) { rivalsFor = city.key; if (!rivals || !rivals.own) { rivals = [twin && twin.key, "singapore", "reykjavik", "cairo", "london"].filter((k, i, a) => k && k !== city.key && rowOf(k) && a.indexOf(k) === i).slice(0, 3); } }
  const list = [city.key, ...rivals.filter(k => k !== city.key)].slice(0, 4), got = (await Promise.all(list.map(k => printOf(k).catch(() => null)))); if (city !== me || tab !== "climate") return;
  $("printhead").textContent = `${city.name}’s year in colour`; $("printyear").innerHTML = [NOW, 2050, 2100, ...[NOW, 2050, 2100].includes(y) ? [] : [y]].sort((a, b) => a - b).map(v => `<button data-y="${v}" aria-pressed="${v === y}">${v === NOW ? "Now" : v}</button>`).join("");
  $("printbands").innerHTML = BANDS.map(([n, t, c], i) => `<span><i style="background:rgb(${c})"></i>${n}<small>${i === 0 ? "below 0" : i === BANDS.length - 1 ? "35 and up" : `${BANDS[i - 1][1]} to ${t}`}</small></span>`).join("");
  $("printcards").innerHTML = list.map((k, i) => got[i] ? `<figure${i ? "" : ' class="me"'}><figcaption><b>${esc(rowOf(k).name.replace(/ \(.*/, ""))}</b>${i ? `<button data-off="${k}" aria-label="Remove ${esc(rowOf(k).name)}">×</button>` : ""}</figcaption><div class="print">${axes}<canvas role="img"></canvas></div><div class="months">${MON.map(m => `<span>${m[0]}</span>`).join("")}</div><p class="note"></p></figure>` : "").join("");
  [...$("printcards").querySelectorAll("figure")].forEach((f, n) => { const c = got.filter(Boolean)[n], s = paintPrint(f.querySelector("canvas"), c, y); f.querySelector("canvas").setAttribute("aria-label", BANDS.map((b, i) => [b[0], s[i]]).filter(b => b[1] > 0.01).map(b => `${b[0]} ${Math.round(100 * b[1])}%`).join(", ")); f.querySelector("p").textContent = most(s) + "."; });
  const now = y > NOW ? paintPrint(document.createElement("canvas"), city, NOW) : null, then = now && paintPrint(document.createElement("canvas"), city, y), pc = v => Math.round(100 * v) + "%";
  $("printnote").textContent = now ? `In ${y} with ${{ ssp126: "strong cuts", ssp245: "the middle emissions path", high: "high emissions", ssp585: "very high emissions" }[$("path").value]}, ${city.name} is usually hot or sweltering ${pc(then[6] + then[7])} of the time, against ${pc(now[6] + now[7])} now, and comfortable ${pc(then[4])}, against ${pc(now[4])}.` : "The dark lines are sunrise and sunset. Tap 2100 to see where the colours go as the world warms.";
  $("addrival").hidden = list.length > 3; if ($("wallbox").open) drawWall();
}
async function drawWall() {
  if (!(await loadPrints())) return; const y = +$("year").value, sum = c => c.numbers.max.reduce((s, v, m) => s + v + c.numbers.min[m], 0), turn = (c, v) => (c.numbers.lat >= 0 ? v : v.slice(6).concat(v.slice(0, 6))), far = c => ["max", "min"].reduce((s, q) => { const a = turn(c, c.numbers[q]), b = turn(city, numbers[q]); return s + a.reduce((t, v, m) => t + (v - b[m]) ** 2, 0); }, 0);
  const K = Object.keys(PRINTS).filter(k => rowOf(k)), by = { like: (a, b) => far(PRINTS[a]) - far(PRINTS[b]), hot: (a, b) => sum(PRINTS[b]) - sum(PRINTS[a]), cold: (a, b) => sum(PRINTS[a]) - sum(PRINTS[b]), name: (a, b) => rowOf(a).name.localeCompare(rowOf(b).name) }[wall]; K.sort(by);
  $("wallsort").innerHTML = Object.entries({ like: `Most like ${shortName(city)}`, hot: "Hottest first", cold: "Coldest first", name: "A to Z" }).map(([k, n]) => `<button data-w="${k}" aria-pressed="${k === wall}">${esc(n)}</button>`).join("");
  $("wall").innerHTML = K.map(k => `<button data-c="${k}"><canvas></canvas><span>${esc(rowOf(k).name.replace(/ \(.*/, ""))}</span></button>`).join("");
  const cells = [...$("wall").querySelectorAll("canvas")]; let i = 0; const run = ++wallRun, step = () => { const end = performance.now() + 14; while (i < K.length && performance.now() < end) paintPrint(cells[i], PRINTS[K[i]], y), i++; if (i < K.length && run === wallRun) requestAnimationFrame(step); }; step();
}
let wallRun = 0, farReady = null;

// ---- in plain words ----
const heat = t => (t < -15 ? "bitterly cold" : t < -3 ? "freezing" : t < 6 ? "cold" : t < 13 ? "chilly" : t < 19 ? "cool" : t < 24 ? "mild" : t < 28 ? "warm" : t < 34 ? "hot" : t < 40 ? "very hot" : "scorching");
function feel(m) {
  const N = numbers, hi = N.max[m], lo = N.min[m], d = N.dew[m], w = N.wet[m], s = N.sun[m], wind = (N.windlow[m] + N.windhigh[m]) / 2 * kmh;
  const air = hi < 18 ? "" : d >= 24 ? "The air is heavy and sweat hardly dries." : d >= 20 ? "The air is sticky." : d >= 16 ? "The air is a little humid." : d < 7 && hi >= 24 ? "The air is very dry." : "The air is comfortable.";
  const rain = w < 1 ? "Rain is very rare." : w < 4 ? "Rain falls on only a few days." : w < 9 ? `Rain falls on about ${Math.round(w)} days.` : w < 16 ? `Rain falls about ${w > 13 ? "every second day" : "two or three days a week"}.` : "Rain falls on most days.", sky = s >= 70 ? "Skies are mostly sunny." : s >= 45 ? "Sun and cloud take turns." : s >= 25 ? "It is cloudy more often than not." : "It is grey most of the time.";
  const night = lo >= 24 ? "Nights stay hot" : lo >= 19 ? "Nights stay warm" : lo >= 13 ? "Nights are mild" : lo >= 6 ? "Nights are cool" : lo >= 0 ? "Nights are cold" : "Nights freeze";
  return [heat(Math.round(hi)), `${night}, near ${Math.round(lo)} °C. ${air} ${sky} ${w >= 4 && hi < -1 ? rain.replace("Rain", "Snow") : rain}${wind >= 21 ? " It is often windy." : ""}`];
}
/* A short portrait made from the numbers, for places without a handwritten one. */
function portrait() {
  const N = numbers, LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], avg = N.max.map((v, m) => (v + N.min[m]) / 2), top = v => v.indexOf(Math.max(...v)), low = v => v.indexOf(Math.min(...v)), h = top(avg), c = low(avg), R = Math.round, year = N.rain.reduce((a, b) => a + b, 0), wet = N.wet.reduce((a, b) => a + b, 0), out = [];
  if (avg[h] - avg[c] < 5) out.push(`The temperature hardly changes through the year. Days usually reach about ${R(avg.reduce((s, _, m) => s + N.max[m], 0) / 12)} °C and nights fall to about ${R(N.min.reduce((a, b) => a + b, 0) / 12)} °C.`);
  else out.push(`${LONG[h]} is the warmest month: a usual day is ${heat(R(N.max[h]))}, near ${R(N.max[h])} °C, and nights fall to about ${R(N.min[h])} °C. ${LONG[c]} is the coldest, with ${heat(R(N.max[c]))} days near ${R(N.max[c])} °C and nights near ${R(N.min[c])} °C.`);
  const w = top(N.rain), d = low(N.rain), snow = N.max[w] < 1, even = N.rain[w] < 2.2 * Math.max(3, N.rain[d]);
  out.push(year < 100 ? `It almost never rains: only about ${R(year)} mm in a whole year.` : `About ${(R(year / 10) * 10).toLocaleString("en-AU")} mm of ${snow ? "rain and snow" : "rain"} falls in a year, on ${R(wet)} days. ` + (even ? "It is spread fairly evenly through the year." : `${LONG[w]} is the wettest month and ${LONG[d]} the driest.`));
  const D = N.dew[h], W = N.windhigh.reduce((a, b) => a + b, 0) / 12 * kmh, S = N.sun.reduce((a, b) => a + b, 0) / 12;
  if (N.max[h] >= 24) out.push(D >= 22 ? "The warm season feels very sticky." : D >= 18 ? "The warm season feels humid." : D < 9 ? "The heat is dry." : ""); 
  out.push(S >= 68 ? "Sunny days are the rule." : S < 35 ? "Grey skies are common." : ""); if (W >= 24) out.push("Afternoons are often windy.");
  const sp = Math.max(...N.sdmax); if (sp >= 6) out.push("The weather swings a lot from one week to the next."); else if (sp < 1.8) out.push("One day is much like the next.");
  return out.filter(Boolean).join(" ");
}
/* The whole climate in 20 numbers a person can explain. */
function drawTwenty() {
  const N = numbers, f = v => v.map((_, m) => v[(m + (N.lat >= 0 ? 0 : 6)) % 12]), avg = v => v.reduce((a, b) => a + b, 0) / v.length, of = (v, M) => avg(M.map(m => v[m])), S = [5, 6, 7], W = [11, 0, 1], wave = (v, g) => 2 * avg(v.map((x, m) => x * g(m)));
  const mean = f(N.max.map((v, m) => (v + N.min[m]) / 2)), gap = f(N.max.map((v, m) => v - N.min[m])), dry = f(N.dew).map((d, m) => mean[m] - d), rain = f(N.rain), all = rain.reduce((a, b) => a + b, 0), t = v => v.toFixed(1) + " °C", pct = v => Math.round(100 * v) + "%", share = M => (all ? M.reduce((s, m) => s + rain[m], 0) / all : 0), lean = v => (v > 0.35 ? "hot spikes" : v < -0.35 ? "cool dips" : "balanced"), q = N.peak - 12, clock = `${Math.floor(q) || 12}:${String(Math.floor(q % 1 * 6) * 10).padStart(2, "0")} pm`;
  const late = Math.round(Math.atan2(-wave(mean, m => Math.sin(m * Math.PI / 6)), -wave(mean, m => Math.cos(m * Math.PI / 6))) * 365.25 / 2 / Math.PI + 26), sway = of(mean, S) - of(mean, W);
  const rows = [["Average temperature", t(avg(mean))], ["Summer warmer than winter by", t(sway)], ["Warmest point of the year comes", Math.abs(sway) < 3 ? "at no clear time" : `${late} days after midsummer’s day`], ["Two warm seasons in a year?", (v => (Math.abs(v) > 1 ? "yes, a little" : "no"))(wave(mean, m => Math.cos(m * Math.PI / 3)))], ["Days warmer than nights by", t(avg(gap))], ["That gap in summer, against winter", (v => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1) + " °C")(of(gap, S) - of(gap, W))],
    ["Winter days stray from usual by", "±" + t(of(f(N.sdmax), W))], ["Summer days stray from usual by", "±" + t(of(f(N.sdmax), S))], ["Nights stray from usual by", "±" + t(avg(N.sdmin))], ["Summer days lean towards", lean(of(f(N.skmax), S))], ["Winter nights lean towards", (v => (v < -0.35 ? "cold plunges" : v > 0.35 ? "mild spells" : "balanced"))(of(f(N.skmin), W))], ["Warmth or chill carried to the next day", pct(avg(N.lag))],
    ["Dryness of the air (gap to dew point)", t(avg(dry))], ["That dryness in summer, against winter", (v => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1) + " °C")(of(dry, S) - of(dry, W))], ["Rain in a year", Math.round(all).toLocaleString("en-AU") + " mm"], ["Share of rain in the warm half of the year", pct(share([3, 4, 5, 6, 7, 8]))], ["Share of rain in spring and early summer", pct(share([2, 3, 4, 5]))], ["Sunshine, share of daylight", Math.round(avg(N.sun)) + "%"], ["Usual wind", Math.round((avg(N.windlow) + avg(N.windhigh)) / 2 * kmh) + " km/h"], ["Warmest time of day, by the sun", clock]];
  $("twentytext").textContent = `Much of a climate profile repeats itself: a hot January usually means a warm February. These 20 numbers hold most of what makes ${city.name} different from anywhere else.`;
  $("twenty").innerHTML = rows.map(r => `<tr><td>${r[0]}</td><td><b>${r[1]}</b></td></tr>`).join("");
}
function drawSeasons() {
  { const p = peaksOf(city), t = v => String(Math.round(v)).replace("-", "−"); $("peaksay").textContent = p ? `In a usual year the hottest day reaches about ${t(p.hot)} °C and the coldest night about ${t(p.cold)} °C.${p.rec ? ` The records are ${t(p.rec[0])} °C and ${t(p.rec[1])} °C.` : ""}` : ""; }
  $("lifehead").textContent = `What it feels like to live in ${city.name}`; $("life").textContent = city.climate.text || portrait();
  $("seasons").innerHTML = [0, 3, 6, 9].map(m => { const [h, t] = feel(m); return `<div><h3>${["January", "", "", "April", "", "", "July", "", "", "October"][m]}</h3><b style="color:var(--hot)">${Math.round(numbers.max[m])} °C, ${h}</b><p>${t}</p></div>`; }).join("");
}

// ---- climate cycles ----
function cycleText(k) {
  const c = city.cycles[k], C = CYCLES[k], LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], parts = [], top = v => v.reduce((b, x, m) => (Math.abs(x) > Math.abs(v[b]) ? m : b), 0);
  const hot = c.max.map((v, m) => (v + c.min[m]) / 2), m = top(hot), q = 2 * hot[m], n = top(c.rain), w = 2 * c.rain[n], which = Math.abs(2 * c.max[m]) < 0.15 ? "nights" : Math.abs(2 * c.min[m]) < 0.15 ? "days" : "days and nights", shift = which === "nights" ? 2 * c.min[m] : which === "days" ? 2 * c.max[m] : q;
  if (Math.abs(shift) >= 0.3) parts.push(`${shift > 0 ? "warmer" : "cooler"} ${which}, by about ${Math.abs(shift).toFixed(1)} °C in ${LONG[m]}`);
  if (Math.abs(w) >= 0.1) parts.push(`${w > 0 ? "more" : "less"} rain, by about ${Math.round(Math.abs(w) * 100)}% in ${LONG[n]}`);
  if (!parts.length) return c.share ? `${city.name} hardly notices this one. The effect in the records is too small to feel.` : `${city.name}’s records show no clear response to this one, so the dial changes nothing here.`;
  const strong = k === "nino" ? "A strong El Niño" : k === "iod" ? "A strong positive dipole" : "A spell of strong westerlies";
  return `${strong} tends to bring ${parts.join(", and ")}. The opposite phase does the reverse. It explains only about ${Math.max(1, Math.round(c.share * 100))}% of the month-to-month ups and downs here, so many events will not follow the pattern.`;
}
function drawCycles() {
  $("cychead").textContent = `Climate cycles and ${city.name}`;
  $("cycles").innerHTML = Object.entries(CYCLES).map(([k, c]) => `<div><label><span>${c[2]}<output id="o-${k}"></output></span><input type="range" id="c-${k}" min="-2.5" max="2.5" step="0.5" value="${cycles[k] || 0}"><span class="ends"><span>${c[0]}</span><span>${c[1]}</span></span></label><p>${esc(cycleText(k))}</p><p class="note">${c[3]}</p></div>`).join(""); nameCycles();
  const guess = ["max", "rain"].filter(q => city.cyclesource[q] === "reanalysis").map(q => (q === "max" ? "temperature" : "rain"));
  $("lifenote").textContent = city.air && city.air.mine ? (city.air.told ? "Written by the page from the monthly numbers you typed and the days it borrowed." : "Written by the page from your own file.") : city.air ? `Written by the page from this airport’s own numbers.${city.source.rain === "era5" ? " No good rain gauge is nearby, so its rain comes from a global weather reconstruction (ERA5) and is rougher than most." : ""}${city.cover < 0.6 ? " The airport’s reports have many gaps, so treat everything here as rougher than most." : ""}` : ""; $("cycnote").textContent = "Worked out from monthly records, 1959 to 2022, with long-term warming taken out and the three patterns separated from each other. A link is shown only if it beats what chance gives 19 times out of 20." + (guess.length ? ` ${city.name} has no long public ${guess.join(" or ")} record, so its ${guess.join(" and ")} link comes from a global weather reconstruction (ERA5) with coarse, 600 km cells.` : "");
}
function nameCycles() {
  for (const k in CYCLES) { const v = cycles[k] || 0, a = Math.abs(v), C = CYCLES[k]; $("o-" + k).value = v ? `${a >= 1.5 ? "strong" : a >= 1 ? "moderate" : "weak"} ${v < 0 ? C[0] : C[1]}`.replace(/(strong|moderate|weak) (Weak|Strong) westerlies/, (_, x, y) => (x === "strong" ? "very " : x === "weak" ? "slightly " : "") + y.toLowerCase() + " westerlies").replace(/ (Negative|Positive)/, t => t.toLowerCase()) : "neutral"; }
}

// ---- wind ----
function drawWind() {
  const W = city.wind, n = W.real.length, edge = i => (i ? (2 * i - 0.5) * 0.5144 : 0), F = v => 1 - Math.exp(-((v / W.a) ** W.k)), curve = W.real.map((_, i) => F(edge(i + 1)) - F(edge(i))), svg = $("windbars"), f = frame(svg, 0, n, 0, Math.max(...W.real, ...W.made, ...curve) * 108, { left: 40 }), w = (f.w - 50) / n;
  $("windhead").textContent = `Does ${city.name}’s wind follow a Weibull curve?`;
  svg.innerHTML = f.s + W.real.map((v, i) => `<rect x="${f.X(i) + w * .12}" width="${w * .36}" y="${f.Y(v * 100)}" height="${f.Y(0) - f.Y(v * 100)}" fill="var(--cool)"/><rect x="${f.X(i) + w * .52}" width="${w * .36}" y="${f.Y(W.made[i] * 100)}" height="${f.Y(0) - f.Y(W.made[i] * 100)}" fill="var(--hot)"/>`).join("") + line(curve.map((v, i) => [f.X(i + .5), f.Y(v * 100)]), "var(--ink)", 2) + W.real.map((_, i) => (i % Math.ceil(n / 7) ? "" : `<text x="${f.X(i + .5)}" y="${f.base}" text-anchor="middle">${i ? Math.round((edge(i) + edge(i + 1)) / 2 * kmh) : "calm"}</text>`)).join("");
  $("windnote").textContent = `Share of the time at each speed, %, by speed in km/h. Blue is the record, red is the simulation, and the line is the Weibull curve that best fits the record. Its shape number is ${W.k.toFixed(1)}${W.kmade ? ` for the record and ${W.kmade.toFixed(1)} for the simulation` : ""}.`;
}

// ---- where the wind comes from ----
let when = "all", roseMonth = -1;
const TIMES = { all: ["All day", 0, 8], dawn: ["Morning", 2, 4], noon: ["Afternoon", 4, 6], dusk: ["Evening", 6, 8], night: ["Night", 0, 2] };
/* The share of time from 16 directions and the average speed, for some months and hours of the day. */
function roseOf(S, months, [, a, b]) { const out = new Array(16).fill(0); let speed = 0, n = 0; for (const m of months) for (let k = a; k < b; k++) { for (let i = 0; i < 16; i++) out[i] += S.rose[(m * 8 + k) * 16 + i]; speed += S.blow[m * 8 + k]; n++; } return { share: out.map(v => v / n), speed: speed / n }; }
/* The main direction of a rose, if it has one: the eighth of the compass with the most wind, and how much. */
function mainly(R) { const e = POINTS.map((_, i) => R.share[i * 2] + (R.share[(i * 2 + 1) % 16] + R.share[(i * 2 + 15) % 16]) / 2), i = e.indexOf(Math.max(...e)); return [POINTS[i], e[i]]; }
function drawRose() {
  const ok = stats && stats.then.rose && city && stats.key === city.key; $("rosebox").hidden = !ok; $("norose").hidden = ok || !stats || !city || stats.key !== city.key; if (!ok || tab !== "climate") return;
  const all = [...Array(12).keys()], R = roseOf(stats.then, roseMonth < 0 ? all : [roseMonth], TIMES[when]), top = Math.max(0.12, ...R.share), svg = $("rose"), C = 150, big = 112, step = top > 0.4 ? 0.2 : top > 0.2 ? 0.1 : 0.05; let s = "";
  for (let v = step; v <= top + 1e-9; v += step) s += `<circle cx="${C}" cy="${C}" r="${big * Math.sqrt(v / top)}" fill="none" stroke="var(--line)"/><text x="${C + 4}" y="${C - big * Math.sqrt(v / top) - 3}" style="font-size:11px">${Math.round(v * 100)}%</text>`;
  R.share.forEach((v, i) => { const q = big * Math.sqrt(v / top), a = (i * 22.5 - 90 - 9) * Math.PI / 180, b = (i * 22.5 - 90 + 9) * Math.PI / 180; s += `<path d="M${C} ${C}L${C + q * Math.cos(a)} ${C + q * Math.sin(a)}A${q} ${q} 0 0 1 ${C + q * Math.cos(b)} ${C + q * Math.sin(b)}Z" fill="var(--cool)"/>`; });
  [["N", 0, -1], ["E", 1, 0], ["S", 0, 1], ["W", -1, 0]].forEach(([t, x, y]) => (s += `<text class="b" x="${C + x * 132}" y="${C + y * 132 + 5}" text-anchor="middle">${t}</text>`)); svg.innerHTML = s;
  $("rosetimes").innerHTML = Object.entries(TIMES).map(([k, t]) => `<button data-w="${k}" aria-pressed="${k === when}">${t[0]}</button>`).join("");
  const month = roseMonth < 0 ? "Over the year" : `In ${LONGMON[roseMonth]}`, [w, share] = mainly(R), hour = { all: "", dawn: " between 6 am and noon", noon: " between noon and 6 pm", dusk: " after 6 pm", night: " before 6 am" }[when];
  const text = `${month}, the wind${hour} ${share < 0.2 ? "comes from all around, with no strong favourite" : `comes most often from the ${w}, ${Math.round(share * 100)}% of the time`}. It averages ${Math.round(R.speed * kmh)} km/h.`;
  const hot = numbers.max.indexOf(Math.max(...numbers.max)), am = mainly(roseOf(stats.then, [hot], TIMES.dawn)), pm = mainly(roseOf(stats.then, [hot], TIMES.noon));
  $("rosetext").textContent = text; $("roseturn").textContent = am[0] !== pm[0] && am[1] > 0.24 && pm[1] > 0.24 ? `The wind turns with the day here. On a usual ${LONGMON[hot]} morning it is mostly from the ${am[0]}, and by afternoon from the ${pm[0]}.` : "";
}

// ---- the city's climate ----
const typeAt = (c, y) => { const g = growth(c, y); return Engine.climateType(numbers.max.map((v, m) => (v + numbers.min[m] + (c.warm.max[m] + c.warm.min[m]) * g) / 2), numbers.rain.map((v, m) => v * Math.exp(c.rain.month[m] * g)), numbers.lat); };
function drawClimate() {
  if (tab === "climate") { drawPrints(); drawSince(); }
  const y = +$("year").value, a = typeAt(city, NOW), b = typeAt(city, y), K = KOPPEN[a] || ["Cold climate", ""], R = city.rain;
  $("climhead").textContent = "The science of " + city.name + "’s climate";
  $("climtype").textContent = `${K[0]} (Köppen ${a})`; $("kind").textContent = `${K[0]} climate (Köppen ${a})`;
  $("kophead").textContent = `${K[0]} climate`; $("koptext").textContent = `${K[1]} In the Köppen system, the standard way to sort the world’s climates, ${city.name} is type ${a}. The letters mean:`;
  $("letters").innerHTML = letters(a).map(l => `<li><b>${l[0]}</b><span>${l[1]}</span></li>`).join("");
  const pct = Math.round(100 * (Math.exp(R.year[0]) - 1)), sure = R.agree >= 0.8 ? `Climate models mostly agree it gets ${pct < 0 ? "drier" : "wetter"}: yearly rain ${pct < 0 ? "falls" : "rises"} about ${Math.abs(pct)}% for each 1 °C the world warms.` : "Climate models disagree on whether it gets wetter or drier.";
  $("climshift").textContent = (y > NOW ? (a === b ? `In ${y} on this path it keeps the same type, only warmer. ` : `By ${y} on this path it crosses into a different type: ${typeName(b).toLowerCase().replace("mediterranean", "Mediterranean")} (${b}). ${(KOPPEN[b] || ["", ""])[1]} `) : "") + sure;
  const L = numbers.lat, A = Math.abs(L), north = L >= 0, noon = d => Math.round(90 - Math.abs(A - d)), hrs = d => Engine.daylight(A, d), hm = v => `${Math.floor(v)} h ${String(Math.round(v % 1 * 60) % 60).padStart(2, "0")} min`, km = Math.round(A * 111.2 / 10) * 10;
  $("lathead").textContent = A < 0.5 ? "Right on the equator" : `${A.toFixed(1)}° ${north ? "north" : "south"} of the equator`;
  $("lattext").textContent = `That is about ${km.toLocaleString("en-AU")} km from the equator, in the ${north ? "northern" : "southern"} hemisphere, at longitude ${Math.abs(city.lon).toFixed(1)}° ${city.lon < 0 ? "west" : "east"}. ` + (A < 23.4 ? `It is in the tropics, where the sun is high all year. Days last from ${hm(hrs(355))} to ${hm(hrs(172))}, so the seasons differ little in warmth.` : `Summer falls in ${north ? "June to August" : "December to February"}. The noon sun climbs to ${noon(23.4)}° above the horizon in midsummer but only ${noon(-23.4)}° in midwinter. The longest day has ${hm(hrs(172))} of daylight and the shortest ${hm(hrs(355))}. That gap is what makes the seasons.`);
  const Z = D.zonal, z = Z.lat.reduce((q, l, i) => (Math.abs(l - L) < Math.abs(Z.lat[q] - L) ? i : q), 0), ratio = Z.mean[z];
  $("latwarm").textContent = `Averaged around the globe, places at this latitude warm by about ${ratio.toFixed(1)} °C for each 1 °C of world warming. ${city.name} itself is projected to warm by ${city.warm.mean.toFixed(1)} °C. ${city.climate.why || ""}`;
  drawGlobe(); drawRainYear();
}
function drawGlobe() {
  const svg = $("globe"), w = svg.clientWidth || 500, h = 300, R = 128, cx = w / 2 - 30, cy = h / 2, at = l => [Math.sin(l * Math.PI / 180) * R, Math.cos(l * Math.PI / 180) * R];
  const ring = (l, c, wd, dash, label, cls = "") => { const [y, x] = at(l); return `<line x1="${cx - x}" x2="${cx + x}" y1="${cy - y}" y2="${cy - y}" stroke="${c}" stroke-width="${wd}" ${dash}/>` + (label ? `<text class="${cls}" x="${cx + R + 12}" y="${cy - y + 5}">${label}</text>` : ""); };
  const L = numbers.lat, near = [66.6, 23.4, 0, -23.4, -66.6].map((l, i) => [l, ["Arctic Circle", "Tropic", "Equator", "Tropic", "Antarctic Circle"][i]]);
  svg.innerHTML = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="var(--bg)" stroke="var(--soft)"/>` + near.map(([l, t]) => ring(l, "var(--line)", l ? 1 : 2, l ? 'stroke-dasharray="4 4"' : "", Math.abs(l - L) < 9 ? "" : t)).join("") + ring(L, "var(--hot)", 3, "", esc(city.name), "b") + `<circle cx="${cx}" cy="${cy - at(L)[0]}" r="6" fill="var(--hot)" stroke="var(--bg)" stroke-width="2"/>`;
}
function drawRainYear() {
  const svg = $("rainyear"), y = +$("year").value, now = numbers.rain, g = growth(city, y), then = now.map((v, m) => v * Math.exp(city.rain.month[m] * g)), f = frame(svg, 0, 12, 0, Math.max(10, ...now, ...then) * 1.05, { left: 40 }), w = (f.w - 50) / 12;
  { const all = now.reduce((a, b) => a + b, 0), top = now.indexOf(Math.max(...now)), low = now.indexOf(Math.min(...now)), three = i => now[i] + now[(i + 1) % 12] + now[(i + 2) % 12], best = Array.from({ length: 12 }, (_, i) => i).reduce((a, i) => (three(i) > three(a) ? i : a)), share = Math.round(100 * three(best) / Math.max(1, all)); $("rainsay").textContent = all < 30 ? "It hardly ever rains here." : share >= 38 ? `${share}% of the year’s rain falls in three months, ${LONGMON[best]} to ${LONGMON[(best + 2) % 12]}. ${LONGMON[low]} is usually the driest month.` : `Rain is spread fairly evenly through the year. ${LONGMON[top]} is usually the wettest month and ${LONGMON[low]} the driest.`; }
  $("rainnote").textContent = "Usual rain each month, mm." + (y > NOW ? ` Bars are today. The red line is the middle climate model’s projection for ${y}.` : "");
  svg.innerHTML = f.s + MON.map((m, i) => `<rect x="${f.X(i) + w * .14}" width="${w * .72}" y="${f.Y(now[i])}" height="${f.Y(0) - f.Y(now[i])}" rx="3" fill="var(--cool)" opacity=".75"><title>${m}: ${Math.round(now[i])} mm</title></rect>` + (y > NOW ? `<line x1="${f.X(i) + w * .06}" x2="${f.X(i) + w * .94}" y1="${f.Y(then[i])}" y2="${f.Y(then[i])}" stroke="var(--hot)" stroke-width="3"/>` : "") + `<text x="${f.X(i + .5)}" y="${f.base}" text-anchor="middle">${f.w < 480 ? m[0] : m}</text>`).join("");
}

// ---- the dials ----
function drawDials() {
  $("dials").innerHTML = Object.entries(DIALS).map(([k, d]) => `<label><span>${d[0]}<output id="o-${k}"></output></span><input type="range" id="d-${k}" min="${d[1]}" max="${d[2]}" step="${d[3]}" value="${dials[k] || 0}"><small>${d[7]}</small></label>`).join(""); nameDials();
}
/* Everything the mixer shows that does not wait for the model. */
let scene = "";
function drawMixer() {
  $("nudges").innerHTML = NUDGES.map(([icon, name, k, by], i) => { const v = dials[k] || 0, on = v * by > 0; return `<button data-i="${i}" aria-pressed="${on}">${icon} ${name}${on && !["sun", "humid", "storm"].includes(k) ? `<b>${k === "warm" ? DIALS[k][6](v) : (v > 0 ? "+" : "−") + Math.abs(v) + "%"}</b>` : ""}</button>`; }).join("");
  $("presets").innerHTML = Object.entries(PRESETS).map(([k, p]) => `<button data-p="${k}" aria-pressed="${k === scene}">${p.icon} ${k}</button>`).join("");
  $("events").innerHTML = OCEANS.map(([name, k, by], i) => `<button data-i="${i}" aria-pressed="${(cycles[k] || 0) * by > 0}">${name}</button>`).join("");
  if (last) drawJumps();
  $("unmix").disabled = !tweaked(); $("mixname").textContent = mixName();
  $("ocean").textContent = city ? Object.keys(CYCLES).filter(k => cycles[k]).map(cycleText).join(" ") || "El Niño, La Niña and the Indian Ocean dipole push the weather in some places and barely touch others. Tap one to see what the records say here." : "";
}
function mixName() {
  if (guess) return `Best guess for ${OUTLOOK.year}`;
  if (scene) return PRESETS[scene].name;
  const size = (k, v) => Math.abs(v) / (CYCLES[k] ? 3 : v > 0 ? DIALS[k][2] : -DIALS[k][1]), on = [...Object.entries(dials), ...Object.entries(cycles)].filter(e => e[1]).sort((a, b) => size(...b) - size(...a));
  if (!on.length) return "No changes yet"; const word = ([k, v], i) => WORDS[k][+(v > 0)][i]; return "The " + (on[1] ? word(on[1], 0) + " " : "") + word(on[0], 1);
}
/* Call after any change to the mix. */
function mixed(o = {}) {
  leaveGuess();
  scene = o.scene || ""; kind = ""; for (const k in DIALS) $("d-" + k).value = dials[k] || 0; if (city) for (const k in CYCLES) $("c-" + k).value = cycles[k] || 0;
  nameDials(); nameCycles(); drawMixer(); named(); $("mixtext").classList.add("stir"); if (o.pick) { view = 0; $("years").value = 1; unusual(o.pick); } else request(o.wait || 0);
}
/* The best guess is a setting of its own. Touching any dial, or the year, goes back to the ordinary page. */
function leaveGuess() { if (!guess) return; guess = false; if (+$("year").value === OUTLOOK.year) $("year").value = NOW; drawGuess(); }
function setGuess(on) {
  if (on === guess) return; kind = ""; if (on) { dials = {}; cycles = {}; mixed(); guess = true; $("path").value = "ssp245"; $("year").value = OUTLOOK.year; } else leaveGuess();
  named(); address(); drawMixer(); drawWorld(); drawClimate(); drawTwins(); drawGuess(); request();
}
function drawGuess() {
  if (!city || !PAGES.whatif.guess) return; $("guessgo").disabled = !seasonal; if (!seasonal) { loadSeasonal().then(drawGuess); if (page !== "guess") return; }
  const c = city.cycles && city.cycles.nino, name = city.name.replace(/ \(.*/, ""), T = leans().total, wet = leans().rain, top = v => v.reduce((b, x, m) => (Math.abs(x) > Math.abs(v[b]) ? m : b), 0), a = top(T), b = top(wet), parts = [];
  if (Math.abs(T[a]) >= 0.2) parts.push(`${LONGMON[a]} leans most, about ${Math.abs(T[a]).toFixed(1)} °C ${T[a] > 0 ? "warmer" : "cooler"} than usual.`); if (Math.abs(wet[b]) >= 0.08) parts.push(`Past El Niños suggest about ${Math.round(100 * Math.abs(wet[b]))}% ${wet[b] > 0 ? "more" : "less"} rain in ${LONGMON[b]}.`);
  $("guesshere").textContent = parts.length ? `${parts.join(" ")} Luck in the weather can easily outweigh that.` : `The outlooks hardly lean either way in ${name}, so this guess is close to an ordinary year in today’s climate.`;
  const most = Math.max(1, ...T.map(Math.abs)), up = Math.max(0, ...T) / most * 60, down = Math.max(0, ...T.map(v => -v)) / most * 60, say = v => (Math.abs(v) < 0.05 ? "0" : (v > 0 ? "+" : "−") + Math.abs(v).toFixed(1));
  $("guessbars").innerHTML = T.map((v, m) => `<div><i style="height:${(up + 18).toFixed(0)}px">${v >= -0.05 ? say(v) : ""}<b style="height:${(Math.max(0, v) / most * 60).toFixed(1)}px"></b></i><i class="low" style="height:${(down + (down > 3 ? 18 : 4)).toFixed(0)}px"><b style="height:${(Math.max(0, -v) / most * 60).toFixed(1)}px"></b>${v < -0.05 ? say(v) : ""}</i><span>${LONGMON[m][0]}</span></div>`).join(""); $("guessbars").setAttribute("aria-label", "How far each month leans, °C: " + T.map((v, m) => `${LONGMON[m]} ${say(v)}`).join(", "));
  $("guessgo").textContent = guess ? "Go back to usual" : `Show ${name} in ${OUTLOOK.year}`; $("guessgo").classList.toggle("main", !guess); $("guessout").hidden = !guess;
}
// ---- the season ahead: the report itself is written by season.js ----
let season = { ask: 0, key: "", report: null, official: null };
const placeName = () => city.name.replace(/ \(.*/, "");
async function drawSeason() {   // asks the worker for the season, unless this place's report is already there
  if (!city || !PAGES.future.season) return; const key = city.key + (edited ? JSON.stringify(numbers) : ""); if (season.key === key) { if (season.report && season.shown !== seasonLook()) showSeason(); return; }
  season.key = key; season.report = null; const id = ++season.ask; clearSeason(); const M = season.official.months.map(m => LONGMON[m]); $("seasonhero").innerHTML = `<section class="sky wait"><div><h1>The season ahead in ${esc(placeName())}</h1><p class="when">${M[0]} to ${M[2]} ${season.official.year}</p></div></section>`; $("seasonhero").querySelector("div").append($("seasonacts")); $("seasonwhen").textContent = "Working out 120 possible seasons…"; $("seasonpdf").disabled = true; $("seasonnote").textContent = "";
  try { await loadSeasonal(); } catch (e) { if (id === season.ask) { season.key = ""; $("seasonwhen").textContent = "The outlooks did not load. Check the connection and open this page again."; if (waiting) request(); } return; }
  if (id !== season.ask) return; const close = D.cities.concat(AIR).reduce((a, p) => (kmBetween(p, city) < kmBetween(a, city) ? p : a)); $("toweeks").hidden = close.country !== "Australia"; season.more = Season.load(city, season.official.months, 45, close.key, close.country); season.more.catch(() => {});   // the forecasts load while the weather is being made; gotSeason() deals with a failure
  const base = baseWorld(city, "ssp245"), nino = OUTLOOK.nino.map(v => v / OUTLOOK.unit);
  worker.postMessage({ type: "season", id, key: city.key, lat: city.lat, numbers, trim: edited ? null : city.trim, year: season.official.year, months: season.official.months, changes: [Freak.climate(Engine, city, numbers, Freak.past(city, 1991, 2020)), Engine.changes(city, numbers, world(NOW, "ssp245") - base), Engine.changes(city, numbers, OUTLOOK.world - base, { months: leans().months, wet: leans().wet }, { nino })] });
}
async function gotSeason(m) {
  if (m.id !== season.ask) return; const lean = { temp: leans().total, rain: leans().rain };
  let more; try { more = await season.more; } catch (e) { if (m.id === season.ask) { season.key = ""; $("seasonwhen").textContent = "The forecasts did not load. Check the connection and open this page again."; if (waiting) request(); } return; }
  if (m.id !== season.ask) return; const R = season.report = Season.report(Object.assign({}, city, { numbers }), placeName(), m, more, season.official, lean, Date.now());
  $("seasonwhen").textContent = `Updated ${R.issued}. Refreshed about once a month.`; $("msg").textContent = ""; await showSeason(); $("seasonpdf").disabled = false; if (waiting) request();
}
const seasonLook = () => [$("seasonout").clientWidth, getComputedStyle(document.body).backgroundColor].join();
function clearSeason() { $("twinslot").append($("far"), $("seasonacts")); $("seasonout").innerHTML = ""; $("seasonhero").innerHTML = ""; }   // the twin and the buttons outlive each report
async function showSeason() {
  const R = season.report; season.shown = seasonLook(); $("twinslot").append($("far")); await Season.show($("seasonout"), R, esc); if (R !== season.report) return;
  const sky = $("seasonout").querySelector(".sky"), words = document.createElement("div"), map = document.createElement("div"); map.append(sky.querySelector("#skymap"), sky.querySelector(".skykey")); words.append(...sky.children); words.querySelector(".lead").after($("seasonacts")); sky.append(words, map); $("seasonhero").replaceChildren(sky); seatTwin();
}
/* The next few weeks have a page of their own. They need no simulation, so they appear as soon as the files arrive. */
let soon = { ask: 0, key: "", report: null, look: "" };
const weeksLook = () => [$("weeksout").clientWidth, getComputedStyle(document.body).backgroundColor].join();
async function drawWeeks() {
  if (!city) return; const key = [city.key, Math.floor(Date.now() / 864e5), edited ? JSON.stringify(numbers) : ""].join(), name = placeName(); if (soon.key === key) { if (soon.report && soon.look !== weeksLook()) { soon.look = weeksLook(); Season.leaves($("weeksout"), soon.report, esc); } return; }
  const id = ++soon.ask, me = city, say = (h, t) => { $("weekshead").textContent = h; $("weeksnote").textContent = t; }; soon.key = key; soon.report = null; $("weeksout").innerHTML = ""; $("weekspdf").disabled = true; $("weekspdf").hidden = false; say(`The next few weeks in ${name}`, "Fetching the newest forecast…");
  try {
    await airReady; if (id !== soon.ask) return; const close = D.cities.concat(AIR).reduce((a, p) => (kmBetween(p, me) < kmBetween(a, me) ? p : a)), R = await Season.soon(Object.assign({}, me, { numbers }), name, 45, close.key, close.country, Date.now()); if (id !== soon.ask) return;
    if (!R) { $("weekspdf").hidden = true; return say(`The next few weeks in ${name}`, close.country === "Australia" ? "The newest forecast has not reached us, and the last one is too old to use. Please try again tomorrow." : "This page covers Australia only for now. The next few months cover everywhere."); }
    soon.report = R; soon.look = weeksLook(); say(`The next few weeks in ${name}`, "Updated every day."); Season.leaves($("weeksout"), R, esc); $("weekspdf").disabled = false;
  } catch (e) { if (id === soon.ask) { soon.key = ""; say(`The next few weeks in ${name}`, "The forecast did not load. Check the connection and open this page again."); } }
}
async function savePdf(R, button, note, file) {
  if (!R) return; $(button).disabled = true; $(note).textContent = "Making the PDF…";
  try { const b = await Season.pdf(R, location.href), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `${file}-${R.name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "report"}.pdf`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); $(note).textContent = "Saved to your downloads."; }
  catch (e) { $(note).textContent = e.message; } $(button).disabled = false;
}
// ---- how freak was that? The odds come from freak.js ----
let freak = { kind: "hot", run: 3, x: null, key: "" };
const FREAK = { hot: ["°C or more", 0.5], cold: ["°C or colder", 0.5], wet: ["mm or more", 5] };
function freakSpan() {   // the slider's ends: from an ordinary year to well past the record
  const F = city.freak, i = Freak.RUNS.indexOf(freak.run), [m, s] = F[freak.kind][i], st = FREAK[freak.kind][1], top = (F.top[freak.kind + freak.run] || [])[0], cold = freak.kind === "cold", lo = cold ? Math.min(m - 6 * s, (top ?? 99) - 3) : Math.max(freak.kind === "wet" ? 1 : -99, m - 2 * s), hi = cold ? m + 2 * s : Math.max(m + (freak.kind === "wet" ? 10 : 6) * s, (top ?? -99) * (freak.kind === "wet" ? 1.25 : 1) + 3);
  return [Math.floor(lo / st) * st, Math.ceil(hi / st) * st, st];
}
const freakNum = v => (freak.kind === "wet" ? Math.round(v) : +v.toFixed(1)).toString().replace("-", "−");
function oneIn(p) {   // odds in words
  if (p < 0.001) return "Rarer than 1 in 1,000 years"; if (p >= 0.95) return "Nearly every year"; if (p > 0.4) return `${Math.round(p * 10)} years in 10`;
  const n = 1 / p; return `1 in ${n < 10 ? Math.round(n) : n < 100 ? Math.round(n / (n < 30 ? 1 : 5)) * (n < 30 ? 1 : 5) : Math.round(n / (n < 300 ? 10 : 50)) * (n < 300 ? 10 : 50)} years`;
}
const freakYears = p => { const n = 1 / p; return p < 0.001 ? "over 1,000" : n < 10 ? n.toFixed(n < 3 ? 1 : 0) : n < 30 ? Math.round(n).toString() : n < 100 ? (Math.round(n / 5) * 5).toString() : (Math.round(n / 50) * 50 || 50).toLocaleString("en-AU"); };
function drawFreak() {
  if (!city) return; const F = city.freak; $("freakbox").hidden = !F; $("freaknone").hidden = !!F; if (!F) return;
  const kind = freak.kind, [unit] = FREAK[kind], rec = F.top[kind + freak.run], name = city.name.replace(/ \(.*/, ""), runs = freak.run, i = Freak.RUNS.indexOf(runs), id = city.key + kind + runs;
  const [lo, hi, st] = freakSpan(); if (freak.key !== id) { freak.key = id; const [m, s] = F[kind][i]; freak.x = rec ? rec[0] : kind === "cold" ? m - 2.5 * s : m + 2.5 * s; if (!rec) freak.x = Math.round(freak.x / st) * st; }
  $("freakkind").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.k === kind)); $("freakruns").innerHTML = Freak.RUNS.map(r => `<button data-r="${r}" aria-pressed="${r === runs}">${r === 1 ? (kind === "cold" ? "1 night" : "1 day") : r + (r === runs ? (kind === "wet" ? " days in all" : " in a row") : "")}</button>`).join("");
  const at = $("freakat"); at.min = lo; at.max = hi; at.step = st; at.value = freak.x; const mark = `${freakNum(freak.x)} ${unit}`;
  $("freakx").textContent = kind === "wet" ? `${mark} in ${runs === 1 ? "a day" : runs + " days"}` : kind === "hot" ? (runs === 1 ? `A day of ${mark}` : `${runs} days in a row of ${mark}`) : runs === 1 ? `A night of ${mark}` : `${runs} nights in a row of ${mark}`;
  $("freakrec").hidden = !rec || Math.abs(rec[0] - freak.x) < 0.05; if (rec) $("freakrec").textContent = `Use the ${kind === "wet" ? "wettest" : kind === "hot" ? "hottest" : "coldest"} measured: ${freakNum(rec[0])} ${kind === "wet" ? "mm" : "°C"}, ${rec[1]}`;
  const mean = city.warm.mean, P = Freak.past(city, 1951, 1980), g0 = growth(city, NOW), g1 = growth(city, 2050), now = { here: g0 * mean, world: g0 }, ahead = { here: g0 * mean, world: g1, from: Engine.changes(city, numbers, g0), to: Engine.changes(city, numbers, g1) };
  const O = [P, now, ahead].map(w => Freak.odds(city, numbers, kind, runs, freak.x, w)), T = [["1951–1980", "your grandparents’ climate"], ["Now", "today’s climate"], ["2050", { ssp126: "with strong emission cuts", ssp245: "on a middle path", high: "with high emissions", ssp585: "with very high emissions" }[$("path").value]]];
  $("freakodds").innerHTML = O.map((o, k) => `<div${k === 1 ? ' class="on"' : ""}><span>${T[k][0]}</span><b>${oneIn(o.p)}</b><small>${o.p > 0.4 ? "" : o.hi < 0.0015 ? "Even at best, about 1 in 1,000 or rarer." : `Could be 1 in ${freakYears(o.hi)} to ${o.lo < 0.001 ? "over 1,000" : "1 in " + freakYears(o.lo)}.`}</small><canvas width="150" height="240" role="img" aria-label="${Math.round(o.p * 1000)} of 1,000 possible years"></canvas></div>`).join("");
  const css = getComputedStyle(document.documentElement), ink = document.createElement("i"); document.body.append(ink); const col = v => { ink.style.color = `var(${v})`; return getComputedStyle(ink).color; }, on = col("--hot"), off = col("--line"); 
  if (!drawFreak.order) { let s = 77; const u = () => (s = (s * 16807) % 2147483647) / 2147483647; drawFreak.order = Array.from({ length: 1000 }, (_, q) => [u(), q]).sort((a, b) => a[0] - b[0]).map(v => v[1]); }
  $("freakodds").querySelectorAll("canvas").forEach((c, k) => { const g = c.getContext("2d"), hit = new Set(drawFreak.order.slice(0, Math.round(O[k].p * 1000))); for (let q = 0; q < 1000; q++) { g.fillStyle = hit.has(q) ? on : off; g.fillRect(q % 25 * 6, Math.floor(q / 25) * 6, 5, 5); } }); ink.remove();
  const [a, b, c] = O.map(o => o.p), ratio = (p, q) => { const r = p / q; return r >= 20 ? "more than 20 times" : r >= 9.5 ? `about ${Math.round(r / 5) * 5} times` : r >= 2.6 ? `about ${Math.round(r)} times` : r >= 1.75 ? "about twice" : r >= 1.25 ? "about one and a half times" : ""; };
  const what = rec && Math.abs(rec[0] - freak.x) < 0.05 ? `It happened in ${rec[1]}, the ${kind === "wet" ? "wettest" : kind === "hot" ? "hottest" : "coldest"} on this record. For today’s climate, that is ` : `In ${name}’s climate today, that is `;
  $("freaksay").textContent = what + (b < 0.001 ? "a true freak." : b < 0.01 ? "a real freak." : b < 0.05 ? "rare." : b < 0.2 ? "unusual, but no freak." : "nothing special.") + " " + (b > 0.6 && a > 0.6 ? "" : a < 0.0003 && b < 0.0003 ? "" : a < 0.0003 && b >= 0.001 ? "In your grandparents’ climate it was next to impossible." : ratio(b, a) ? `It is ${ratio(b, a)} as likely now as in your grandparents’ climate${ratio(b, a).startsWith("more") ? ", or close to that" : ""}.` : ratio(a, b) ? `It was ${ratio(a, b)} as likely in your grandparents’ climate.` : "Its odds have hardly changed since your grandparents’ day.").replace(", or close to that", "");
  const r = kind === "wet" ? 1 : 0; $("freaknote").textContent = F.n[r] ? `From ${F.n[r]} full years between ${F.yrs[r][0]} and ${F.yrs[r][1]}, measured ${F.km[r] ? `${F.km[r] < 1.5 ? "about a kilometre" : Math.round(F.km[r]) + " km"} from here` : "here"}, set against the spread at other records nearby.` : `No long ${r ? "rain gauge" : "temperature record"} is close by, so this leans on the page’s own model and is much rougher.`;
}
function surprise() {   // two or three ingredients, strong enough to notice but short of the ends of the dials
  const take = (list, n) => list.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).slice(0, n).map(v => v[1]); dials = {}; cycles = {};
  const lead = take(["warm", "rain", "wind", "swings"], 1);
  for (const k of lead.concat(take(Object.keys(DIALS).filter(k => k !== lead[0]), 1 + (Math.random() < 0.5)))) { const [, lo, hi, step] = DIALS[k], v = (0.35 + 0.4 * Math.random()) * (Math.random() < 0.5 ? lo : hi); dials[k] = Math.round(v / step) * step; }
  if (Math.random() < 0.35) { const [, k, by] = take(OCEANS, 1)[0]; cycles[k] = by; } mixed();
}
function drawPair() {   // the usual year above the mixed one, in the same colours
  if (tab !== "weather" || !last) return; const n = daysIn(view);
  for (const [id, key] of [["s-now", "now"], ["s-mix", "values"]]) { const c = $(id), g = c.getContext("2d"), v = part(key); c.width = n; const im = g.createImageData(n, 48); for (let d = 0; d < n; d++) for (let h = 0; h < 48; h++) { const q = colour(v[d * 48 + h]), i = 4 * (h * n + d); im.data[i] = q[0]; im.data[i + 1] = q[1]; im.data[i + 2] = q[2]; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); }
}
/* The mix in words, and the place whose real climate it is closest to. */
async function drawMix() {
  if (tab !== "weather" || !stats || stats.key !== city.key) return; $("whatbox").hidden = !(tweaked() || +$("year").value > NOW); const t = stats.then, n = stats.now, S = stats, me = city.name.replace(/ \(.*/, "");
  const top = Math.max(10, ...t.rainMonth, ...n.rainMonth), f = frame($("mixrain"), 0, 12, 0, top * 1.05, { left: 42 }), bar = (m, off, v, c) => `<rect x="${f.X(m + off)}" width="${(f.X(1) - f.X(0)) * 0.36}" y="${f.Y(v)}" height="${f.Y(0) - f.Y(v)}" fill="${c}"/>`;
  $("mixrain").innerHTML = f.s + MON.map((name, m) => bar(m, 0.12, n.rainMonth[m], "var(--soft)") + bar(m, 0.5, t.rainMonth[m], "var(--cool)") + `<text x="${f.X(m + 0.5)}" y="${f.base}" text-anchor="middle">${innerWidth < 600 ? name[0] : name}</text>`).join("");
  if (waiting || S.id !== ask) return; const settled = () => $("mixtext").classList.remove("stir");
  if (!tweaked()) { settled(); $("mixtext").textContent = `This is ${me} as usual. Tap a change above, as often as you like, and see what it does here.`; return; }
  const say = [], lift = k => (dials[k] ? 1 : 0), whole = v => v.toFixed(0).replace(/^-0$/, "0").replace("-", "−"), damp = t.humidity - n.humidity, d = t.top - n.top, c = t.low - n.low, rain = n.rain > 1 ? t.rain / n.rain - 1 : 0, heat = Math.round(t.heat - n.heat), w = n.wind > 0 ? t.wind / n.wind - 1 : 0, sun = Math.round(t.sun - n.sun);
  if (Math.abs(d) >= 0.5 && whole(t.top) !== whole(n.top)) say.push([Math.abs(d) / 3, `the hottest day of the year usually reaches ${whole(t.top)} °C instead of ${whole(n.top)} °C`]);
  if (Math.abs(c) >= 0.5 && whole(t.low) !== whole(n.low)) say.push([Math.abs(c) / 4, `the coldest night ${c > 0 ? "only drops" : "drops"} to ${whole(t.low)} °C instead of ${whole(n.low)} °C`]);
  if (Math.abs(heat) >= 3) say.push([Math.abs(heat) / 15, heat > 0 ? `heatwaves take up ${heat} more days a year` : t.heat < 1 ? "heatwaves all but vanish" : `heatwaves take up ${-heat} fewer days a year`]);
  if (Math.abs(rain) >= 0.04) say.push([lift("rain") + Math.abs(rain) * 3, `the year brings ${Math.round(Math.abs(rain) * 100)}% ${rain > 0 ? "more" : "less"} rain`]);
  if (Math.abs(w) >= 0.05) say.push([lift("wind") + Math.abs(w) * 2, `the wind blows ${Math.round(Math.abs(w) * 100)}% ${w > 0 ? "harder" : "softer"}`]);
  const bolts = Math.round(t.thunder - n.thunder); if (Math.abs(bolts) >= 2) say.push([lift("storm") + Math.abs(bolts) / 20, `there are ${Math.abs(bolts)} ${bolts > 0 ? "more" : "fewer"} days of thunder a year`]);
  if (Math.abs(sun) >= 80) say.push([lift("sun") + Math.abs(sun) / 500, `there are ${Math.abs(sun).toLocaleString("en-AU")} ${sun > 0 ? "more" : "fewer"} hours of sun`]);
  if (Math.abs(damp) >= 4) say.push([lift("humid") + Math.abs(damp) / 12, `the air feels ${damp > 0 ? "stickier" : "crisper"}`]);
  say.sort((a, b) => b[0] - a[0]); const L = say.slice(0, 3).map(v => v[1]), text = L.length ? `${guess ? `In a ${OUTLOOK.year} like this in ${me}` : `In this ${me}`}, ${L.length > 1 ? L.slice(0, -1).join(", ") + " and " + L[L.length - 1] : L[0]}.` : guess ? `The outlook makes only a small difference to ${me}’s year.` : `These changes barely alter ${me}.`;
  const T = await loadTwins(); await airReady; if (S !== stats || !tweaked()) return; let like = "";
  if (T) {
    const [gap, k] = alike(T, 0, { max: t.max, min: t.min, rain: t.rainMonth })[0], p = rowOf(k);
    if (p) like = gap > 3 ? " No real place in the library has a climate like it." : kmBetween(p, city) < 150 ? ` Its usual months are still most like ${me}.` : ` Its usual months feel most like ${fullName(p)}.`;
  }
  if (waiting || S.id !== ask) return; settled(); $("mixtext").textContent = text + like; $("guesstext").textContent = text;
}
function drawJumps() { const none = !part("bolt").some(v => v); const b = $("spots").querySelector("[data-j=storm]"); if (b) b.hidden = none; }   // some years have no thunder
function peakOf(k) { const [, , key, sign] = JUMPS[k], v = part(key); let at = 0; if (!sign) { for (let i = 1; i < v.length; i++) if (dropAt(v, i) > dropAt(v, at)) at = i; return at; } for (let i = 1; i < v.length; i++) if (sign * v[i] > sign * v[at]) at = i; return at; }
function nameDials() { for (const k in DIALS) $("o-" + k).value = DIALS[k][6](dials[k] || 0); }

function drawWorld() {
  const svg = $("paths"), P = $("path").value, y = +$("year").value, f = frame(svg, 2000, 2150, 0, 9, { step: 1, right: 78 }), pts = (p, w) => G[p][w].map((v, i) => [f.X(2000 + i), f.Y(v)]);
  const band = pts(P, "low").concat(pts(P, "high").reverse()).map(p => p.map(v => v.toFixed(1)).join()).join(" ");
  svg.innerHTML = f.s + `<polygon points="${band}" fill="var(--hotfill)"/>` + Object.keys(PATHS).map(p => line(pts(p, "best"), p === P ? "var(--hot)" : "var(--soft)", p === P ? 3 : 1.5) + `<text class="${p === P ? "b" : ""}" x="${f.X(2150) + 6}" y="${f.Y(G[p].best[150]) + 5}">${PATHS[p]}</text>`).join("") + [2000, 2050, 2100, 2150].map(v => `<text x="${f.X(v)}" y="${f.base}" text-anchor="middle">${v}</text>`).join("") + `<circle cx="${f.X(y)}" cy="${f.Y(world(y))}" r="6" fill="var(--hot)" stroke="var(--bg)" stroke-width="2"/><text class="b" x="${f.X(y)}" y="${f.Y(world(y)) - 14}" text-anchor="${y > 2125 ? "end" : "middle"}">${y}: ${world(y).toFixed(1)} °C</text>`;
}
// ---- since 1950: measured warming, and where two paths lead ----
let born = 0;
const deg1 = v => `${Math.abs(v).toFixed(1)} °C`;
/* Warming against the 1951-1980 average. city.since holds measured years, 1950 to 2024, in hundredths of a degree (build/since.py). */
function warmedTo(c, y, path) {   // the smoothed level in any year: a straight line through the 31 years around it, or the chosen path after the records
  const S = c.since, last = 1949 + S.length; if (y > last) { let base = 0, seen = 0; for (let k = last - 9; k <= last; k++) { base += world(k, path) / 10; seen += S[k - 1950] / 1000; } return seen + c.warm.mean * (world(y, path) - base); }
  let n = 0, a = 0, b = 0, d = 0, e = 0; S.forEach((v, i) => { const x = i + 1950 - y; if (Math.abs(x) <= 15) { const w = 1 - (Math.abs(x) / 16) ** 2; n += w; a += w * x; b += w * v / 100; d += w * x * x; e += w * x * v / 100; } }); return (b * d - a * e) / (n * d - a * a);
}
function drawSince() {
  const S = city.since, box = $("since"); const none = !S || S.length < 60; $("nosince").hidden = !none; box.hidden = none; if (none) return;
  const svg = $("sincechart"), last = 1949 + S.length, V = S.map(v => v / 100), paths = [["high", "High emissions"], ["ssp126", "Strong cuts"]], tops = paths.map(([p]) => warmedTo(city, 2100, p)), lo = Math.floor(Math.min(...V, 0) * 2 - 0.2) / 2, hi = Math.ceil(Math.max(...V, ...tops) * 2 + 0.2) / 2;
  const f = frame(svg, 1949, 2101, lo, hi, { left: 40, right: 12, step: hi - lo > 7 ? 2 : 1 }), w = (f.X(2) - f.X(1)), most = Math.max(...V.map(Math.abs));
  const bars = V.map((v, i) => `<rect x="${(f.X(1950 + i) - w * 0.42).toFixed(1)}" width="${(w * 0.84).toFixed(1)}" y="${f.Y(Math.max(v, 0)).toFixed(1)}" height="${Math.max(0.6, Math.abs(f.Y(v) - f.Y(0))).toFixed(1)}" fill="${v < 0 ? "var(--cool)" : "var(--hot)"}" opacity="${(0.35 + 0.65 * Math.abs(v) / most).toFixed(2)}"/>`).join("");
  const run = p => { const o = []; for (let y = last - 4; y <= 2100; y++) o.push([f.X(y), f.Y(warmedTo(city, Math.max(y, last + 1), p))]); return o.slice(5); };
  const mark = born ? `<line x1="${f.X(born)}" x2="${f.X(born)}" y1="14" y2="${f.base - 20}" stroke="var(--ink)" stroke-dasharray="4 4"/><text class="b" x="${f.X(born) + (born > 2000 ? -6 : 6)}" y="26" text-anchor="${born > 2000 ? "end" : "start"}">${born}: you</text>` : "";
  svg.innerHTML = f.s + bars + `<line x1="${f.X(1949)}" x2="${f.X(2101)}" y1="${f.Y(0)}" y2="${f.Y(0)}" stroke="var(--soft)"/>` + line(run("high"), "var(--hot)", 3) + line(run("ssp126"), "var(--ink)", 3, 'stroke-dasharray="7 5"') + paths.map(([, name], i) => `<text class="b" x="${f.X(2099)}" y="${f.Y(tops[i]) + (i ? 20 : -9)}" text-anchor="end">${name}</text>`).join("") + [1950, 1975, 2000, 2025, 2050, 2075, 2100].filter((_, i) => f.w > 480 || i % 2 === 0).map(y => `<text x="${f.X(y)}" y="${f.base}" text-anchor="${y === 2100 ? "end" : y === 1950 ? "start" : "middle"}">${y}</text>`).join("") + mark + `<line id="sinceat" y1="14" y2="${f.base - 20}" stroke="var(--soft)" visibility="hidden"/>`;
  $("sincehead").textContent = `${city.name} since 1950`;
  const ten = V.slice(-10).reduce((a, b) => a + b, 0) / 10, order = V.map((v, i) => [v, 1950 + i]).sort((a, b) => b[0] - a[0]), late = order.slice(0, 10).filter(x => x[1] >= 2005).length;
  let t = `The years ${last - 9} to ${last} were ${deg1(ten)} ${ten < 0 ? "cooler" : "warmer"} than the average of 1951 to 1980. The warmest was ${order[0][1]}${late >= 6 ? `, and ${late === 10 ? "all ten" : `${late} of the ten`} warmest have come since 2005` : ""}.`;
  if (born) {
    const now = warmedTo(city, NOW, "ssp245"), then = warmedTo(city, born), d = now - then, old = born + 80, a = NOW - born; t = a < 8 ? `You were born into a ${city.name} that was already ${deg1(then)} warmer than the average of 1951 to 1980.` : `Since you were born, a usual year in ${city.name} has ${Math.abs(d) < 0.05 ? "hardly changed" : `become about ${deg1(d)} ${d < 0 ? "cooler" : "warmer"}`}.`;
    if (old > NOW + 4 && old <= 2100) { const x = warmedTo(city, old, "ssp126") - now, y = warmedTo(city, old, "high") - now; t += ` By the time you turn 80, in ${old}, it could be another ${deg1(y)} warmer with high emissions, or ${x < 0.05 ? "about the same as now" : `${deg1(x)} warmer`} with strong cuts.`; }
  }
  $("sincetext").textContent = t;
  $("sincekey").textContent = "Each bar is one year’s average temperature against the average of 1951 to 1980, °C. Lines show the middle estimate for two paths the world could take. Real years will jump around them.";
  svg.onpointermove = svg.onpointerdown = e => { const r = svg.getBoundingClientRect(), y = Math.max(1950, Math.min(2100, Math.round(1949 + (e.clientX - r.left - f.X(1949)) / w))), L = $("sinceat"); L.setAttribute("x1", f.X(y)); L.setAttribute("x2", f.X(y)); L.setAttribute("visibility", "visible"); const s = v => `${v < 0 ? "−" : "+"}${deg1(v)}`; $("sincesay").textContent = y <= last ? `${y}: ${s(V[y - 1950])}` : `${y}: ${s(warmedTo(city, y, "ssp126"))} with strong cuts, ${s(warmedTo(city, y, "high"))} with high emissions`; };
}
function drawObs() {
  const svg = $("obs"), H = city.history, Y = H.years; $("obshead").textContent = "Measured so far in " + city.name;
  if (Y.length < 15) { $("obsnote").textContent = city.air && city.air.mine ? "Your own place has no long record here, so there is nothing to draw." : city.air ? "This airport has no long record here. Pick one of the 190 main cities to see decades of measurements." : "This station has too many gaps for fair yearly averages."; svg.innerHTML = ""; return; }
  $("obsnote").textContent = "Average daily maximum (red) and minimum (blue) each year, °C. Years with too many gaps are left out. Station moves and city growth can also cause changes.";
  const lo = Math.floor(Math.min(...H.tmin) - .5), hi = Math.ceil(Math.max(...H.tmax) + .5), f = frame(svg, Y[0], 2025, lo, hi), dots = (v, c) => v.map((t, i) => `<circle cx="${f.X(Y[i])}" cy="${f.Y(t)}" r="2.2" fill="${c}" opacity=".6"/>`).join("");
  const smooth = v => Y.map((y, i) => { let s = 0, n = 0; Y.forEach((q, j) => { if (Math.abs(q - y) <= 5) { s += v[j]; n++; } }); return n >= 5 ? [f.X(y), f.Y(s / n)] : null; }).filter(Boolean);
  const gap = Math.ceil((2025 - Y[0]) / 5 / 10) * 10; let t = ""; for (let y = Math.ceil(Y[0] / gap) * gap; y <= 2025; y += gap) t += `<text x="${f.X(y)}" y="${f.base}" text-anchor="middle">${y}</text>`;
  svg.innerHTML = f.s + t + dots(H.tmax, "var(--hot)") + dots(H.tmin, "var(--cool)") + line(smooth(H.tmax), "var(--hot)", 2.5) + line(smooth(H.tmin), "var(--cool)", 2.5);
}
function drawZonal() {
  const svg = $("zonal"), Z = D.zonal, f = frame(svg, -90, 90, 0, 4, { step: 1 }), P = v => Z.lat.map((l, i) => [f.X(l), f.Y(v[i])]);
  svg.innerHTML = f.s + `<polygon points="${P(Z.lo).concat(P(Z.hi).reverse()).map(p => p.map(v => v.toFixed(1)).join()).join(" ")}" fill="var(--hotfill)"/><line x1="${f.X(-90)}" x2="${f.X(90)}" y1="${f.Y(1)}" y2="${f.Y(1)}" stroke="var(--ink)" stroke-dasharray="5 4"/><line x1="${f.X(numbers.lat)}" x2="${f.X(numbers.lat)}" y1="${f.Y(4)}" y2="${f.Y(0)}" stroke="var(--cool)" stroke-width="2"/><text class="b" x="${f.X(numbers.lat) + (numbers.lat > 30 ? -7 : 7)}" y="${f.Y(3.75)}" text-anchor="${numbers.lat > 30 ? "end" : "start"}">${esc(city.name)}</text>` + line(P(Z.mean), "var(--hot)", 3) + [[-90, "South Pole", "start"], [0, "Equator", "middle"], [90, "North Pole", "end"]].map(([l, t, a]) => `<text x="${f.X(l)}" y="${f.base}" text-anchor="${a}">${t}</text>`).join("");
}

// ---- the usual day ----
function drawDay() {
  const svg = $("dayline"); if (!last) return; const v = last.now, all = new Float64Array(48), jan = new Float64Array(48), jul = new Float64Array(48), n = Math.min(365, Math.floor(v.length / 48));
  for (let d = 0; d < n; d++) for (let h = 0; h < 48; h++) { const x = v[d * 48 + h]; all[h] += x / n; if (d < 31) jan[h] += x / 31; else if (d >= 181 && d < 212) jul[h] += x / 31; }
  const clockAt = h => { const m = Math.round(h) * 30, q = Math.floor(m / 60) % 24; return `${q % 12 || 12}${m % 60 ? ":30" : ""} ${q < 12 ? "am" : "pm"}`.replace(/^12 pm$/, "noon").replace(/^12 am$/, "midnight"); }, hot = 2 * (numbers.peak + numbers.noon - 12), cold = all.indexOf(Math.min(...all)), noon = numbers.noon * 2;
  $("daynote").textContent = `${city.name} is usually hottest around ${clockAt(hot)} and coolest around ${clockAt(cold)}, in standard time. The sun is highest at about ${clockAt(noon)}, but the ground goes on warming the air for a while after that. ${hot - noon < 3 ? "A sea breeze or afternoon cloud often brings the peak forward. " : ""}Red is January and blue is July, °C.`;
  const lo = Math.floor(Math.min(...jan, ...jul) - 1), hi = Math.ceil(Math.max(...jan, ...jul) + 1), f = frame(svg, 0, 48, lo, hi), P = a => Array.from(a, (x, i) => [f.X(i), f.Y(x)]);
  svg.innerHTML = f.s + `<line x1="${f.X(hot)}" x2="${f.X(hot)}" y1="${f.Y(hi)}" y2="${f.Y(lo)}" stroke="var(--soft)" stroke-dasharray="4 4"/>` + line(P(jan), "var(--hot)", 2.5) + line(P(jul), "var(--cool)", 2.5) + [[0, "midnight", "start"], [12, "6 am", "middle"], [24, "noon", "middle"], [36, "6 pm", "middle"]].map(([x, t, a]) => `<text x="${f.X(x)}" y="${f.base}" text-anchor="${a}">${t}</text>`).join("");
}

// ---- tabs, the year and the address bar ----
/* Each tab is split into pages, so no screen holds too much. The first is the one that opens. */
const PAGES = {
  home: { main: "Home" }, explore: { all: "Explore" },
  place: { map: "At a glance", twin: "Weather twin", proof: "How accurate?", station: "Your own place" },
  weather: { year: "One year" },
  climate: { colours: "The year in colour", freak: "How freak was that?", since: "Warming since 1950", type: "Climate type", rain: "Rain and time of day", wind: "Wind", records: "Records" },
  past: { birthday: "Your birthdays", season: "A past season", day: "Any past day" },
  future: { day: "Meet a future day", season: "Season ahead", weeks: "Next few weeks", ahead: "2050 and beyond", twins: "Where it will feel like", world: "How fast the world warms", where: "Who warms fastest" },
  whatif: { guess: `A best guess for ${OUTLOOK.year}` },
  about: { how: "How it works", trust: "How far to trust it", questions: "Questions", credits: "Credits" },
  setup: { all: "Many years" }
};
if (NOW > OUTLOOK.year) delete PAGES.whatif.guess;
/* What is made up and what was measured, said in a line that stays in view. Every page is made up unless it is listed here. */
const MODEL = "Usual patterns, modelled from past measurements", REAL = { home: "", explore: "", "climate.colours": MODEL, "climate.type": MODEL, "climate.rain": MODEL, "climate.wind": MODEL, "climate.freak": "Odds worked out from real records. Not a forecast", "climate.since": "Measured years, then projections", "climate.records": "Real records beside made-up weather", "place.proof": "Real records beside made-up weather", "place.twin": "Made-up weather and real extremes. Not a forecast", "place.station": "", past: "Real weather, measured at the time. Only the pictures are drawn", "future.ahead": "Climate projections, not measurements", "place.map": MODEL, "future.season": "An outlook with chances, not an official forecast", "future.weeks": "An outlook with chances, not an official forecast", "future.world": "Climate projections, not measurements", "future.where": "Climate projections, not measurements", setup: "Made-up weather, except the years labelled real. Not a forecast", about: "" };
/* What visitors see: a home page, Explore, Generate data and About. Explore sorts its pages by the question they answer, with a line on each. Pages keep their old addresses. */
const PARTS = {
  home: ["Home", { "": ["home.main"] }],
  explore: ["Explore", { "": ["explore.all"],
    "What’s coming up?": ["future.season", "future.weeks", "whatif.guess"],
    "What’s it usually like?": ["place.map", "climate.colours", "climate.rain", "climate.wind", "climate.type", "climate.records"],
    "How is the climate changing?": ["future.ahead", "future.day", "future.twins", "climate.since", "future.world", "future.where"],
    "Look back, and have some fun": ["past.birthday", "past.day", "past.season", "climate.freak", "place.twin"] }],
  make: ["Generate data", { "": ["weather.year", "setup.all", "place.station"] }],
  about: ["About", { "": ["place.proof", "about.how", "about.trust", "about.questions", "about.credits"] }]
};
const ABOUT = {
  "future.season": "How warm and wet the next few months could be, with a PDF", "future.weeks": "Expected highs, lows and rain. Australia only for now", "whatif.guess": "How far the El Niño outlook tilts each month",
  "place.map": "Life there season by season, and a world map to pick from", "climate.colours": "Every hour of a usual year in one picture, beside other cities", "climate.rain": "The wet months, and when a day is hottest", "climate.wind": "Where it blows from, by month and time of day", "climate.type": "The science behind it, in plain words", "climate.records": "The hottest and coldest ever measured",
  "future.ahead": "Slide forward as far as 2150", "future.day": "One day in 2100, next to the same day now", "future.twins": "The place that has your future climate today", "climate.since": "How much it has warmed in your lifetime", "future.world": "Four paths for the world’s emissions", "future.where": "Places compared, and why the poles lead",
  "past.birthday": "What the weather really did on each one", "past.day": "A wedding, a big storm, or a lucky dip", "past.season": "Play back a summer you remember", "climate.freak": "The odds of extreme heat, cold or rain", "place.twin": "A far-away place with nearly the same climate"
};
const MENU = ["explore", "make", "about"];
/* Addresses from the earlier layout, and the part of the new page each one now opens at. */
const MOVED = { "weather.watch": ["weather.year", "watchbox"], "weather.numbers": ["weather.year", "s-compare"], "weather.download": ["weather.year", "s-download"], "whatif.": ["weather.year", "changebox"], "whatif.mix": ["weather.year", "changebox"], "whatif.does": ["weather.year", "s-compare"], "whatif.outside": ["weather.year", "watchbox"], "whatif.dials": ["weather.year", "dialbox"], "spread.": ["setup.all", "p-spread"], "degree.": ["setup.all", "p-degree"], "refs.": ["setup.all", "p-refs"], "files.": ["setup.all", "p-files"], "method.": ["setup.all", "p-method"] };
const settle = (t, p = "") => { const m = MOVED[t + "." + p] || (PAGES[t] || !MOVED[t + "."] ? null : MOVED[t + "."]); return m ? [...m[0].split("."), m[1]] : [t, p, ""]; };
const exists = id => { const [t, p] = id.split("."); return !!(PAGES[t] && PAGES[t][p]); }, pagesIn = g => g.filter(exists), nameOf = id => { const [t, p] = id.split("."); return PAGES[t][p]; };
const partOf = id => { for (const k in PARTS) for (const g in PARTS[k][1]) if (PARTS[k][1][g].includes(id)) return [k, g]; return ["home", ""]; };
const groupsIn = k => Object.entries(PARTS[k][1]).filter(([, g]) => pagesIn(g).length), firstOf = k => pagesIn(groupsIn(k)[0][1])[0], home = () => ["home", "main"], WARMING = "How is the climate changing?";
let page = "main"; const lastPage = {};
const TABS = { home: "Home", explore: "Explore", place: "Place", weather: "Weather", climate: "Climate", past: "Past", future: "Future", whatif: "What if", about: "About", setup: "Set up", spread: "Results", degree: "Degree days", refs: "Years", files: "Files", method: "Method" };
/* The expert tools, for numbers and files. */
const EXPERT = ["setup", "spread", "degree", "refs", "files", "method"], isExpert = t => EXPERT.includes(t); let expert = null, past = null;
let TW = null;
let TW2 = null;
const loadTwins = () => (TW ||= fetch("../data/twins.json?v=47").then(r => r.json()).then(j => { const s = atob(j.base64), v = new Int8Array(s.length); for (let i = 0; i < s.length; i++) v[i] = s.charCodeAt(i); return { keys: j.keys, v, hot: j.hot, cold: j.cold, rec: j.rec }; }).catch(() => (TW = null)));
/* Climate twins: the places whose months of highs, lows and rain today are closest to what is projected here. Months are counted from midwinter, so hemispheres can match. */
const kmBetween = (a, b) => { const q = Math.PI / 180, c = Math.sin(a.lat * q) * Math.sin(b.lat * q) + Math.cos(a.lat * q) * Math.cos(b.lat * q) * Math.cos((a.lon - b.lon) * q); return 6371 * Math.acos(Math.max(-1, Math.min(1, c))); };
const fullName = c => [c.name.replace(/ \(.*/, ""), c.state, c.country].filter((v, i, a) => v && a.indexOf(v) === i).join(", ");
const roundKm = v => (Math.round(v / 100) * 100).toLocaleString("en-AU"), matchWord = gap => (gap < 1.5 ? "close" : gap < 2.2 ? "fair" : "rough");
/* Every place, by how alike its climate today is to this city's in year y: 12 usual highs, lows and rain totals, with the seasons lined up across hemispheres. */
function alike(T, y, mix) {   // or, given a mix, to that
  const g = mix ? 0 : growth(city, y), s = numbers.lat >= 0 ? 0 : 6, at = f => Array.from({ length: 12 }, (_, m) => f((m + 12 - s) % 12)), want = mix ? [...at(m => 2 * mix.max[m]), ...at(m => 2 * mix.min[m]), ...at(m => 3 * Math.sqrt(mix.rain[m] + 5))] : [...at(m => 2 * (numbers.max[m] + city.warm.max[m] * g)), ...at(m => 2 * (numbers.min[m] + city.warm.min[m] * g)), ...at(m => 6 * Math.sqrt(numbers.rain[m] * Math.exp(city.rain.month[m] * g) + 5) / 2)];
  return T.keys.map((k, i) => { let e = 0; for (let j = 0; j < 36; j++) { const d = T.v[i * 36 + j] - want[j]; e += d * d; } return [Math.sqrt(e / 36) / 2, k]; }).sort((a, b) => a[0] - b[0]);
}
async function drawTwins() {
  const T = await loadTwins(), me = city, y = +$("year").value; if (!T || tab !== "future") return; await airReady; if (city !== me) return;
  const out = [];
  for (const [gap, k] of alike(T, y)) { const c = rowOf(k); if (!c || kmBetween(c, city) < 150 || out.some(o => kmBetween(o[1], c) < 250)) continue; out.push([gap, c]); if (out.length === 3) break; }
  const [gap, c] = out[0];
  $("twinhead").textContent = y > NOW ? `In ${y}, ${city.name} will feel like…` : `${city.name}’s climate twins today`;
  $("twintext").textContent = gap > 3 ? `Nowhere, really. None of the ${T.keys.length.toLocaleString("en-AU")} places here has a climate like this today. The nearest is ${fullName(c)}, and it is a poor match.` : `${fullName(c)}, about ${roundKm(kmBetween(c, city))} km away. It is a ${matchWord(gap)} match for the months of heat, cold and rain ${y > NOW ? "projected here" : "here"}.`;
  $("twins").innerHTML = out.map(([g, c]) => `<button data-c="${c.key}">${esc(fullName(c))}</button>`).join("");
}
/* The twins lean towards somewhere surprising: far away, over the equator, or a city people know. */
let twin = null, far = [], farAt = 0, line2 = 0;
const shortName = c => c.name.replace(/ \(.*/, ""), across = c => c.lat * city.lat < 0 && Math.abs(c.lat) > 12 && Math.abs(city.lat) > 12;
async function drawFarTwin() {
  const T = await loadTwins(), me = city; if (!T) return; TW2 = T; if (city === me) drawSeasons(); await airReady; if (city !== me) return; far = []; farAt = 0;
  const best = alike(T, NOW).map(([gap, k]) => { const c = rowOf(k), km = c ? kmBetween(c, city) : 0; return km < 2000 || gap >= 3 ? null : [gap * (across(c) ? 0.72 : 1) * (km > 6000 ? 0.88 : 1) * (c.air ? 1 : 0.88), gap, c, km]; }).filter(Boolean).sort((a, b) => a[0] - b[0]);
  for (const b of best) { if (far.length === 5) break; if (far.every(f => kmBetween(f[2], b[2]) > 700)) far.push(b); }
  meetTwin(0);
}
function meetTwin(i) {
  farAt = i; line2 = 0; const f = far[i]; twin = f ? f[2] : null; for (const id of ["chat", "farbuttons"]) $(id).hidden = !f; $("farnext").hidden = far.length < 2; $("totwin").hidden = !f;
  $("farhead").textContent = f ? `Meet ${shortName(city)}’s weather twin` : `${city.name} has no far-away twin`;
  if (!f) { $("fartext").textContent = "Nowhere more than 2,000 km away is a good match for its months of heat, cold and rain. One of a kind!"; drawPlace(); return; }
  $("totwin").textContent = `Weather twin: ${shortName(twin)}`; $("fargo").textContent = `Visit ${shortName(twin)}`;
  $("fartext").textContent = `${fullName(twin)} is about ${roundKm(f[3])} km away${across(twin) ? ", on the other side of the equator" : ""}. It is a ${matchWord(f[1])} match for the usual heat, cold and rain in each month${across(twin) ? ", once the seasons are lined up" : ""}.${(p => (p[0] && p[1] && Math.abs(p[0].hot - p[1].hot) >= 2.5 ? ` Extremes can still differ: the hottest day of a usual year reaches ${Math.round(p[0].hot)} °C in ${shortName(city)} and ${Math.round(p[1].hot)} °C in ${shortName(twin)}.` : ""))([peaksOf(city), peaksOf(twin)])}`.replace(/ -(?=\d)/g, " −");
  chat(); drawPlace();
}
/* The usual high, low and rain in one calendar month, for this city or a twin. The twins file counts months from midwinter. */
function monthOf(c, m) {
  if (c === city) return { hi: numbers.max[m], lo: numbers.min[m], rain: numbers.rain[m] };
  const i = TW2.keys.indexOf(c.key), j = (m + (c.lat >= 0 ? 0 : 6)) % 12, v = k => TW2.v[i * 36 + k * 12 + j]; return { hi: v(0) / 2, lo: v(1) / 2, rain: Math.max(0, (v(2) / 3) ** 2 - 5) };
}

/* The hottest day and coldest night of a usual year, and the record where there is a long one. */
function peaksOf(c) {
  const i = TW2 ? TW2.keys.indexOf(c.key) : -1, T = numbers.tail; if (i >= 0 && TW2.hot && TW2.hot[i] !== null) return { hot: TW2.hot[i], cold: TW2.cold[i], rec: TW2.rec[i] };
  return c === city && T && T.hot && T.cold ? { hot: T.hot[0] + T.hot[1] * T.hot[3], cold: -(T.cold[0] + T.cold[1] * T.cold[3]), rec: null } : null;
}
/* What the two say to each other. */
function talk() {
  const A = Array.from({ length: 12 }, (_, m) => monthOf(city, m)), B = Array.from({ length: 12 }, (_, m) => monthOf(twin, m)), m = new Date().getMonth(), km = roundKm(far[farAt][3]), a = shortName(city), b = shortName(twin), flip = across(twin), t = v => String(Math.round(v)).replace("-", "−") + " °C", sum = M => M.reduce((s, x) => s + x.rain, 0), mm = v => (Math.round(v / 10) * 10).toLocaleString("en-AU") + " mm";
  const top = M => M.reduce((k, x, i) => (x.hi > M[k].hi ? i : k), 0), ha = top(A), hb = top(B), near = (x, y, d) => Math.abs(x - y) <= d, ra = sum(A), rb = sum(B), pa = peaksOf(city), pb = peaksOf(twin), best = (p, i) => (p.rec ? ` My record is ${t(p.rec[i])}.` : "");
  return [
    [`Hello? Is that my twin?`, `Hi ${a}! It’s me, ${b}, ${km} km away!`],
    [`It’s ${LONGMON[m]}. A normal day here gets to about ${t(A[m].hi)}.`, near(A[m].hi, B[m].hi, 2) ? `${t(B[m].hi)} here too. Snap!` : B[m].hi < A[m].hi ? `Only ${t(B[m].hi)} here. ${flip ? "Your turn for the sun!" : "Send some warmth!"}` : `${t(B[m].hi)} here! ${flip ? "I’ve got the sun this time." : "Come and warm up!"}`],
    flip ? [`So my ${LONGMON[ha]} is your ${LONGMON[(ha + 6) % 12]}?`, `Yes! We share one summer and just take turns.`] : [`My hottest month is ${LONGMON[ha]}.`, ha === hb ? `Mine too! We even sweat together.` : `Mine is ${LONGMON[hb]}. Close enough, twin!`],
    ...(pa && pb ? [[`My hottest day of the year usually hits ${t(pa.hot)}.${best(pa, 0)}`, (near(pa.hot, pb.hot, 1.5) ? `${t(pb.hot)} for me. Shall we share sunscreen?` : pb.hot > pa.hot ? `${t(pb.hot)} for me. I win that one!` : `Only ${t(pb.hot)} for me. You win that one!`) + best(pb, 0)],
      [`My coldest night of the year usually drops to ${t(pa.cold)}.${best(pa, 1)}`, `${t(pb.cold)} for me. ${pb.cold < 0 ? "Brrr! Hot chocolate?" : pb.cold < 10 ? "Jumper weather!" : "Who needs a jumper?"}${best(pb, 1)}`]] : []),
    [`I get about ${mm(ra)} of rain a year.`, near(ra, rb, 0.15 * Math.max(ra, 60)) ? `I get about ${mm(rb)}. Twins!` : `About ${mm(rb)} for me. ${rb > ra ? "Bring an umbrella!" : "Can I borrow a cloud?"}`]
  ];
}
/* A small sun, cloud or snowball, dressed for its usual weather this month. */
function critter(c, side) {
  const m = new Date().getMonth(), now = monthOf(c, m), all = Array.from({ length: 12 }, (_, i) => monthOf(city, i)), wet = all.reduce((s, x) => s + x.rain, 0) > 1100, icy = Math.min(...all.map(x => x.hi)) < 4;
  const hot = now.hi >= 25, cold = now.hi < 14, rainy = now.rain > 90, ink = "#3a2b2b", body = icy ? "#eef6ff" : wet ? "#cfe0f5" : "#ffc93c", edge = icy ? "#9dbbe0" : wet ? "#86a6d0" : "#f09a1a";
  const shape = icy ? `<circle cx="80" cy="92" r="44" fill="${body}" stroke="${edge}" stroke-width="3"/>` : wet ? `<path d="M42 128a24 24 0 0 1-6-46a30 30 0 0 1 32-31a32 32 0 0 1 54 18a26 26 0 0 1 2 59z" fill="${body}" stroke="${edge}" stroke-width="3" stroke-linejoin="round"/>` : Array.from({ length: 12 }, (_, i) => `<rect x="76.5" y="32" width="7" height="14" rx="3.5" fill="${edge}" transform="rotate(${i * 30} 80 92)"/>`).join("") + `<circle cx="80" cy="92" r="42" fill="${body}" stroke="${edge}" stroke-width="3"/>`;
  const eyes = hot ? `<path d="M50 80h60" stroke="${ink}" stroke-width="4"/><path d="M53 80h23v7a11 11 0 0 1-23 0zM84 80h23v7a11 11 0 0 1-23 0z" fill="${ink}"/><path d="M58 84l5 6M89 84l5 6" stroke="#fff" stroke-width="2" stroke-linecap="round"/>` : `<g class="blink"><circle cx="66" cy="87" r="5.5" fill="${ink}"/><circle cx="94" cy="87" r="5.5" fill="${ink}"/><circle cx="68" cy="85" r="1.8" fill="#fff"/><circle cx="96" cy="85" r="1.8" fill="#fff"/></g>`;
  const wear = cold ? `<path d="M50 62a30 30 0 0 1 60 0z" fill="#c2331c"/><rect x="46" y="58" width="68" height="11" rx="5.5" fill="#fff" stroke="#c2331c" stroke-width="2"/><circle cx="80" cy="31" r="7" fill="#fff" stroke="#c2331c" stroke-width="2"/><path d="M48 120q32 17 64 0v11q-32 16-64 0z" fill="#2d62b8"/><path d="M96 128l4 24h13l-5-27z" fill="#2d62b8"/>` : "";
  const hold = rainy ? `<path d="M128 104V48" stroke="${ink}" stroke-width="3"/><path d="M98 50a30 26 0 0 1 60 0q-7-6-15 0q-7-6-15 0q-7-6-15 0q-7-6-15 0z" fill="#c2331c"/>` : "";
  const arm = `<path class="${hold ? "" : "wave"}" d="M119 104q12-3 14-${hold ? 5 : 18}" fill="none" stroke="${edge}" stroke-width="6" stroke-linecap="round"/><path d="M41 104q-11 4-12 15" fill="none" stroke="${edge}" stroke-width="6" stroke-linecap="round"/>`;
  return `<svg class="critter" viewBox="0 12 160 160" aria-hidden="true"><ellipse cx="80" cy="164" rx="34" ry="5" fill="#0002"/><g class="bob"><g${side ? ' transform="translate(160 0) scale(-1 1)"' : ""}>${arm}${hold}</g><path d="M68 134v18M92 134v18" stroke="${edge}" stroke-width="6" stroke-linecap="round"/>${shape}${eyes}<circle cx="55" cy="100" r="6" fill="#ff7d6b" opacity=".55"/><circle cx="105" cy="100" r="6" fill="#ff7d6b" opacity=".55"/><path d="M70 ${hot ? 104 : 101}q10 11 20 0" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>${wear}</g></svg>`;
}
async function chat() {
  TW2 = await loadTwins(); if (!twin || !TW2) return; const T = talk(), said = T[line2 % T.length];
  [city, twin].forEach((c, i) => { if (!line2) { $("face" + i).innerHTML = critter(c, i); $("name" + i).textContent = shortName(c); } const b = $("say" + i); b.textContent = said[i]; b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); });
}
// ---- meet a day in the future ----
let FD = null, fday = 0, fseed = 1, fwant = null;
const LONGMON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], deg = v => Math.round(v) + " °C";
function dayIntro() {   // start from the place's warmest month
  const m = numbers.max.indexOf(Math.max(...numbers.max)); FD = null; $("dayout").hidden = true;
  $("dmonth").innerHTML = LONGMON.map((n, i) => `<option value="${i}"${i === m ? " selected" : ""}>${n}</option>`).join("");
  $("dayintro").textContent = `What might ${LONGMON[m]} in ${city.name} feel like in 2100? How bad could a heatwave get? Pick a month, a year and a path for the world’s emissions.`;
}
function askFuture(pick) {   // new weather for a new place, year or path; otherwise just another day from the years already made
  if (!libraryReady || !city) { setTimeout(askFuture, 200, pick); return; }
  const y = +$("dyear").value, p = $("dpath").value, id = [city.key, y, p].join(); if (FD && FD.id === id) { meet(pick); return; }
  if (fwant && fwant.id === id) { fwant.pick = pick; return; } fwant = { id, pick }; fseed = 1 + Math.floor(Math.random() * 60000);
  const g = path => world(y, path) - baseWorld(city, path); $("msg").textContent = `Making 30 possible years around ${y}…`;
  worker.postMessage({ type: "future", id, key: city.key, numbers, trim: edited ? null : city.trim, year: y, seed: fseed, changes: { now: Engine.changes(city, numbers, growth(city, NOW)), then: Engine.changes(city, numbers, g(p)), cuts: Engine.changes(city, numbers, g("ssp126")) } });
}
function gotFuture(m) {
  if (!fwant || m.id !== fwant.id) return; const pick = fwant.pick; fwant = null; $("msg").textContent = ""; FD = m; FD.path = $("dpath").value;
  const start = Date.UTC(m.year, 0, 1), sorted = Array.from(m.now.hi).sort((a, b) => a - b); FD.date = d => new Date(start + d * 864e5); FD.month = Array.from(m.now.hi, (_, d) => FD.date(d).getUTCMonth());
  $("over").value = Math.max(20, Math.min(50, Math.ceil(sorted[Math.floor(0.98 * sorted.length)]))); $("dayout").hidden = false; meet(pick); drawWeek(); drawOver();
}
function meet(pick) {
  const m = +$("dmonth").value; let days = FD.month.map((v, d) => (v === m ? d : -1)).filter(d => d >= 0);
  if (pick === "hot") days = days.sort((a, b) => FD.then.hi[b] - FD.then.hi[a]).slice(0, Math.max(1, Math.round(days.length / 20)));
  fday = days[Math.floor(Math.random() * days.length)]; drawFutureDay();
}
const pathName = () => ({ ssp126: "strong cuts", ssp245: "a middle path", high: "high emissions", ssp585: "very high emissions" })[FD.path];
function drawFutureDay() {
  const T = FD.then, N = FD.now, d = fday, hi = T.hi[d], lo = T.lo[d], was = N.hi[d], wet = T.wet[d], m = FD.month[d], date = FD.date(d), when = `${date.getUTCDate()} ${LONGMON[m]} ${FD.year}`;
  let nowDays = 0, thenDays = 0; FD.month.forEach((v, i) => { if (v === m) { nowDays += N.hi[i] >= hi; thenDays += T.hi[i] >= hi; } }); nowDays /= FD.years; thenDays /= FD.years;
  const often = n => (n >= 27 ? "on nearly every day" : n >= 1.5 ? `on about ${Math.round(n)} days` : n >= 0.75 ? "about once" : n > 0 ? `about one year in ${Math.max(2, Math.round(1 / n))}` : "not once in 30 simulated years");
  const feel = wet >= 31 ? "The heat and damp together are past what even young, healthy people coped with for hours in lab tests. Being outside would be dangerous." : wet >= 28 ? "It is so humid that sweat hardly cools you. Hard work or sport outside would be dangerous." : hi >= 45 ? "This is furnace heat. Outdoor work stops, and a car left in the sun is deadly." : hi >= 40 ? "This is dangerous heat, worst for babies, older people and anyone without cooling." : wet >= 25 && hi >= 28 ? "It is heavy and sticky, and shade only helps so much." : hi >= 35 ? "It is very hot, a day for shade, water and slow plans." : hi >= 28 ? "It is a hot day." : hi >= 20 ? "It is warm and easy to be outside." : hi >= 10 ? "It is a cool day." : hi >= 0 ? "It is a cold day." : "It stays below freezing all day.";
  $("daydate").textContent = `${city.name}, ${when}, after ${pathName()}`;
  $("dayhead").textContent = `${deg(hi)} at its hottest, ${deg(lo)} at its coolest`;
  $("daytext").textContent = `${feel} ${lo >= 25 && hi >= 28 ? "The night brings little relief. " : ""}The same weather in today’s climate would have reached ${deg(was)}. In ${LONGMON[m]}, a day this hot now comes ${often(nowDays)}. In that climate it comes ${often(thenDays)}.`;
  const a = T.values.subarray(d * 48, d * 48 + 48), b = N.values.subarray(d * 48, d * 48 + 48), all = [...a, ...b], svg = $("daychart"), f = frame(svg, 0, 24, Math.floor(Math.min(...all) - 1), Math.ceil(Math.max(...all) + 1)), P = v => Array.from(v, (x, h) => [f.X(h / 2 + 0.25), f.Y(x)]);
  svg.innerHTML = f.s + line(P(b), "var(--cool)", 2.5) + line(P(a), "var(--hot)", 3.5) + [0, 6, 12, 18, 24].map(h => `<text x="${f.X(h)}" y="${f.base}" text-anchor="${h === 24 ? "end" : h ? "middle" : "start"}">${["midnight", "6 am", "noon", "6 pm", "midnight"][h / 6]}</text>`).join("");
  $("daykey").innerHTML = `<b style="color:var(--hot)">Red</b> is ${FD.year}. <b style="color:var(--cool)">Blue</b> is the same weather in today’s climate. °C.`;
}
function hottestWeek(S) { let sum = 0, best = -1e9, at = 0; for (let d = 0; d < S.hi.length; d++) { sum += S.hi[d] - (d > 6 ? S.hi[d - 7] : 0); if (d > 5 && sum > best) { best = sum; at = d - 6; } } return at; }
function longest(S, mark) { let run = 0; const by = new Array(FD.years).fill(0), first = FD.year; for (let d = 0; d < S.hi.length; d++) { run = S.hi[d] > mark ? run + 1 : 0; const y = FD.date(d).getUTCFullYear() - first; by[y] = Math.max(by[y], run); } return by.sort((a, b) => a - b)[Math.floor(FD.years / 2)]; }
function drawWeek() {
  const T = FD.then, N = FD.now, a = hottestWeek(T), b = hottestWeek(N), top = (S, d) => Math.max(...S.hi.subarray(d, d + 7)), night = (S, d) => S.lo.subarray(d, d + 7).reduce((x, y) => x + y, 0) / 7, mark = Array.from(N.hi).sort((x, y) => x - y)[Math.floor(0.95 * N.hi.length)], ln = longest(N, mark), lt = longest(T, mark), days = n => (n === 1 ? "1 day" : n + " days");
  $("weektext").textContent = `The worst week in 30 possible years around ${FD.year} peaks at ${deg(top(T, a))}, with nights averaging ${deg(night(T, a))}. The worst week in 30 years of today’s climate peaks at ${deg(top(N, b))}, with nights near ${deg(night(N, b))}. Days above ${deg(mark)} are the hottest 5% now. The longest run of them in a usual year goes from ${days(ln)} to ${days(lt)}.`;
  const all = [...T.hi.subarray(a, a + 7), ...N.lo.subarray(b, b + 7), ...N.hi.subarray(b, b + 7), ...T.lo.subarray(a, a + 7)], svg = $("weekchart"), f = frame(svg, 0, 7, Math.floor(Math.min(...all) - 1), Math.ceil(Math.max(...all) + 2)), w = Math.min(26, (f.X(1) - f.X(0)) * 0.32);
  const bars = (S, d, off, c, t) => Array.from({ length: 7 }, (_, i) => { const x = f.X(i + 0.5) + off, y = f.Y(S.hi[d + i]), h = f.Y(S.lo[d + i]) - y; return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${c}"/>${t ? `<text class="b" x="${(x + w / 2).toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle">${Math.round(S.hi[d + i])}</text>` : ""}`; }).join("");
  svg.innerHTML = f.s + bars(N, b, -w - 1, "var(--cool)", false) + bars(T, a, 1, "var(--hot)", true) + Array.from({ length: 7 }, (_, i) => `<text x="${f.X(i + 0.5)}" y="${f.base}" text-anchor="middle">${innerWidth < 480 ? i + 1 : "Day " + (i + 1)}</text>`).join("");
  $("weekkey").innerHTML = `Each bar runs from the night’s low to the day’s high, °C. <b style="color:var(--hot)">Red</b> is the worst week around ${FD.year}, <b style="color:var(--cool)">blue</b> the worst week now.`;
}
/* The heaviest day of rain in a usual year, and in the worst of the 30 years. */
function drawSoak() {
  const yearly = S => { const top = new Array(FD.years).fill(0); S.rain.forEach((v, d) => { const y = FD.date(d).getUTCFullYear() - FD.year; top[y] = Math.max(top[y], v); }); return [top.reduce((a, b) => a + b, 0) / top.length, Math.max(...top)]; }, n = yearly(FD.now), t = yearly(FD.then), up = Math.round(100 * (t[0] / Math.max(0.1, n[0]) - 1));
  $("soaktext").textContent = n[1] < 5 ? `Heavy rain is almost unknown in ${city.name}.` : `The wettest day of a usual year brings about ${Math.round(n[0])} mm now. Around ${FD.year}, after ${pathName()}, it brings about ${Math.round(t[0])} mm${up >= 3 ? `, or ${up}% more` : ""}. The heaviest day in 30 possible years brings ${Math.round(t[1])} mm, against ${Math.round(n[1])} mm now.`;
}
function drawOver() {
  if (!FD) return; const x = +$("over").value, by = S => { const n = new Array(FD.years).fill(0); S.hi.forEach((v, d) => { if (v > x) n[FD.date(d).getUTCFullYear() - FD.year]++; }); return n.sort((a, b) => a - b); }, avg = v => v.reduce((a, b) => a + b, 0) / v.length, say = v => (v >= 1 || !v ? Math.round(v) : "under 1");
  const n = by(FD.now), t = by(FD.then), c = by(FD.cuts); $("overhead").textContent = `Days a year above ${x} °C`;
  $("overfigs").innerHTML = [["now", n], [`in ${FD.year}, after ${pathName()}`, t]].concat(FD.path === "ssp126" ? [] : [[`in ${FD.year}, with strong cuts`, c]]).map(([k, v]) => `<div><b>${say(avg(v))}</b><span>${k}</span></div>`).join("");
  $("overtext").textContent = `Years differ. In ${FD.year}, most years on this path would have between ${t[3]} and ${t[26]} such days.`;
  const W = [FD.now.white, FD.then.white, FD.cuts.white].map(v => Math.round(v)); if (W[0] >= 3) $("overtext").textContent += ` Snow lies on the ground for about ${W[0]} days a year now. In that climate it is about ${W[1]}${FD.path === "ssp126" ? "" : `, or ${W[2]} with strong cuts`}.`;
  drawSoak(); const gap = avg(t) - avg(c); $("daywarn").textContent = FD.path === "ssp126" ? "This is the path with strong cuts. Try high emissions to see what they avoid." : gap >= 2 ? `None of this is settled. With strong cuts to emissions, ${city.name} would have about ${Math.round(gap)} fewer days above ${x} °C each year than on this path.` : "None of this is settled. How hot it gets depends on what the world emits from here.";
}
function redraw() {   // hidden charts have no width, so they are drawn when their tab opens
  if (!city) return; if (tab === "place") { drawPlace(); drawProof(); } if (tab === "future" && page === "season") drawSeason(); if (tab === "future" && page === "weeks") drawWeeks(); if (tab === "climate") { if (page === "freak") drawFreak(); drawClimate(); drawRose(); drawDay(); drawObs(); if (stats) drawRecord(); }
  if (tab === "future") { if (FD) { drawFutureDay(); drawWeek(); } drawTwins(); drawWorld(); drawZonal(); } if (tab === "about") drawWind(); if (tab === "weather" && last) { drawClose(); drawSky(); drawCompare(); } drawDemo();
}
/* The twin sits on the report, after its first page, and on a page of its own. */
function seatTwin() {
  if (page === "twin") { $("twinhome").append($("far")); return; } if (tab !== "future" || page !== "season") return;
  const leaf = season.report && $("seasonout").querySelector(".leaf"); if (leaf) leaf.after($("far")); else $("twinslot").append($("far"));
}
function show(t, push = true, p = "") {
  let spot; [t, p, spot] = settle(t, p); if (!PAGES[t] || !Object.keys(PAGES[t]).length) [t, p] = home(); const P = PAGES[t], from = city && partOf(tab + "." + page)[1]; page = P[p] ? p : P[lastPage[t]] && push ? lastPage[t] : Object.keys(P)[0]; tab = t; lastPage[t] = page; play(false); const X = isExpert(t), id = tab + "." + page, [part, group] = partOf(id);
  document.body.dataset.view = id === "future.season" ? "report" : t === "home" ? "home" : t === "explore" ? "hub" : t === "weather" ? "make" : X ? "many" : "page"; document.body.dataset.area = part;
  $("tabs").innerHTML = MENU.map(k => `<button data-t="${k}"${k === part ? ' aria-current="page"' : ""}>${PARTS[k][0]}</button>`).join("");
  for (const k in TABS) $("p-" + k).hidden = X ? !isExpert(k) : k !== tab;   // running many years is one long page, made of six panes
  document.querySelectorAll(`#p-${tab} [data-pg]`).forEach(e => e.classList.toggle("off", !e.dataset.pg.split(" ").includes(page)));
  const L = t === "home" || t === "explore" ? [] : pagesIn(PARTS[part][1][group]); $("inside").hidden = !L.length; $("back").hidden = part !== "explore"; $("back").textContent = "‹ Explore " + (city ? placeName() : "");
  $("pages").innerHTML = L.map(x => `<button data-id="${x}" aria-pressed="${x === id}">${nameOf(x)}</button>`).join("");
  if (part === "explore") $("jumpto").innerHTML = groupsIn(part).filter(([g]) => g).map(([g, l]) => `<optgroup label="${g}">${pagesIn(l).map(x => `<option value="${x}"${x === id ? " selected" : ""}>${nameOf(x)}</option>`).join("")}</optgroup>`).join("");
  $("kind").hidden = group !== "What’s it usually like?"; $("whenbox").hidden = !(group === "What’s it usually like?" || t === "weather"); (t === "weather" ? $("whenseat") : $("who")).append($("whenbox"));
  const flat = groupsIn(part).flatMap(([g, l]) => (g || part === "about" ? pagesIn(l) : [])), after = flat[flat.indexOf(id) + 1]; $("onward").hidden = !after || part === "make";
  if (after) { [$("next").dataset.t, $("next").dataset.p] = after.split("."); $("next").innerHTML = `<span>Next: ${nameOf(after)}</span><span aria-hidden="true">→</span>`; }
  seatTwin(); if (waiting && !onReport()) request(); const plain = +$("year").value === NOW && !guess;
  if (id === "future.ahead" && plain && (!city || from !== WARMING || push)) { if (city) setYear(2050, 0, true); else { $("year").value = 2050; lent = true; named(); } } else if (lent && group !== WARMING) setYear(NOW);   // 2050 and beyond opens on 2050, and leaving puts today back
  if (X && guess) setGuess(false);   // many years has its own settings
  const note = REAL[tab + "." + page] ?? REAL[tab] ?? "Made-up weather. Not real records or a forecast"; $("made").textContent = note; $("made").hidden = !note; if (page === "guess") drawGuess(); if (page === "freak") drawFreak(); if (t === "explore") drawHub(); measureHead();
  redraw(); drawPair(); if (stats) drawMix(); if (X) expert.open(t); if (past && t === "past") past.open(); else if (past) past.stop(); if (push) address(true); if (spot) goSpot(spot);
}
/* Opens a part of a long page, unfolding whatever it is folded in. */
function goSpot(id) { const e = $(id); for (let d = e; d; d = d.parentElement) if (d.tagName === "DETAILS") d.open = true; const behave = matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth"; requestAnimationFrame(() => e.scrollIntoView({ block: "start", behavior: behave })); }
const measureHead = () => document.documentElement.style.setProperty("--head", document.querySelector(".top").offsetHeight + "px");
function drawHub() { $("hub").innerHTML = groupsIn("explore").filter(([g]) => g).map(([g, l]) => `<section><h2>${g}</h2><ul>${pagesIn(l).map(x => `<li><button data-go="${x}"><b>${nameOf(x)}</b><span>${ABOUT[x]}</span></button></li>`).join("")}</ul></section>`).join(""); }
/* The home page shows a made-up year straight away, because that is the quickest way to say what this is. */
function drawDemo() {
  if (tab !== "home" || !last || !city) return; const v = part("values"), n = daysIn(view), c = $("demostrip"), g = c.getContext("2d"), im = g.createImageData(n, 48); c.width = n; let hot = 0, cold = 0, rain = 0; for (const x of part("rain")) rain += x;
  for (let d = 0; d < n; d++) for (let h = 0; h < 48; h++) { const k = d * 48 + h, q = colour(v[k]), i = 4 * (h * n + d); if (v[k] > v[hot]) hot = k; if (v[k] < v[cold]) cold = k; im.data[i] = q[0]; im.data[i + 1] = q[1]; im.data[i + 2] = q[2]; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); $("demohead").textContent = `A made-up ${last.year + view} in ${placeName()}`; $("demosay").textContent = `From ${sign(v[cold], 0)} °C on ${dateOf(Math.floor(cold / 48))} to ${sign(v[hot], 0)} °C on ${dateOf(Math.floor(hot / 48))}, with ${Math.round(rain).toLocaleString("en-AU")} mm of rain.`;
}
function address(push) {   // the address holds the place, tab and year, so a link or the back button returns to them
  if (!city) return; const h = "#" + [wanted || city.key, ...(tab === "home" ? [] : [page === Object.keys(PAGES[tab])[0] && tab !== "whatif" ? tab : tab + "." + page]), ...(tab === "past" && past ? past.part() : []), ...(guess ? ["guess"] : +$("year").value > NOW ? [$("year").value, $("path").value] : []), ...(seed > 1 ? ["w" + seed] : [])].join("/");
  if (h !== location.hash) try { history[push ? "pushState" : "replaceState"](null, "", h); } catch (e) {}
}
function readAddress() { const [c, tp = "", ...q] = location.hash.slice(1).split("/"), [t0, pg0] = tp.split("."), [t, pg, spot] = t0 ? settle(t0, pg0) : [...home(), ""], w = q.find(x => /^w\d{1,6}$/.test(x)), o = q.includes("guess") && !!PAGES.whatif.guess, [y, p] = o ? [OUTLOOK.year] : q.filter(x => x !== w && !/-/.test(x)); return { o, c, t, spot, g: PAGES[t] && PAGES[t][pg] ? pg : "", w: w ? Math.max(1, +w.slice(1)) : 1, y: +y >= NOW && +y <= 2150 ? +y : NOW, p: PATHS[p] ? p : p === "ssp370" ? "high" : "ssp245" }; }
function named() {   // keeps the year box, the slider and the reminder bar in step
  const y = +$("year").value, S = [NOW, ...[2030, 2040, 2050, 2060, 2070, 2080, 2090, 2100, 2125, 2150].filter(v => v > NOW)]; if (!S.includes(y)) S.push(y); S.sort((a, b) => a - b);
  $("when").innerHTML = S.map(v => `<option value="${v}"${v === y ? " selected" : ""}>${v === NOW ? `This year (${v})` : v === OUTLOOK.year && guess ? `${v}, best guess` : v}</option>`).join("") + (PAGES.whatif.guess && !guess && tab === "weather" ? `<option value="guess">${OUTLOOK.year}, best guess with El Niño</option>` : ""); $("wpath").value = $("path").value; $("pathbox").hidden = y === NOW || guess; $("yearout").value = y === NOW ? "This year" : y;
  const on = []; if (guess) on.push(`the best guess for ${OUTLOOK.year}`); else if (y > NOW) on.push(`the climate projected for ${y} (${PATHS[$("path").value].toLowerCase()} emissions)`); if (Object.keys(DIALS).some(k => dials[k])) on.push("your changes"); if (!on.includes("your changes") && Object.keys(CYCLES).some(k => cycles[k])) on.push("a climate cycle");
  $("wxsay").innerHTML = guess ? `One <b>possible</b> ${y}, leaning the way the outlooks do. It isn’t a day-by-day forecast.` : y > NOW ? `One year that <b>could</b> happen in the climate projected for ${y}. It isn’t a forecast.` : `One year that <b>could</b> happen in today’s climate. It isn’t what really happened in ${y}, and it isn’t a forecast.`;
  $("state").hidden = !on.length; $("statetext").textContent = "Showing " + on.join(" and ") + "."; $("normal").textContent = "Back to this year";
}
let lent = false;   // true while the page, not the visitor, chose 2050
function setYear(y, wait = 0, ours = false) { lent = ours; kind = ""; if (guess) { guess = false; drawGuess(); drawMixer(); } $("year").value = y; named(); address(); drawWorld(); drawClimate(); drawTwins(); request(wait); }
let AIR = [], PLACES = {}, ALL = [];                             // airports, and every place on the page
const airReady = fetch("../data/airports.json?v=47").then(r => r.json()).then(a => { a.forEach(x => (PLACES[x[0]] = `${x[1]}, ${x[3]}`)); AIR = a.map(([key, name, state, country, lat, lon, pace, airport]) => ({ key, name, state, country, lat, lon, pace, airport, air: true })); }).catch(() => {});
/* Which places lend this one their days, most used first. */
async function drawBorrow() {
  await airReady; const c = city, sum = {}; numbers.near.flat().forEach(([id, w]) => { const k = id.split("-")[0]; sum[k] = (sum[k] || 0) + w; });
  const list = Object.entries(sum).sort((a, b) => b[1] - a[1]).map(([k]) => PLACES[k] || k); if (c !== city) return;
  $("borrow").textContent = `Of the 300 airports in the library, ${city.name} borrows from ${list.length}. It leans most on ${list.slice(0, 11).join("; ")}; and ${list[11]}.`;
}
const rowOf = key => ALL.find(c => c.key === key);
/* An airport's file has no long history or handwritten text, so fill in what the page needs from its own reports. */
function dress(o, row) {
  const [first, last] = o.period, best = (v, sign) => v.reduce((a, x) => (sign * x > sign * a ? x : a));
  return Object.assign(o, { name: row.name, country: row.country, air: row, climate: { text: "" }, history: { station: "airport reports", first, last, hi: o.top[0].map(v => [v, null]), lo: o.top[1].map(v => [v, null]), hiday: [best(o.top[0], 1)], loday: [best(o.top[1], -1)], years: [], tmax: [], tmin: [] } });
}
const store = {};
// ---- a visitor's own stations: made in the worker, kept in this browser ----
let MINE = [], making = null;
const tidy = (s, n = 40) => String(s || "").replace(/[<>&"'`\\]/g, "").trim().slice(0, n);
const okNumbers = (o, deep = 0) => deep < 6 && (typeof o === "number" ? Number.isFinite(o) : Array.isArray(o) ? o.length < 200 && o.every(x => okNumbers(x, deep + 1)) : !!o && typeof o === "object" && Object.values(o).every(x => okNumbers(x, deep + 1)));
/* A saved station may come from someone else, so take only what is expected, and only numbers and library names. */
function checked(s) {
  const r = s && s.row, f = s && s.file, n = f && f.numbers, twelve = v => Array.isArray(v) && v.length === 12, ok = r && n && /^my-[A-Za-z0-9]+-[a-z0-9]+$/.test(r.key) && [r.lat, r.lon, r.pace].every(Number.isFinite) && ["max", "min", "sdmax", "sdmin", "rain", "wet", "dew", "near", "shape"].every(k => twelve(n[k])) && n.near.every(m => Array.isArray(m) && m.length < 20 && m.every(x => /^[A-Za-z0-9]+-\d{1,2}$/.test(x[0]) && Number.isFinite(x[1]))) && okNumbers(Object.assign({}, n, { near: 0 })) && ["trim", "warm", "spread", "wind", "top", "period"].every(k => okNumbers(f[k])) && okNumbers(f.rain) && okNumbers(f.cycles || 0);
  if (!ok) throw new Error("That is not a station saved from this page.");
  const file = {}; for (const k of ["lat", "lon", "period", "cover", "wind", "cycles", "numbers", "warm", "spread", "rain", "top", "trim"]) file[k] = f[k]; if (Array.isArray(f.since) && f.since.length < 200 && f.since.every(Number.isFinite)) file.since = f.since; file.key = r.key; file.cyclesource = { max: "reanalysis", min: "reanalysis", rain: "reanalysis" }; file.source = { rain: "gauge", km: null, sun: "era5" };
  return { row: { key: r.key, name: tidy(r.name) || "My station", state: "", country: r.told ? "your place" : "your station", lat: +r.lat, lon: +r.lon, pace: +r.pace, airport: tidy(r.airport, 60), air: true, mine: true, told: !!r.told, near: tidy(r.near, 60) }, file, report: s.report && typeof s.report === "object" ? { lines: (Array.isArray(s.report.lines) ? s.report.lines : []).slice(0, 12).map(x => tidy(x, 300)) } : { lines: [] } };
}
function keepMine() { try { localStorage.setItem("stations", JSON.stringify(MINE)); return true; } catch (e) { return false; } }
function addMine(s) { MINE = MINE.filter(m => m.row.key !== s.row.key).concat(s); store[s.row.key] = Promise.resolve(dress(JSON.parse(JSON.stringify(s.file)), s.row)); ALL = ALL.filter(c => c.key !== s.row.key).concat(s.row); drawMine(); }
function drawMine() { $("mine").innerHTML = MINE.map(m => `<button data-c="${m.row.key}">${esc(m.row.name)}</button>`).join(""); $("minehead").hidden = !MINE.length; }
function drawReport() { const m = city && MINE.find(x => x.row.key === city.key); $("minebox").hidden = !m; if (m) { $("minetitle").textContent = m.row.told ? `How ${m.row.name} was made` : `How your file for ${m.row.name} was read`; $("minelist").innerHTML = m.report.lines.map(l => `<li>${esc(l)}</li>`).join(""); } }
const opened = f => (/\.gz$/i.test(f.name) ? new Response(f.stream().pipeThrough(new DecompressionStream("gzip"))).text() : f.text());
/* A real file to try: five years of hourly readings from Geraldton Airport. */
async function trySample() {
  if (making) return; $("stnote").textContent = "Fetching the sample…"; let text; try { const r = await fetch("../data/sample-station.csv?v=47"); if (!r.ok) throw 0; text = await r.text(); } catch (e) { $("stnote").textContent = "The sample could not be loaded. Check the connection and try again."; return; }
  $("stname").value = "Geraldton sample"; $("stlat").value = "-28.80"; $("stlon").value = "114.70"; for (const k of ["stclock", "stunit", "stwind"]) $(k).value = ""; makeStation(text);
}
async function makeStation(sample) {
  const say = t => ($("stnote").textContent = t), files = sample ? [] : [...$("stfile").files], file = files[0], degrees = (id, back) => { const t = $(id).value.trim().replace(/[−–]/g, "-").replace(/(\d),(\d)/, "$1.$2"), v = parseFloat(t); return back.test(t) ? -Math.abs(v) : v; }, lat = degrees("stlat", /s(outh)?$/i), lon = degrees("stlon", /w(est)?$/i);
  if (making) return; if (!file && !sample) return say("Choose a file first."); if (files.reduce((s, f) => s + f.size, 0) > 150e6) return say("That is over 150 MB. Use about 15 years at most, and try again.");
  say("Reading the file…"); $("stgo").disabled = true; let texts; try { texts = sample ? [sample] : await Promise.all(files.map(opened)); } catch (e) { return say("That file could not be opened."); } finally { $("stgo").disabled = false; }
  const text = texts[0];
  if (/^\s*\{/.test(text)) { try { const s = checked(JSON.parse(text)); addMine(s); keepMine(); await setCity(s.row.key); say(`${s.row.name} is ready.`); } catch (e) { say(e instanceof SyntaxError ? "That is not a station saved from this page." : e.message); } return; }
  if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return say("Type the station’s latitude and longitude, such as −31.95 and 115.86. South and west are negative.");
  await airReady; const here = { lat, lon }, near = ALL.filter(c => !c.mine).reduce((a, c) => (kmBetween(c, here) < kmBetween(a, here) ? c : a)), km = kmBetween(near, here); let base; try { base = await fetchCity(near.key); } catch (e) { return say("The page could not load the nearest place. Check the connection and try again."); }
  const own = Math.round((base.numbers.noon - 12 + base.lon / 15) * 4) / 4, zone = km < 600 ? own : Math.round(lon / 15), name = tidy($("stname").value) || file && tidy(file.name.replace(/\.[^.]+$/, "")) || "My station", key = `my-${near.key}-${Date.now().toString(36)}`;
  making = { key, name, near, km, lat, lon }; $("stgo").disabled = true; $("stbar").hidden = false; $("stbar").value = 0; say("Reading the file…"); const { history, climate, air, ...plainBase } = base;
  worker.postMessage({ type: "station", texts, key, lat, lon, zone, noon: 12 + zone - lon / 15, clock: $("stclock").value, unit: $("stunit").value, windUnit: $("stwind").value, base: plainBase });
}
async function madeStation(m) {
  const q = making; making = null; $("stgo").disabled = false; $("stbar").hidden = true; const R = m.report, few = R.years < 3, thing = { temp: "temperature", dew: "dew point", humidity: "humidity", wind: "wind", rain: "rain" }, kept = k => k === "temp" || k === "wind" && R.got.includes("windk") || k === "rain" && R.got.includes("rain") || (k === "dew" || k === "humidity") && R.got.includes("dew"), have = Object.keys(R.found).filter(kept), place = shortName(q.near), missing = [["dew", "humidity"], ["windk", "wind"], ["rain", "rain"]].filter(x => !R.got.includes(x[0])).map(x => x[1]);
  const lines = [`Used: ${have.map(k => `${thing[k]} (${R.found[k]})`).join(", ")}.`, `${R.full.toLocaleString("en-AU")} complete days were found, ${R.period[0]} to ${R.period[1]}. That is ${Math.round(100 * R.share)}% of the days in that time.`, `The times were read as ${R.use === "utc" ? "UTC and moved to local standard time" : "local standard time"}. The warmest part of the day comes out near ${R.at}. If that looks wrong, choose how the times are written and make it again.`, ...R.notes];
  if (R.wild) lines.push(R.wild === 1 ? "One reading that jumped more than 8 °C and back was left out." : `${R.wild.toLocaleString("en-AU")} readings that jumped more than 8 °C and back were left out.`); if (R.running) lines.push("Rain was read as a running total."); if (R.every >= 1) lines.push(`Readings are about ${R.every === 1 ? "an hour" : R.every + " hours"} apart, so very quick changes will look a little gentler than they were.`);
  lines.push(`From ${place}, ${Math.round(q.km).toLocaleString("en-AU")} km away: ${missing.concat(["sunshine", "gusts", "thunder", "wind direction", "rare extremes", "future warming"]).join(", ")}.`); if (q.km > 150) lines.push(`${place} is a long way off, so treat those as rough.`); if (few) lines.push(`With ${R.years < 1.5 ? "about one year" : "only " + R.years.toFixed(1) + " years"} of data, averages can be out by half a degree or more, and unusual years are mostly guesswork. Five years or more is better.`);
  const s = checked({ row: { key: q.key, name: q.name, lat: q.lat, lon: q.lon, pace: q.near.pace, airport: `your own file, ${R.period[0]} to ${R.period[1]}`, near: place }, file: m.file, report: { lines } });
  addMine(s); const saved = keepMine(); $("stnote").textContent = `${q.name} is ready. ${saved ? "It stays in this browser until you remove it." : "This browser won’t keep it, so save it as a file if you want it again."}`; await setCity(q.key); $("minebox").scrollIntoView({ behavior: "smooth", block: "center" });
}
/* ---- a place from typed monthly temperatures and plain clues ---- */
const boxes = id => [...$(id).children].map(l => l.lastElementChild);
/* Twelve boxes, one a month. A row pasted into one fills it and the ones after it; Enter moves on. */
function monthBoxes(id, what) {
  const apple = /iP(hone|ad|od)/.test(navigator.userAgent);   // the iPhone's number pad has no minus sign
  $(id).innerHTML = MON.map(m => `<label>${m}<input inputmode="${apple ? "text" : "decimal"}" autocomplete="off" enterkeyhint="next" aria-label="${what}, ${m}"></label>`).join(""); const B = boxes(id);
  B.forEach((b, i) => {
    b.oninput = showTold; b.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); const all = boxes("tehigh").concat($("telowbox").hidden ? [] : boxes("telow")); (all[all.indexOf(b) + 1] || $("tehot")).focus(); } };
    b.onpaste = e => { const v = Station.typed((e.clipboardData || window.clipboardData).getData("text")); if (v.length < 2) return; e.preventDefault(); fillBoxes(id, v, i); showTold(); };
  });
}
/* A row copied from a table can carry the yearly figure at the end, which is left out. */
const fillBoxes = (id, v, from = 0) => boxes(id).forEach((b, i) => { if (i >= from && i - from < v.length) b.value = v[i - from]; });
function readTold() { const F = $("teunit").value === "F", one = b => { const v = Station.typed(b.value); return v.length === 1 ? (F ? +((v[0] - 32) / 1.8).toFixed(2) : v[0]) : NaN; }, means = $("tewhat").value === "mean"; return { means, a: boxes("tehigh").map(one), b: boxes("telow").map(one), F }; }
function showTold() {
  const q = readTold(), full = v => v.every(Number.isFinite), ok = full(q.a) && (q.means || full(q.b)), svg = $("techart"), n = v => v.filter(Number.isFinite).length; $("telowbox").hidden = q.means; $("tehighname").textContent = q.means ? "Average temperatures" : "Average highs"; svg.toggleAttribute("hidden", !ok);
  for (const id of ["tehigh", "telow"]) for (const b of boxes(id)) b.classList.toggle("bad", !!b.value.trim() && Station.typed(b.value).length !== 1 && b.value.trim() !== "-");
  const done = n(q.a) + (q.means ? 0 : n(q.b)), all12 = q.means ? 12 : 24; $("tecount").textContent = ok ? "All filled in. Check that the chart looks right." : done ? `${done} of ${all12} filled in.` : ""; if (!ok) return;
  const all = q.means ? q.a : q.a.concat(q.b), lo = Math.floor(Math.min(...all) - 2), hi = Math.ceil(Math.max(...all) + 2), f = frame(svg, 0, 12, lo, hi), P = v => v.map((x, i) => [f.X(i + 0.5), f.Y(x)]);
  svg.innerHTML = f.s + line(P(q.a), q.means ? "var(--ink)" : "var(--hot)", 2.5) + (q.means ? "" : line(P(q.b), "var(--cool)", 2.5)) + "JFMAMJJASOND".split("").map((t, i) => `<text x="${f.X(i + 0.5)}" y="${f.base}" text-anchor="middle">${t}</text>`).join("");
}
/* A real town with no airport here. Bureau of Meteorology station 009617, 1998 to 2026. */
function tryTold() {
  const v = { tename: "Bridgetown", telat: "-33.95", telon: "116.13", tewhat: "both", teunit: "C", teyears: "2001-2025", tehigh: "30.0 29.8 27.4 23.3 19.7 16.7 15.8 16.5 17.9 20.5 24.4 27.9", telow: "13.1 13.5 12.2 9.2 6.7 5.4 4.8 5.2 6.0 7.2 9.4 11.2", terain: "727", tehotdays: "", teover: "35", tewind: "", tebreeze: "", tesudden: "", tehot: "", tecold: "" };
  for (const k in v) if (k === "tehigh" || k === "telow") fillBoxes(k, Station.typed(v[k])); else $(k).value = v[k]; showTold(); makeTold();
}
async function makeTold() {
  const say = t => ($("tenote").textContent = t), degrees = (t, back) => { t = t.trim().replace(/[−–]/g, "-"); const v = parseFloat(t); return back.test(t) ? -Math.abs(v) : v; }; if (making) return;
  const pair = $("telat").value.replace(/[−–]/g, "-").match(/^\s*(-?[\d.]+)[°\s]*([ns]?)\w*\s*[,;\s]\s*(-?[\d.]+)[°\s]*([ew]?)\w*\s*$/i); if (pair && !$("telon").value.trim()) { $("telat").value = pair[1] + pair[2]; $("telon").value = pair[3] + pair[4]; }
  const lat = degrees($("telat").value, /s(outh)?$/i), lon = degrees($("telon").value, /w(est)?$/i), q = readTold(), one = id => { const v = Station.typed($(id).value)[0]; return v === undefined ? undefined : q.F ? (v - 32) / 1.8 : v; };
  if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180) || !$("telat").value.trim()) return say("Type the latitude and longitude, such as −33.95 and 116.13. South and west are negative.");
  const gap = v => v.findIndex(x => !Number.isFinite(x)), g = gap(q.a), h = q.means ? -1 : gap(q.b); if (g >= 0 || h >= 0) { const b = g >= 0 ? boxes("tehigh")[g] : boxes("telow")[h]; b.focus(); return say(`Fill in the ${q.means ? "average" : g >= 0 ? "high" : "low"} for ${MON[g >= 0 ? g : h]}.`); }
  if (!q.means && q.a.some((v, m) => v <= q.b[m])) return say(`The low for ${MON[q.a.findIndex((v, m) => v <= q.b[m])]} is as warm as the high. Check the two boxes.`);
  if (q.a.concat(q.means ? [] : q.b).some(v => v < -75 || v > 52)) return say("Those temperatures are outside anything on Earth. Check whether they are in °C or °F.");
  const want = { lat, lon, clue: {} }, hot = one("tehot"), cold = one("tecold"), rain = Station.typed($("terain").value.replace(/,(?=\d{3})/g, ""))[0]; if (q.means) want.mean = q.a; else { want.max = q.a; want.min = q.b; }
  for (const [k, id] of [["wind", "tewind"], ["breeze", "tebreeze"], ["sudden", "tesudden"]]) if ($(id).value) want.clue[k] = +$(id).value;
  const top = Math.max(...q.a), low = Math.min(...(q.means ? q.a : q.b)); if (hot !== undefined) { if (hot < top + 1 || hot > 60) return say("The hottest day ever should be well above the warmest average high."); want.hottest = hot; } if (cold !== undefined) { if (cold > low - 1 || cold < -95) return say("The coldest night ever should be well below the coldest average low."); want.coldest = cold; } const hotdays = Station.typed($("tehotdays").value)[0], over = +$("teover").value; if (hotdays !== undefined) { if (hotdays < 0 || hotdays > 120) return say("Pick a hotter mark for the hot days, one that fewer than 60 days a year pass."); if (hot !== undefined && hotdays >= 0.3 && hot <= over) return say(`Days above ${over} °C don’t fit with a hottest day ever of ${hot.toFixed(1)} °C.`); want.hotdays = { over, days: hotdays }; } if (rain >= 0) want.yearly = Math.min(12000, Math.max(1, rain));
  await airReady; const here = { lat, lon }, near = ALL.filter(c => !c.mine).reduce((a, c) => (kmBetween(c, here) < kmBetween(a, here) ? c : a)), km = kmBetween(near, here); let base; try { base = await fetchCity(near.key); } catch (e) { return say("The page could not load the nearest place. Check the connection and try again."); }
  const name = tidy($("tename").value) || "My place", key = `my-${near.key}-${Date.now().toString(36)}`; making = { key, name, near, km, lat, lon, want: JSON.parse(JSON.stringify(want)), told: true }; $("tego").disabled = $("tetry").disabled = true; $("tebar").hidden = false; $("tebar").value = 0; const { history, climate, air, ...plain } = base;
  worker.postMessage({ type: "describe", key, want, cities: D.cities.map(c => c.key), period: $("teyears").value.split("-").map(Number), base: plain });
}
async function madeTold(m) {
  const q = making, w = q.want; endMaking(); const named = h => { const c = rowOf(h.key); return `${c ? (c.air && c.airport ? `${c.airport} in ${c.country}` : fullName(c)) : h.key} (${Math.round(100 * h.share)}%, ${Math.round(h.km).toLocaleString("en-AU")} km away)`; }, H = m.helpers, clues = [["wind", { 0: "a calm place", 1: "ordinary wind", 2: "a windy place" }], ["breeze", { 0: "little change in wind through the day", 1: "some wind in the afternoon", 2: "strong afternoon winds" }], ["sudden", { 0: "gentle changes", 1: "some sudden cool changes", 2: "many sudden cool changes" }]].filter(c => w.clue[c[0]] !== undefined).map(c => c[1][w.clue[c[0]]]);
  if (w.hottest !== undefined) clues.push(`a record high of ${w.hottest.toFixed(1)} °C`); if (w.coldest !== undefined) clues.push(`a record low of ${w.coldest.toFixed(1).replace("-", "−")} °C`); if (w.hotdays) clues.push(`${w.hotdays.days} days a year above ${w.hotdays.over} °C`); if (w.yearly) clues.push(`${Math.round(w.yearly).toLocaleString("en-AU")} mm of rain a year`);
  const lines = [`You typed: ${w.mean ? "12 monthly averages" : "12 average highs and 12 average lows"}${clues.length ? ", " + clues.join(", ") : ""}.`, `Borrowed for the rest: ${H.map(named).join("; ")}. They were picked because they are near and have a similar year.`, `Wind direction and future warming come from ${fullName(q.near)}, ${Math.round(q.km).toLocaleString("en-AU")} km away.`, "In a test on 121 airports described this way, days above 35 °C were out by about 3 a year. Rain was out by about 11% and wind by 13% without a clue."];
  if (w.mean) lines.push("With averages only, the gap between day and night is a guess, so highs and lows are rougher."); if (H[0].km > 300 || H[0].gap > 3) lines.push("No place here is both close and alike, so treat the details as rough.");
  addMine(checked({ row: { key: q.key, name: q.name, lat: q.lat, lon: q.lon, pace: q.near.pace, told: true, airport: "monthly temperatures you typed", near: shortName(q.near) }, file: m.file, report: { lines } })); const kept = keepMine();
  $("tenote").textContent = `${q.name} is ready. ${kept ? "It stays in this browser until you remove it." : "This browser won’t keep it, so save it as a file if you want it again."}`; await setCity(q.key); $("minebox").scrollIntoView({ behavior: "smooth", block: "center" });
}
function endMaking() { making = null; $("tego").disabled = $("tetry").disabled = $("stgo").disabled = false; $("tebar").hidden = $("stbar").hidden = true; }
function ownWay(way) { $("way-tell").setAttribute("aria-pressed", way === "tell"); $("way-file").setAttribute("aria-pressed", way === "file"); $("tellbox").hidden = way !== "tell"; $("ownbox").hidden = way !== "file"; }
function saveMine() { const m = MINE.find(x => x.row.key === city.key); if (m) hand(`${m.row.name.replace(/[^\p{L}\p{N}]+/gu, "_")}.station.json`, JSON.stringify(m), "application/json"); }
function dropMine() { const k = city.key; MINE = MINE.filter(m => m.row.key !== k); keepMine(); delete store[k]; ALL = ALL.filter(c => c.key !== k); if (rivals) rivals = rivals.filter(r => r !== k); drawMine(); setCity(k.split("-")[1]); }
async function hand(name, text, type) {
  try {
    if (downloads) await downloads.save({ filename: name, data: text });
    else { const a = document.createElement("a"), u = URL.createObjectURL(new Blob([text], { type })); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
  } catch (e) { $("msg").textContent = "The file was not saved."; }
}
const fetchCity = key => (store[key] ||= fetch(rowOf(key).air ? `../data/air/${key}.json?v=47` : `../data/city/${key}.json?v=47`).then(r => { if (!r.ok) throw new Error(key); return r.json(); }).then(o => (rowOf(key).air ? dress(o, rowOf(key)) : o)).catch(e => { delete store[key]; throw e; }));
async function setCity(key, keep) {
  if (!rowOf(key)) await airReady; if (!rowOf(key)) { key = "singapore"; keep = null; }
  wanted = key; $("city").value = rowOf(key).air ? "" : key; let next;
  try { next = await fetchCity(key); } catch (e) { $("msg").textContent = "That city could not be loaded. Check the connection and try again."; if (city) $("city").value = city.air ? "" : city.key; return; }
  if (wanted !== key) return;                        // another city was picked while this one loaded
  kind = ""; if (city && seed >= 70000) seed = 1 + Math.floor(Math.random() * 60000); city = next; numbers = keep || JSON.parse(JSON.stringify(city.numbers)); edited = !!keep;
  try { localStorage.setItem("city", city.key); } catch (e) {} address();
  drawCity(); drawBorrow(); dayIntro(); request(); if (page === "freak") drawFreak(); if (isExpert(tab)) expert.open(tab); if (tab === "past") past.open();
}

// ---- saving ----
async function save() {
  const y = last.year, rows = ["time,temp_c,humidity_pct,wet_bulb_c,rain_mm,wind_ms,sunlight_wm2,cloud_pct,snow_cm,gust_ms,wind_from_deg,feels_like_c,thunder,made_up"], start = Date.UTC(y, 0, 1);
  for (let i = 0; i < last.values.length; i++) {
    const t = last.values[i], rh = last.humidity[i];
    rows.push([new Date(start + i * 18e5).toISOString().slice(0, 16).replace("T", " "), t.toFixed(1), rh.toFixed(0), rh > 5 && t > -20 ? Engine.wetBulb(t, rh).toFixed(1) : "", last.rain[i].toFixed(2), last.wind[i].toFixed(1), last.solar[i].toFixed(0), (100 * last.cloud[i]).toFixed(0), last.snow[i].toFixed(1), last.gust[i].toFixed(1), last.direction ? last.direction[i].toFixed(0) : "", last.feels[i].toFixed(1), last.thunder[i], "yes"].join());
  }
  const name = `made-up_${city.key}_${y}_${$("path").value}_seed${seed}${last.years > 1 ? "_" + last.years + "years" : ""}${edited ? "_edited" : ""}${guess ? "_best-guess" : tweaked() ? "_whatif" : ""}.csv`, text = rows.join("\n") + "\n";
  hand(name, text, "text/csv");
}

// ---- expert mode, in expert.js ----
const flatGrowth = (y, which) => world(y, undefined, which) - baseWorld(city);
const nudged = () => { scene = ""; for (const k in DIALS) $("d-" + k).value = dials[k] || 0; for (const k in CYCLES) $("c-" + k).value = cycles[k] || 0; nameDials(); nameCycles(); drawMixer(); named(); request(300); };
function startExpert() {
  expert = makeExpert({ $, esc, frame, line, hand, MON, worker, now: NOW, paths: PATHS, tab: () => tab, expert: isExpert, city: () => city, ready: () => libraryReady && !!city, edited: () => edited, seed: () => seed, year: () => +$("year").value, path: () => $("path").value, dials: () => dials, cycles: () => cycles,
    limits: () => Object.fromEntries(Object.entries(DIALS).map(([k, d]) => [k, [d[1], d[2]]])), place: () => ({ key: city.key, numbers, trim: edited ? null : city.trim }), plain: () => ({ numbers: city.numbers, trim: city.trim }),
    change: which => Engine.changes(city, numbers, flatGrowth(+$("year").value, which), dialled(), cycles), today: () => Engine.changes(city, city.numbers, growth(city, NOW)),
    setYear: y => setYear(y, 300), setPath: p => { $("path").value = p; named(); address(); drawWorld(); drawClimate(); request(300); }, setSeed: v => { seed = v; kind = ""; request(300); address(); },
    setDial: (k, v) => { dials[k] = v; nudged(); }, setCycle: (k, v) => { cycles[k] = v; nudged(); }, reset: () => { dials = {}; cycles = {}; nudged(); setYear(NOW, 300); } });
}

async function start() {
  [D, G, season.official] = await Promise.all(["../data/cities.json?v=47", "../data/gmst.json?v=47", "../data/official.json?v=47"].map(u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); })));
  Object.assign(OUTLOOK, season.official.outlook); if (Date.now() > Date.parse(season.official.ends) + 864e5) delete PAGES.future.season;   // that season is over
  const regions = [...new Set(D.cities.map(c => c.region))].sort();
  $("city").innerHTML = regions.map(g => `<optgroup label="${esc(g)}">${D.cities.filter(c => c.region === g).sort((a, b) => a.name.localeCompare(b.name)).map(c => `<option value="${c.key}">${esc(c.name)}, ${esc(c.country)}</option>`).join("")}</optgroup>`).join("").replaceAll(">Singapore, Singapore<", ">Singapore<").replaceAll(">Kuwait City, Kuwait<", ">Kuwait City<");
  ALL = D.cities.slice(); try { for (const s of JSON.parse(localStorage.getItem("stations") || "[]")) try { addMine(checked(s)); } catch (e) {} } catch (e) {} $("stgo").onclick = () => makeStation(); $("sttry").onclick = trySample; $("way-tell").onclick = () => ownWay("tell"); $("way-file").onclick = () => ownWay("file"); $("tego").onclick = makeTold; $("tetry").onclick = tryTold; monthBoxes("tehigh", "Average high"); monthBoxes("telow", "Average low"); for (const k of ["tewhat", "teunit"]) $(k).oninput = showTold; $("minesave").onclick = saveMine; $("minedrop").onclick = dropMine; $("mine").onclick = e => { const b = e.target.closest("button"); if (b) setCity(b.dataset.c); };
  $("city").insertAdjacentHTML("afterbegin", `<option value="" disabled hidden>Main cities</option>`);
  airReady.then(() => { const near = c => D.cities.some(d => Math.abs(d.lat - c.lat) < 0.03 && Math.abs(d.lon - c.lon) < 0.03); AIR = AIR.filter(c => !near(c)); ALL = D.cities.concat(AIR, MINE.map(m => m.row)); $("count").textContent = ALL.length.toLocaleString("en-AU"); $("homecount").textContent = `${ALL.length.toLocaleString("en-AU")} places are ready to go, and you can add your own.`; if (land) drawMap(); if (document.activeElement === $("find")) search(); });
  $("mixmonths").innerHTML = $("months").innerHTML = MON.map(m => `<span>${innerWidth < 480 ? m[0] : m}</span>`).join("");
  let kept = "singapore"; try { kept = localStorage.getItem("city") || kept; } catch (e) {}
  $("year").min = NOW; const A = readAddress(); if (A.c) kept = A.c; $("year").value = A.y; $("path").value = A.p; seed = A.w; guess = A.o;
  startExpert(); past = makePast({ $, esc, frame, hand, now: NOW, version: 38, city: () => city, page: () => page, address: () => address(), go: p => show("past", true, p) }); past.fromAddress(); const boot = s => {
    if (s && s.city) { $("year").value = s.year; $("path").value = PATHS[s.path] ? s.path : "high"; seed = s.seed; $("from").value = s.from; $("years").value = s.years || 1; dials = s.dials || {}; cycles = s.cycles || {}; layer = LAYERS[s.layer] ? s.layer : "values"; }
    drawLayers(); drawDials(); drawMixer(); clock = (+$("from").value + 7) * 48 + 28;
    named(); show(A.t, false, A.g); if (A.spot) setTimeout(goSpot, 1200, A.spot); setCity(s && s.city || kept, s && s.numbers);
  };
  const hot = window.claude && window.claude.hot;
  if (hot) { hot.snapshot(state); hot.ready ? hot.ready(boot) : boot(hot.data); } else boot();
  worker.postMessage({ type: "load" });

  $("dgo").onclick = () => askFuture(); $("dhot").onclick = () => askFuture("hot"); $("over").oninput = drawOver;
  for (const k of ["dmonth", "dyear", "dpath"]) $(k).onchange = () => { if (FD || fwant) askFuture(); };
  $("city").onchange = e => setCity(e.target.value);
  const choose = key => { setCity(key); $("find").value = ""; search(); };
  $("find").oninput = () => search(); $("find").onkeydown = e => { if (e.key === "Enter") { const h = search(); if (h[0]) { choose(h[0].key); e.target.blur(); } } };
  $("hits").onclick = e => { const b = e.target.closest("button"); if (b) choose(b.dataset.c); };
  $("map").onclick = e => { const r = $("map").getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 360 - 180, y = 80 - (e.clientY - r.top) / r.height * 140, far = c => Math.hypot((c.lon - x) * Math.cos(c.lat * Math.PI / 180), c.lat - y); choose(ALL.reduce((a, c) => (far(c) < far(a) ? c : a)).key); };
  const tap = (id, f) => ($(id).onclick = e => { const b = e.target.closest("button"); if (b) f(b.dataset); });
  $("born").innerHTML = `<option value="0">Pick a year</option>` + Array.from({ length: NOW - 1949 }, (_, i) => `<option>${NOW - i}</option>`).join(""); $("born").onchange = e => { born = +e.target.value; drawSince(); };
  tap("events", b => { const [, k, by] = OCEANS[b.i]; cycles[k] = cycles[k] === by ? 0 : by; mixed(); });
  tap("rosetimes", b => { when = b.w; drawRose(); }); $("rosemonth").innerHTML = ["All year", ...LONGMON].map((m, i) => `<option value="${i - 1}">${m}</option>`).join(""); $("rosemonth").onchange = e => { roseMonth = +e.target.value; drawRose(); };
  tap("nudges", b => { const [, , k, by] = NUDGES[b.i], [, lo, hi] = DIALS[k]; dials[k] = Math.max(lo, Math.min(hi, (dials[k] || 0) + by)); mixed({ wait: 150 }); });
  tap("presets", b => { cycles = {}; if (scene === b.p) { dials = {}; mixed(); } else { dials = Object.assign({}, PRESETS[b.p].dials); mixed({ scene: b.p, pick: PRESETS[b.p].pick }); } });
  tap("printyear", b => setYear(+b.y)); tap("printcards", b => { if (b.off) { rivals = rivals.filter(k => k !== b.off); rivals.own = true; drawPrints(); } });
  const rival = key => { rivals = rivals.filter(k => k !== key && k !== city.key).slice(0, 2).concat(key); rivals.own = true; $("versus").value = ""; $("vhits").innerHTML = ""; drawPrints(); };
  $("versus").oninput = () => search("versus", "vhits"); $("versus").onkeydown = e => { if (e.key === "Enter") { const h = search("versus", "vhits"); if (h[0]) rival(h[0].key); } }; tap("vhits", b => rival(b.c));
  tap("wallsort", b => { wall = b.w; drawWall(); }); tap("wall", b => { if (rivals.includes(b.c) || b.c === city.key) return; rival(b.c); $("prints").scrollIntoView({ behavior: "smooth" }); }); $("wallbox").ontoggle = () => $("wallbox").open && drawWall();
  $("surprise").onclick = surprise; $("unmix").onclick = () => { dials = {}; cycles = {}; mixed(); };
  $("cycles").oninput = e => { cycles[e.target.id.slice(2)] = +e.target.value; mixed({ wait: 250 }); };
  fetch("../data/land.json").then(r => r.json()).then(j => { land = j.path; drawMap(); }).catch(() => {});
  $("chat").onclick = $("more").onclick = () => { line2++; chat(); }; $("farnext").onclick = () => meetTwin((farAt + 1) % far.length);
  $("fargo").onclick = () => { if (twin) { setCity(twin.key); scrollTo({ top: 0, behavior: "smooth" }); } };
  $("twins").onclick = e => { const b = e.target.closest("button"); if (b) { setYear(NOW); setCity(b.dataset.c); show("place", true, "map"); scrollTo({ top: 0 }); } };
  $("speed").onclick = e => { const b = e.target.closest("button"); if (b) { setCity(b.dataset.c); show("place", true, "map"); scrollTo({ top: 0 }); } };
  $("path").onchange = () => setYear($("year").value); $("year").oninput = () => setYear($("year").value, 120); $("when").onchange = e => (e.target.value === "guess" ? setGuess(true) : setYear(e.target.value)); $("wpath").innerHTML = $("path").innerHTML; $("wpath").onchange = e => { $("path").value = e.target.value; setYear($("year").value); };
  const turn = (t, p) => { show(t, true, p); if (!settle(t, p)[2]) scrollTo({ top: 0 }); }, open = id => turn(...id.split("."));
  $("tabs").onclick = e => { const b = e.target.closest("button"); if (b) open(b.dataset.t === "about" ? "about.how" : firstOf(b.dataset.t)); };
  $("pages").onclick = e => { const b = e.target.closest("button"); if (b) open(b.dataset.id); };
  $("logo").onclick = e => { e.preventDefault(); open("home.main"); }; $("back").onclick = $("toexplore").onclick = () => open("explore.all"); $("jumpto").onchange = e => open(e.target.value); $("togenerate").onclick = $("demogo").onclick = () => open("weather.year"); $("homereport").onclick = () => open("future.season"); $("tomany").onclick = () => open("setup.all"); $("futmake").onclick = () => { lent = false; open("weather.year"); };
  document.addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (b) open(b.dataset.go); }); $("changeplace").onclick = () => $("find").focus();
  for (const id of ["steps", "xsteps"]) $(id).onclick = e => { const a = e.target.closest("a"); if (a) { e.preventDefault(); goSpot(a.hash.slice(1)); } };
  const mark = () => { for (const id of ["steps", "xsteps"]) { const A = [...$(id).children]; if (!A[0].offsetParent) continue; const line = $(id).getBoundingClientRect().bottom + 60, seen = A.filter(a => $(a.hash.slice(1)).getBoundingClientRect().top <= line), at = innerHeight + scrollY >= document.documentElement.scrollHeight - 4 ? A[4] : seen[seen.length - 1] || A[0]; A.forEach(a => a.toggleAttribute("aria-current", a === at)); } }; addEventListener("scroll", mark, { passive: true }); mark();
  $("standout").onclick = e => { const b = e.target.closest("button"); if (b) { goTo(+b.dataset.day * 48 + 28); goSpot("s-close"); } }; $("demoagain").onclick = () => $("again").click(); $("watchbox").ontoggle = drawSky; $("demomonths").innerHTML = $("months").innerHTML;
  const start1 = key => { setCity(key); $("homefind").value = ""; search("homefind", "homehits"); }; $("homefind").oninput = () => search("homefind", "homehits"); $("homefind").onkeydown = e => { if (e.key === "Enter") { const h = search("homefind", "homehits"); if (h[0]) { start1(h[0].key); e.target.blur(); } } }; tap("homehits", b => b.c && start1(b.c));
  $("tomake").onclick = () => open("weather.year"); $("toclimate").onclick = () => open("future.ahead");
  $("totwin").onclick = () => { const f = $("far"); f.tabIndex = -1; f.focus({ preventScroll: true }); scrollTo({ top: f.getBoundingClientRect().top + scrollY - document.querySelector(".top").offsetHeight - 16, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); };
  $("next").onclick = () => turn($("next").dataset.t, $("next").dataset.p); $("tocredits").onclick = e => { e.preventDefault(); turn("about", "credits"); }; $("totrust").onclick = e => { e.preventDefault(); turn("about", "trust"); }; $("tomethod").onclick = e => { e.preventDefault(); goSpot("p-method"); };
  $("normal").onclick = () => { dials = {}; cycles = {}; mixed(); setYear(NOW); };
  $("seasonpdf").onclick = () => savePdf(season.report, "seasonpdf", "seasonnote", "season-ahead"); $("weekspdf").onclick = () => savePdf(soon.report, "weekspdf", "weeksnote", "next-few-weeks"); $("toweeks").onclick = () => { open("future.weeks"); scrollTo({ top: 0 }); }; $("tomonths").onclick = () => { open("future.season"); scrollTo({ top: 0 }); }; $("toseason").onclick = () => show("future", true, "season"); tap("freakkind", b => { freak.kind = b.k; drawFreak(); }); tap("freakruns", b => { freak.run = +b.r; drawFreak(); }); $("freakat").oninput = e => { freak.x = +e.target.value; drawFreak(); }; $("freakrec").onclick = () => { freak.x = city.freak.top[freak.kind + freak.run][0]; drawFreak(); };
  $("guessgo").onclick = () => setGuess(!guess); $("guesssee").onclick = () => { show("weather", true, "year"); scrollTo(0, 0); }; $("guessmade").textContent = OUTLOOK.made; document.querySelectorAll(".gy").forEach(e => { e.textContent = OUTLOOK.year; });
  addEventListener("popstate", () => { const a = readAddress(); past.fromAddress(); if (tab === "past" && a.t === "past") past.draw(); if (a.w !== seed) { seed = a.w; kind = ""; request(); } if (a.t !== tab || (a.g || Object.keys(PAGES[tab])[0]) !== page) show(a.t, false, a.g); if (a.spot) goSpot(a.spot); if (a.o !== guess) { setGuess(a.o); return; } if (+$("year").value !== a.y || $("path").value !== a.p) { $("path").value = a.p; $("year").value = a.y; named(); drawWorld(); drawClimate(); request(); } if (a.c && a.c !== city.key) setCity(a.c); });
  $("years").onchange = () => { view = 0; request(); };
  $("layers").onclick = e => { const b = e.target.closest("button"); if (b) { layer = b.dataset.k; drawLayers(); if (last) drawStrip(); } };
  $("which").onclick = e => { const b = e.target.closest("button"); if (b) { view = +b.dataset.v; drawWhich(); drawSpells(); drawCompare(); clock = Math.min(clock, daysIn(view) * 48 - 1); $("clock").max = daysIn(view) * 48 - 1; drawStrip(); drawClose(); drawSky(); drawJumps(); } };
  $("dials").oninput = e => { dials[e.target.id.slice(2)] = +e.target.value; mixed({ wait: 250 }); };
  $("play").onclick = () => play(!playing); $("clock").oninput = () => { play(false); clock = +$("clock").value; drawSky(); };
  $("kinds").onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.k) { view = 0; $("years").value = 1; unusual(b.dataset.k); } else $("again").click(); };
  const pickSeed = () => { const v = Math.round(+$("seed").value); if (v >= 1 && v <= 999999 && v !== seed) { seed = v; kind = ""; request(); } else $("seed").value = seed; }; $("seed").onchange = pickSeed; $("seed").onkeydown = e => { if (e.key === "Enter") { pickSeed(); e.target.blur(); } };
  $("link").onclick = async () => { address(); const own = city.air && city.air.mine, b = $("link"); if (own) { $("seednote").textContent = "Your own station is only in this browser, so a link to it won’t open elsewhere. Save it as a file under Generate data, Your own place, to share it."; return; } try { await navigator.clipboard.writeText(location.href); b.textContent = "Link copied"; } catch (e) { b.textContent = "See address bar"; } setTimeout(() => (b.textContent = "Copy link"), 2500); $("seednote").textContent = tweaked() || +$("years").value > 1 ? "The link holds the place, year and seed number. It doesn’t hold your changes or the number of years." : ""; };
  $("again").onclick = () => { kind = ""; seed = 1 + Math.floor(Math.random() * 60000); request(); };
  const goTo = (at, move = true) => { play(false); clock = at; if (move) $("from").value = Math.max(0, Math.min(daysIn(view) - 14, Math.floor(at / 48) - 6)); drawClose(); drawSky(); };   // the charts and the sky move together
  $("from").oninput = () => last && goTo((+$("from").value + 6) * 48 + 28, false);
  $("spots").innerHTML = Object.entries(JUMPS).map(([k, j]) => `<button data-j="${k}">${j[0]} ${j[4]}</button>`).join(""); tap("spots", b => last && goTo(peakOf(b.j)));
  $("save").onclick = () => last && save();
  const strip = $("strip"), tip = $("tip"), at = e => { const r = strip.getBoundingClientRect(); return [Math.max(0, Math.min(daysIn(view) - 1, Math.floor((e.clientX - r.left) / r.width * daysIn(view)))), Math.max(0, Math.min(47, Math.floor((e.clientY - r.top) / r.height * 48))), e.clientX - r.left, e.clientY - r.top, r.width]; };
  strip.onpointermove = e => { if (!last) return; const [d, h, x, y, w] = at(e); const Q = LAYERS[layer]; tip.textContent = `Made-up ${dateOf(d)}, ${hourOf(h)}  ${(part(layer)[d * 48 + h] * (Q.by || 1)).toFixed(Q.digits)} ${Q.unit}`; tip.style.left = Math.max(90, Math.min(w - 90, x)) + "px"; tip.style.top = Math.max(40, y) + "px"; tip.style.opacity = 1; };
  strip.onpointerleave = () => (tip.style.opacity = 0);
  const pickDay = e => { if (!last) return; const [d, h] = at(e); goTo(d * 48 + h); };
  strip.onclick = pickDay; strip.addEventListener("pointermove", e => { if (e.buttons) pickDay(e); });
  matchMedia("(prefers-color-scheme:dark)").addEventListener("change", redraw); let w0 = innerWidth; addEventListener("resize", () => { if (innerWidth === w0) return; w0 = innerWidth; measureHead(); redraw(); if (tab === "past") past.draw(); });
  if (window.claude && window.claude.use) { downloads = await window.claude.use("downloads"); $("save").hidden = !downloads; } else $("save").hidden = false;
}
start().catch(e => { $("msg").textContent = "The page’s data could not be loaded: " + e.message + ". If you opened this file directly, run it from a web server instead."; });
}
