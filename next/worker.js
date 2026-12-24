/* Runs the model off the main thread so the page stays responsive. */
importScripts("engine.js?v=37", "station.js?v=37", "life.js?v=37");
let shape = null, ready = null, readyFor = "";

/* Each place borrows from about 96 real months elsewhere. Fetch only those, and keep them for the next place that needs them. */
const months = new Map();
/* The place's own remembered wind days, for directions. A place without any still runs, with no direction shown. */
async function turns(key) { if (key.startsWith("my-")) key = key.split("-")[1];   /* an uploaded station uses the nearest place's */ try { const r = await fetch("../data/wind/" + key + ".bin?v=37"); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; } catch (e) { return null; } }
async function borrow(numbers, key) {
  const ids = [...new Set(numbers.near.flat().map(x => x[0]))], missing = ids.filter(id => !months.has(id)); let done = 0;
  await Promise.all(missing.map(async id => {
    for (let go = 0; ; go++) try {
      const r = await fetch("../data/days/" + id + ".bin?v=6"); if (!r.ok) throw new Error(id + " could not be loaded (" + r.status + ")");
      months.set(id, await r.arrayBuffer()); break;
    } catch (e) { if (go === 2) throw e; await new Promise(ok => setTimeout(ok, 400 * (go + 1))); }
    if (++done % 8 === 0) postMessage({ type: "progress", key, share: done / missing.length });
  }));
  return Engine.gather(Object.fromEntries(ids.map(id => [id, months.get(id)])), shape);
}

function yearStats(r, years) {
  const v = r.values, days = r.days, wet = r.humidity;
  let sum = 0, hot30 = 0, hot35 = 0, warmNight = 0, frost = 0, rainDays = 0, rainAll = 0, sun = 0, humid = 0, wind = 0, muggy = 0, wettest = 0, white = 0, stormy = 0; const tops = [], lows = [], soak = [], blast = [], swelter = [];
  for (let y = 0; y < years; y++) { tops.push(-Infinity); lows.push(Infinity); soak.push(0); blast.push(0); swelter.push(-Infinity); }
  const rose = r.direction ? new Float32Array(12 * 8 * 16) : null, blow = new Float32Array(12 * 8);   // share of the time from each of 16 directions, and average speed, by month and three-hour block
  const highs = [], nights = [], max = new Float64Array(12), min = new Float64Array(12), n = new Float64Array(12), rain = new Float64Array(12);
  for (let d = 0; d < days; d++) {
    let hi = -Infinity, lo = Infinity, mm = 0, at = 0, bang = 0, gust = 0, hot = -Infinity;
    for (let h = d * 48; h < d * 48 + 48; h++) {
      const x = v[h]; sum += x; if (x > hi) { hi = x; at = h; } if (x < lo) lo = x;
      if (wet) { mm += r.rain[h]; if (r.solar[h] > 0) sun += (1 - r.cloud[h]) / 2; humid += wet[h]; wind += r.wind[h]; const f = Engine.feels(x, wet[h], r.wind[h]); if (f > hot) hot = f; if (r.gust && r.gust[h] > gust) gust = r.gust[h]; if (r.thunder && r.thunder[h]) bang = 1; }
    }
    if (hi >= 30) hot30++; if (hi >= 35) hot35++; if (lo >= 20) warmNight++; if (lo <= 0) frost++; if (mm >= 1) rainDays++; rainAll += mm; wettest = Math.max(wettest, mm);
    if (r.snow && r.snow[d * 48 + 16] >= 2.5) white++;   // at 8 am, when stations look
    if (bang) stormy++;
    if (wet && Engine.wetBulb(hi, wet[at]) >= 26) muggy++;
    const date = new Date(Date.UTC(2025, 0, 1) + d * 864e5), y = date.getUTCFullYear() - 2025, m = date.getUTCMonth();
    if (rose) for (let h = 0; h < 48; h++) { const c = m * 8 + (h / 6 | 0), q = d * 48 + h; blow[c] += r.wind[q]; if (r.wind[q] > 0.5) rose[c * 16 + Math.round(r.direction[q] / 22.5) % 16]++; }
    blast[y] = Math.max(blast[y], gust); swelter[y] = Math.max(swelter[y], hot); tops[y] = Math.max(tops[y], hi); soak[y] = Math.max(soak[y], mm); lows[y] = Math.min(lows[y], lo); max[m] += hi; min[m] += lo; highs.push(hi); nights.push(lo); n[m]++; rain[m] += mm;
  }
  const daily = Float32Array.from(highs), edge = (a, q) => { a.sort((x, y) => x - y); return a[Math.floor(q * (a.length - 1))]; };   // the hottest 5% of days and the coldest 5% of nights in the year
  const avg = a => a.reduce((s, x) => s + x, 0) / a.length, all = days * 48;
  if (rose) for (let c = 0; c < 96; c++) { const k = n[c / 8 | 0] * 6; blow[c] /= k; for (let i = 0; i < 16; i++) rose[c * 16 + i] /= k; }
  return { rose, blow, gust: r.gust ? avg(blast) : 0, thunder: stormy / years, feels: avg(swelter), daily, hotEdge: edge(highs, 0.95), coldEdge: edge(nights, 0.05), mean: sum / all, hot30: hot30 / years, hot35: hot35 / years, warmNight: warmNight / years, frost: frost / years, top: avg(tops), low: avg(lows), max: Array.from(max, (x, m) => x / n[m]), min: Array.from(min, (x, m) => x / n[m]),
    rain: rainAll / years, rainDays: rainDays / years, sun: sun / years, humidity: humid / all, wind: wind / all, muggy: muggy / years, white: white / years, wettest, soak: avg(soak), rainMonth: Array.from(rain, x => x / years) };
}

