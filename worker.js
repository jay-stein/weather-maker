/* Runs the model off the main thread so the page stays responsive. */
importScripts("engine.js?v=12");
let shape = null, ready = null, readyFor = "";

/* Each place borrows from about 96 real months elsewhere. Fetch only those, and keep them for the next place that needs them. */
const months = new Map();
/* The place's own remembered wind days, for directions. A place without any still runs, with no direction shown. */
async function turns(key) { try { const r = await fetch("data/wind/" + key + ".bin?v=12"); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; } catch (e) { return null; } }
async function borrow(numbers, key) {
  const ids = [...new Set(numbers.near.flat().map(x => x[0]))], missing = ids.filter(id => !months.has(id)); let done = 0;
  await Promise.all(missing.map(async id => {
    for (let go = 0; ; go++) try {
      const r = await fetch("data/days/" + id + ".bin?v=6"); if (!r.ok) throw new Error(id + " could not be loaded (" + r.status + ")");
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

let baseFor = "", base = null, rankFor = "", ranked = null;
let queue = Promise.resolve();
onmessage = e => { queue = queue.then(() => answer(e.data)); };   // one job at a time
async function answer(q) {
  try {
    if (q.type === "load") { shape = await fetch("data/shape.json?v=12").then(r => r.json()); postMessage({ type: "loaded" }); return; }
    const id = JSON.stringify([q.key, q.numbers]);
    if (id !== readyFor) { const [lib, bank] = await Promise.all([borrow(q.numbers, q.key), turns(q.key)]); ready = Engine.prepare(lib, q.numbers, q.key, q.trim); ready.turns = bank; readyFor = id; }
    if (q.type === "rank") {
      const rid = id + JSON.stringify([q.change, q.year]); if (rid !== rankFor) { ranked = rank(q.change, q.year); rankFor = rid; }
      postMessage({ type: "rank", key: q.key, kind: q.kind, seed: ranked[q.kind] }); return;
    }
    if (q.type === "future") { postMessage(Object.assign({ type: "future", id: q.id, key: q.key }, future(q))); return; }
    const early = q.change.lean ? longRun(q.change) : null, run = change => Engine.simulate(ready, Object.assign({ year: q.year, years: q.years, seed: q.seed }, change));
    const year = run(q.change), now = run(q.today);
    if (early) { for (let i = 0; i < year.rain.length; i++) year.rain[i] *= early.scale; if (year.snow) year.snow = Engine.snowpack(year); }
    postMessage({ type: "year", id: q.id, key: q.key, year: q.year, years: q.years, now: now.values, nowRain: now.rain, days: year.days, values: year.values, humidity: year.humidity, rain: year.rain, wind: year.wind, solar: year.solar, cloud: year.cloud, gust: year.gust, direction: year.direction, thunder: year.thunder, snow: year.snow || new Float32Array(year.values.length) });
    const bid = id + JSON.stringify(q.today); if (bid !== baseFor) { base = longRun(q.today).stats; baseFor = bid; }
    const then = (early || longRun(q.change)).stats; then.heat = heatDays(then.daily, base.hotEdge); base.heat = heatDays(base.daily, base.hotEdge);
    postMessage({ type: "stats", id: q.id, key: q.key, then, now: base });
  } catch (err) { postMessage({ type: "error", id: q.id, message: String(err.message || err) }); }
}