const N = 20;
/* Days a year inside a heatwave: three or more days in a row above a mark. */
function heatDays(highs, mark) {
  let run = 0, all = 0; for (let d = 0; d <= highs.length; d++) if (highs[d] > mark) run++; else { if (run >= 3) all += run; run = 0; }
  return all / N;
}
/* Leaning towards wet or dry days changes the rain by an amount that is only known afterwards, so measure it and scale. */
function longRun(change) {
  const r = Engine.simulate(ready, Object.assign({ year: 2025, years: N, seed: 5 }, change)), stats = yearStats(r, N);
  let scale = 1;
  if (change.lean && r.rain) {
    const want = change.rain.reduce((s, x, m) => s + x * ready.city.rain[m], 0); scale = stats.rain > 0 ? Math.max(0.2, Math.min(4, want / stats.rain)) : 1;
    for (let i = 0; i < r.rain.length; i++) r.rain[i] *= scale; if (r.snow) r.snow = Engine.snowpack(r);
    return { stats: yearStats(r, N), scale };
  }
  return { stats, scale };
}

/* Which of 40 possible years is the hottest, coldest, wettest or driest? */
const YEARS = 40;
function rank(change, year) {
  const rows = [];
  for (let seed = 1; seed <= YEARS; seed++) {
    const r = Engine.simulate(ready, Object.assign({ year, years: 1, seed: 70000 + seed }, change)); let t = 0, mm = 0;
    for (let i = 0; i < r.values.length; i++) { t += r.values[i]; mm += r.rain[i]; }
    rows.push([70000 + seed, t / r.values.length, mm]);
  }
  const by = (k, sign) => rows.slice().sort((a, b) => sign * (a[k] - b[k]))[0][0];
  return { hot: by(1, -1), cold: by(1, 1), wet: by(2, -1), dry: by(2, 1) };
}

/* Thirty possible years in three climates (now, then, and then with strong cuts), with the same run of weather in each so days can be compared. */
function future(q) {
  const out = { years: 30, year: q.year };
  for (const k in q.changes) {
    const r = Engine.simulate(ready, Object.assign({ year: q.year, years: 30, seed: q.seed }, q.changes[k])), hi = new Float32Array(r.days), lo = new Float32Array(r.days), wet = new Float32Array(r.days), rain = new Float32Array(r.days); let white = 0;
    for (let d = 0; d < r.days; d++) {
      let a = -99, b = 99, at = 0; for (let h = d * 48; h < d * 48 + 48; h++) { const v = r.values[h]; rain[d] += r.rain[h]; if (v > a) { a = v; at = h; } if (v < b) b = v; }
      if (r.snow && r.snow[d * 48 + 16] >= 2.5) white++;
      hi[d] = a; lo[d] = b; wet[d] = Engine.wetBulb(a, r.humidity[at]);
    }
    out[k] = { hi, lo, wet, rain, white: white / 30 }; if (k !== "cuts") out[k].values = r.values;
  }
  return out;
}

/* The season-ahead report needs a lot of weather, so it is made in ten batches, shared between several workers. Each batch has its own weather numbers,
 * so the answer is the same however many workers there are. */
const SEASONS = 120, BIT = 30, KEYS = ["hi", "lo", "top", "low", "rain", "soak", "h25", "h30", "h35", "h40", "frost", "warm"];

/* The months of one season in several climates, 30 times over. The same run of weather is used in each climate, so they can be compared. */
function seasonDays(ready, q, b) {
  const out = q.changes.map(() => Object.fromEntries(KEYS.map(k => [k, new Array(BIT).fill(k === "top" ? -99 : k === "low" ? 99 : 0)]))), LEN = seasonLength(q), daily = [1, 2].map(() => ({ hi: new Float32Array(BIT * LEN), lo: new Float32Array(BIT * LEN), rain: new Float32Array(BIT * LEN) }));   // the last two climates are also kept day by day
  const r = Engine.simulate(ready, { year: q.year, years: BIT, seed: 4100 + b, climates: q.changes });
  r.climates.forEach((c, i) => { const o = out[i], n = new Array(BIT).fill(0), D = daily[i - 1];
    for (let d = 0; d < r.days; d++) { if (!q.months.includes(r.month[d])) continue; const y = r.year[d], a = c.hi[d], l = c.lo[d], w = c.rain[d]; if (D && n[y] < LEN) { const j = y * LEN + n[y]; D.hi[j] = a; D.lo[j] = l; D.rain[j] = w; } n[y]++; o.hi[y] += a; o.lo[y] += l; o.rain[y] += w; if (a > o.top[y]) o.top[y] = a; if (l < o.low[y]) o.low[y] = l; if (w > o.soak[y]) o.soak[y] = w; for (const t of [25, 30, 35, 40]) if (a >= t) o["h" + t][y]++; if (l <= 0) o.frost[y]++; if (l > 20) o.warm[y]++; }
    n.forEach((v, y) => { o.hi[y] /= v; o.lo[y] /= v; }); });
  return { climates: out, daily };
}
const seasonLength = q => q.months.reduce((t, m) => t + new Date(Date.UTC(q.year, m + 1, 0)).getUTCDate(), 0);
/* What it means for people: 20 seasons of one climate, with humidity, wind and sun for every half hour. */
function seasonLife(ready, q, c, b) {
  const r = Engine.simulate(ready, Object.assign({ year: q.year, years: 20, seed: 6100 + b }, q.changes[c])); if (!r.humidity) return null;
  r.years = 20; return Life.measure(r, { lat: q.lat, year: q.year, months: q.months, mild: [12, 28] });
}
const seasonPart = (ready, q, [kind, b, c]) => (kind === "days" ? seasonDays(ready, q, b) : seasonLife(ready, q, c, b));

/* Extra workers, started with the page (they cannot start while this one is busy) and kept. A worker that fails is dropped, and its batches are made here instead. */
let crew = null, share = 0;
function hire() {
  if (crew) return crew; crew = [];
  try { for (let i = 1; i < Math.min(6, navigator.hardwareConcurrency || 2); i++) crew.push(new Worker("worker.js?v=37")); } catch (e) { /* no workers inside workers here: this one does it all */ }
  return crew;
}
function handOut(w, ready, q, jobs) {
  const id = ++share;
  return new Promise(ok => {
    const end = parts => { w.onmessage = w.onerror = w.onmessageerror = null; if (!parts) { w.terminate(); crew = crew.filter(o => o !== w); } ok(parts || jobs.map(() => undefined)); };
    w.onmessage = e => { if (e.data.id === id) end(e.data.type === "parts" ? e.data.parts : null); }; w.onerror = e => { if (e.preventDefault) e.preventDefault(); end(null); }; w.onmessageerror = () => end(null);
    try { w.postMessage({ type: "parts", id, ready, q, jobs }); } catch (e) { end(null); }
  });
}
async function season(q) {
  const jobs = [0, 1, 2, 3].map(b => ["days", b]).concat([1, 2].flatMap(c => [0, 1, 2].map(b => ["life", b, c]))), team = hire(), piles = Array.from({ length: team.length + 1 }, () => []);
  jobs.forEach((_, i) => piles[i % piles.length].push(i));
  const parts = [], others = team.map((w, k) => handOut(w, ready, q, piles[k].map(i => jobs[i])).then(got => got.forEach((p, j) => (parts[piles[k][j]] = p))));
  for (const i of piles[team.length]) { parts[i] = seasonPart(ready, q, jobs[i]); await new Promise(ok => setTimeout(ok, 0)); }
  await Promise.all(others);
  for (let i = 0; i < jobs.length; i++) if (parts[i] === undefined) { parts[i] = seasonPart(ready, q, jobs[i]); await new Promise(ok => setTimeout(ok, 0)); }
  // put the batches back together, in order
  const days = parts.slice(0, 4), LEN = seasonLength(q), climates = q.changes.map((_, i) => Object.fromEntries(KEYS.map(k => [k, days.flatMap(p => p.climates[i][k])])));
  const sets = [0, 1].map(i => Object.fromEntries(["hi", "lo", "rain"].map(k => { const v = new Float32Array(SEASONS * LEN); days.forEach((p, b) => v.set(p.daily[i][k], b * BIT * LEN)); return [k, v]; })));
  const life = [parts.slice(4, 7), parts.slice(7, 10)]; return { climates, daily: { len: LEN, sets }, life: life.flat().every(Boolean) ? life.map(L => Life.join(L)) : null };
}

/* Each day's high, low and rain over some years, for "Real or made up?" */
function game(q) {
  const r = Engine.simulate(ready, Object.assign({ year: q.year, years: q.years, seed: 1 + Math.floor(Math.random() * 1e6) }, q.change)), hi = new Float32Array(r.days).fill(-99), lo = new Float32Array(r.days).fill(99), rain = new Float32Array(r.days);
  for (let i = 0; i < r.values.length; i++) { const d = i / 48 | 0, v = r.values[i]; if (v > hi[d]) hi[d] = v; if (v < lo[d]) lo[d] = v; rain[d] += r.rain[i]; }
  return { hi, lo, rain };
}

/* Turn an uploaded file into a place. Nothing is sent anywhere: only the lenders' days are fetched. */
let lenders = null;
async function station(q) {
  const say = (text, share) => postMessage({ type: "making", text, share }); say("Reading the file…", 0.02);
  const F = Station.read(Station.join(q.texts), { unit: q.unit, windUnit: q.windUnit }), due = q.base.numbers.peak + q.noon - 12, C = Station.clock(F, q.zone, due, q.clock), hm = h => { const m = Math.round(h * 2) * 30 % 1440; return `${(m / 60 | 0) % 12 || 12}${m % 60 ? ":30" : ""} ${m < 720 ? "am" : "pm"}`; };
  if (C.odd) throw new Error(`Something is off with the times. The warmest part of the day comes out at about ${hm(C.at)}, but it should be near ${hm(due)}. Check the longitude, or choose whether the times are local or UTC.`);
  say("Filling small gaps…", 0.05); const G = Station.grid(F, C.offset); say("Measuring the climate…", 0.08); const M = Station.measure(G, q.lat, q.noon, shape); if (M.years < 0.9) throw new Error(`The file has only ${M.full} complete days. At least 330 are needed, spread over the whole year.`);
  lenders ||= await fetch("../data/lenders.json?v=37").then(r => r.json()); const B = await Station.build(M, q.base, lenders, n => borrow(n, q.key), s => say(s < 0.3 ? "Finding places that lend it days…" : s < 0.85 ? "Learning how suddenly its weather changes…" : "Doing a practice run…", s));
  let bars = q.base.wind.real; if (B.got.includes("windk")) { bars = bars.map(() => 0); for (const v of M.wind) { const k = v / 0.5144, i = k < 1.5 ? 0 : Math.floor((k - 1.5) / 2) + 1; if (i < bars.length) bars[i]++; } bars = bars.map(v => +(v / M.wind.length).toFixed(4)); }
  const made = Engine.simulate(Engine.prepare(await borrow(B.numbers, q.key), B.numbers, null, B.trim), { year: 2001, years: 5, seed: 3 }).wind, bins = bars.map(() => 0); for (const v of made) { const k = v / 0.5144, i = k < 1.5 ? 0 : Math.floor((k - 1.5) / 2) + 1; if (i < bins.length) bins[i]++; }
  // the Weibull curve closest to those bars
  const edge = i => (i ? (2 * i - 0.5) * 0.5144 : 0), fit = { k: q.base.wind.k, a: q.base.wind.a }; if (B.got.includes("windk")) { let least = Infinity; for (let k = 0.8; k < 5; k += 0.05) for (let a = 0.5; a < 16; a += 0.1) { const F = v => 1 - Math.exp(-((v / a) ** k)), miss = bars.reduce((t, v, i) => t + (v - F(edge(i + 1)) + F(edge(i))) ** 2, 0); if (miss < least) { least = miss; fit.k = +k.toFixed(2); fit.a = +a.toFixed(2); } } }
  postMessage({ type: "made", key: q.key, file: Object.assign({}, q.base, { key: q.key, lat: q.lat, lon: q.lon, period: M.period, cover: +M.share.toFixed(2), top: M.top, wind: { real: bars, made: bins.map(v => +(v / made.length).toFixed(4)), k: fit.k, a: fit.a }, numbers: B.numbers, trim: B.trim }),
    report: { found: F.found, notes: F.notes.concat(B.notes), full: M.full, share: M.share, years: M.years, period: M.period, every: G.every, wild: G.wild, use: C.use, at: hm(C.at), unit: F.unit, running: G.running, got: B.got } });
}

/* Makes a place from typed monthly temperatures. The rest is borrowed from the four places that suit it best. */
async function describe(q) {
  const say = (text, share) => postMessage({ type: "making", text, share }), want = q.want, get = async f => { const r = await fetch(f + "?v=37"); if (!r.ok) throw new Error("The page could not load what it needs. Check the connection and try again."); return r.json(); };
  say("Looking for places like it…", 0.05); const places = (await get("../data/borrow.json")).map(([key, lat, lon, cover, clue, ...t]) => ({ key, lat, lon, cover, clue: { wind: +clue[0], breeze: +clue[1], sudden: +clue[2] }, max: t.slice(0, 12).map(v => v / 10), min: t.slice(12).map(v => v / 10) }));
  const list = want.mean ? Station.fromMeans(want, places) : Station.helpers(want, places), files = await Promise.all(list.map(h => get(`../data/${q.cities.includes(h.key) ? "city" : "air"}/${h.key}.json`)));
  if (want.yearly) { const r = Array.from({ length: 12 }, (_, m) => files.reduce((t, f, i) => t + f.numbers.rain[m] * list[i].share, 0)), all = r.reduce((a, b) => a + b, 0); want.rain = r.map(v => (all > 1 ? v * want.yearly / all : want.yearly / 12)); }
  lenders ||= await get("../data/lenders.json"); const B = await Station.fromMonths(want, list, files, lenders, n => borrow(n, q.key), s => say(s < 0.4 ? "Borrowing days…" : "Doing a practice run…", 0.1 + 0.8 * s));
  // the practice run gives the highest and lowest of each month, and the spread of wind speeds
  const run = Engine.simulate(Engine.prepare(await borrow(B.numbers, q.key), B.numbers, null, B.trim), { year: 2001, years: 15, seed: 3 }), hi = Array(12).fill(-99), lo = Array(12).fill(99), bins = q.base.wind.real.map(() => 0);
  for (let d = 0; d < run.days; d++) { const m = new Date(Date.UTC(2001, 0, 1) + d * 864e5).getUTCMonth(); for (let h = d * 48; h < d * 48 + 48; h++) { const v = run.values[h], k = run.wind[h] / 0.5144, i = k < 1.5 ? 0 : Math.floor((k - 1.5) / 2) + 1; if (v > hi[m]) hi[m] = v; if (v < lo[m]) lo[m] = v; if (i < bins.length) bins[i]++; } }
  const made = bins.map(v => +(v / run.wind.length).toFixed(4)), edge = i => (i ? (2 * i - 0.5) * 0.5144 : 0), fit = {}; let least = Infinity; for (let k = 0.8; k < 5; k += 0.05) for (let a = 0.5; a < 16; a += 0.1) { const F = v => 1 - Math.exp(-((v / a) ** k)), miss = made.reduce((t, v, i) => t + (v - F(edge(i + 1)) + F(edge(i))) ** 2, 0); if (miss < least) { least = miss; fit.k = +k.toFixed(2); fit.a = +a.toFixed(2); } }
  const ten = v => v.map(x => +x.toFixed(1)); postMessage({ type: "made", described: true, key: q.key, helpers: list, file: Object.assign({}, q.base, { key: q.key, lat: want.lat, lon: want.lon, period: q.period, cover: 1, top: [ten(hi), ten(lo)], wind: { real: made, made, k: fit.k, a: fit.a }, numbers: B.numbers, trim: B.trim }) });
}

/* ---- expert mode: many possible years at once ----
 * Made in blocks of ten with one weather number each, so any one year can be made again without the rest.
 * Years can start in any month. 29 February is left out, so every year has 365 days. */
const BLOCK = 10, DAYS = 365, DAILY = ["hi", "lo", "three", "mean", "rain", "sun", "wind", "dew"];
const rest = () => new Promise(ok => setTimeout(ok, 0));
let newest = 0, scaleFor = "", scaled = 1;
const blockSeed = (seed, b) => (seed * 7919 + b * 104651) % 2147483647;
function block(q, b) {
  const r = Engine.simulate(ready, Object.assign({ year: 2025, years: BLOCK + (q.from ? 1 : 0), seed: blockSeed(q.seed, b) }, q.change));
  if (q.change.lean) { const id = readyFor + JSON.stringify(q.change); if (id !== scaleFor) { scaled = longRun(q.change).scale; scaleFor = id; } for (let i = 0; i < r.rain.length; i++) r.rain[i] *= scaled; if (r.snow) r.snow = Engine.snowpack(r); }
  return r;
}
/* Which days of a block make up its yth year, starting on the first of the chosen month. */
function daysOf(y, from) {
  const out = [], zero = Date.UTC(2025, 0, 1); let d = (Date.UTC(2025 + y, from, 1) - zero) / 864e5;
  while (out.length < DAYS) { const t = new Date(zero + d * 864e5); if (t.getUTCMonth() !== 1 || t.getUTCDate() !== 29) out.push(d); d++; }
  return out;
}
const dewOf = (t, rh) => { const g = Math.log(Math.max(1, rh) / 100) + 17.625 * t / (243.04 + t); return 243.04 * g / (17.625 - g); };
async function many(q) {
  const out = Object.fromEntries(DAILY.map(k => [k, new Float32Array(q.count * DAYS)]));
  for (let b = 0; b * BLOCK < q.count; b++) {
    if (q.id !== newest) return null; const r = block(q, b);
    for (let y = 0; y < BLOCK && b * BLOCK + y < q.count; y++) daysOf(y, q.from).forEach((d, i) => {
      const at = (b * BLOCK + y) * DAYS + i, s = d * 48, last = r.values.length - 1; let hi = -999, lo = 999, sum = 0, three = 0, rain = 0, sun = 0, wind = 0, dew = 0;
      for (let h = s; h < s + 48; h++) { const v = r.values[h]; if (v > hi) hi = v; if (v < lo) lo = v; sum += v; rain += r.rain[h]; sun += r.solar[h]; wind += r.wind[h]; dew += dewOf(v, r.humidity[h]); }
      for (let h = 6; h <= 48; h += 6) three += r.values[Math.min(last, s + h)];   // 3 am, 6 am ... midnight
      out.hi[at] = hi; out.lo[at] = lo; out.three[at] = three / 8; out.mean[at] = sum / 48; out.rain[at] = rain; out.sun[at] = sun / 2000; out.wind[at] = wind / 48; out.dew[at] = dew / 48;
    });
    postMessage({ type: "manyshare", id: q.id, share: Math.min(1, (b + 1) * BLOCK / q.count) }); await rest();
  }
  return out;
}
/* One year in full, half hour by half hour. months says which simulated year each month comes from, counted from the first month of the year. */
const FULL = ["values", "humidity", "rain", "wind", "solar", "cloud", "gust", "direction", "snow"];
const LENGTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function whole(q) {
  const out = {}, made = {}; let at = 0;
  for (let m = 0; m < 12; m++) {
    const n = q.months[m], b = Math.floor(n / BLOCK), r = (made[b] ||= block(q, b)), days = daysOf(n % BLOCK, q.from).slice(at, at + LENGTH[(q.from + m) % 12]);
    for (const k of FULL) if (r[k]) { out[k] ||= new Float32Array(DAYS * 48); days.forEach((d, i) => out[k].set(r[k].subarray(d * 48, d * 48 + 48), (at + i) * 48)); }
    at += days.length;
  }
  // where two years meet, ease from one to the other over six hours so there is no sudden step
  let day = 0; for (let m = 0; m < 11; m++) { day += LENGTH[(q.from + m) % 12]; if (q.months[m] === q.months[m + 1]) continue; const e = day * 48; for (const k of ["values", "humidity", "wind"]) { const v = out[k], gap = v[e] - v[e - 1]; for (let i = 0; i < 6; i++) { const w = 0.5 - (i + 0.5) / 12; v[e - 1 - i] += gap * w; v[e + i] -= gap * w; } } for (let i = e - 6; i < e + 6; i++) { out.humidity[i] = Math.max(1, Math.min(100, out.humidity[i])); out.wind[i] = Math.max(0, out.wind[i]); } }
  return out;
}

let baseFor = "", base = null, rankFor = "", ranked = null;
let queue = Promise.resolve();
onmessage = e => { if (e.data.type === "many") newest = e.data.id; queue = queue.then(() => answer(e.data)); };   // one job at a time
async function answer(q) {
  try {
    if (q.type === "load") { hire(); shape = await fetch("../data/shape.json?v=37").then(r => r.json()); postMessage({ type: "loaded" }); return; }
    if (q.type === "parts") { postMessage({ type: "parts", id: q.id, parts: q.jobs.map(j => seasonPart(q.ready, q.q, j)) }); return; }
    if (q.type === "describe") { try { await describe(q); } catch (e) { postMessage({ type: "unmade", message: String(e.message || e) }); } return; }
    if (q.type === "station") { try { await station(q); } catch (e) { postMessage({ type: "unmade", message: String(e.message || e) }); } return; }
    const id = JSON.stringify([q.key, q.numbers]);
    if (id !== readyFor) { const [lib, bank] = await Promise.all([borrow(q.numbers, q.key), turns(q.key)]); ready = Engine.prepare(lib, q.numbers, q.key, q.trim); ready.turns = bank; readyFor = id; }
    if (q.type === "rank") {
      const rid = id + JSON.stringify([q.change, q.year]); if (rid !== rankFor) { ranked = rank(q.change, q.year); rankFor = rid; }
      postMessage({ type: "rank", key: q.key, kind: q.kind, seed: ranked[q.kind] }); return;
    }
    if (q.type === "many") { const days = await many(q); if (days) postMessage({ type: "many", id: q.id, key: q.key, days }, Object.values(days).map(v => v.buffer)); return; }
    if (q.type === "whole") { postMessage({ type: "whole", id: q.id, key: q.key, year: whole(q) }); return; }
    if (q.type === "season") { postMessage({ type: "season", id: q.id, key: q.key, ...(await season(q)) }); return; }
    if (q.type === "game") { postMessage({ type: "game", key: q.key, year: q.year, ...game(q) }); return; }
    if (q.type === "future") { postMessage(Object.assign({ type: "future", id: q.id, key: q.key }, future(q))); return; }
    const early = q.change.lean ? longRun(q.change) : null, run = change => Engine.simulate(ready, Object.assign({ year: q.year, years: q.years, seed: q.seed }, change));
    const year = run(q.change), now = run(q.today);
    if (early) { for (let i = 0; i < year.rain.length; i++) year.rain[i] *= early.scale; if (year.snow) year.snow = Engine.snowpack(year); }
    postMessage({ type: "year", id: q.id, key: q.key, year: q.year, years: q.years, now: now.values, nowRain: now.rain, days: year.days, values: year.values, humidity: year.humidity, rain: year.rain, wind: year.wind, solar: year.solar, cloud: year.cloud, gust: year.gust, direction: year.direction, thunder: year.thunder, snow: year.snow || new Float32Array(year.values.length) });
    const bid = id + JSON.stringify(q.today); if (bid !== baseFor) { base = longRun(q.today).stats; baseFor = bid; }
    const then = (early || longRun(q.change)).stats; then.heat = heatDays(then.daily, base.hotEdge); base.heat = heatDays(base.daily, base.hotEdge);
    postMessage({ type: "stats", id: q.id, key: q.key, then, now: base });
  } catch (err) { postMessage({ type: q.type === "many" || q.type === "whole" ? "manyerror" : "error", id: q.id, message: String(err.message || err) }); }
}
