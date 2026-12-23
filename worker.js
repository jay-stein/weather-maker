/* Runs the model off the main thread so the page stays responsive. */
importScripts("engine.js?v=5");
let lib = null, ready = null, readyFor = "";

async function bytes(url, tell) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + " could not be loaded (" + r.status + ")");
  const reader = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; tell(n); }
  const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
  return out.buffer;
}

/* The day patterns are bytes stored as base64 text, because some hosts won't serve .bin files. */
function unpack(buffer) {
  const s = atob(JSON.parse(new TextDecoder().decode(buffer)).base64), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}

function yearStats(r, years) {
  const v = r.values, days = r.days, wet = r.humidity;
  let sum = 0, hot30 = 0, hot35 = 0, warmNight = 0, frost = 0, rainDays = 0, rainAll = 0, sun = 0, humid = 0, wind = 0, muggy = 0, wettest = 0; const tops = [], lows = [];
  for (let y = 0; y < years; y++) { tops.push(-Infinity); lows.push(Infinity); }
  const highs = [], nights = [], max = new Float64Array(12), min = new Float64Array(12), n = new Float64Array(12), rain = new Float64Array(12);
  for (let d = 0; d < days; d++) {
    let hi = -Infinity, lo = Infinity, mm = 0, at = 0;
    for (let h = d * 48; h < d * 48 + 48; h++) {
      const x = v[h]; sum += x; if (x > hi) { hi = x; at = h; } if (x < lo) lo = x;
      if (wet) { mm += r.rain[h]; if (r.solar[h] > 0) sun += (1 - r.cloud[h]) / 2; humid += wet[h]; wind += r.wind[h]; }
    }
    if (hi >= 30) hot30++; if (hi >= 35) hot35++; if (lo >= 20) warmNight++; if (lo <= 0) frost++; if (mm >= 1) rainDays++; rainAll += mm; wettest = Math.max(wettest, mm);
    if (wet && Engine.wetBulb(hi, wet[at]) >= 26) muggy++;
    const date = new Date(Date.UTC(2025, 0, 1) + d * 864e5), y = date.getUTCFullYear() - 2025, m = date.getUTCMonth();
    tops[y] = Math.max(tops[y], hi); lows[y] = Math.min(lows[y], lo); max[m] += hi; min[m] += lo; highs.push(hi); nights.push(lo); n[m]++; rain[m] += mm;
  }
  const edge = (a, q) => { a.sort((x, y) => x - y); return a[Math.floor(q * (a.length - 1))]; };   // the hottest 5% of days and the coldest 5% of nights in the year
  const avg = a => a.reduce((s, x) => s + x, 0) / a.length, all = days * 48;
  return { hotEdge: edge(highs, 0.95), coldEdge: edge(nights, 0.05), mean: sum / all, hot30: hot30 / years, hot35: hot35 / years, warmNight: warmNight / years, frost: frost / years, top: avg(tops), low: avg(lows), max: Array.from(max, (x, m) => x / n[m]), min: Array.from(min, (x, m) => x / n[m]),
    rain: rainAll / years, rainDays: rainDays / years, sun: sun / years, humidity: humid / all, wind: wind / all, muggy: muggy / years, wettest, rainMonth: Array.from(rain, x => x / years) };
}

const N = 20;
/* Leaning towards wet or dry days changes the rain by an amount that is only known afterwards, so measure it and scale. */
function longRun(change) {
  const r = Engine.simulate(ready, Object.assign({ year: 2025, years: N, seed: 5 }, change)), stats = yearStats(r, N);
  let scale = 1;
  if (change.lean && r.rain) {
    const want = change.rain.reduce((s, x, m) => s + x * ready.city.rain[m], 0); scale = stats.rain > 0 ? Math.max(0.2, Math.min(4, want / stats.rain)) : 1;
    for (let i = 0; i < r.rain.length; i++) r.rain[i] *= scale;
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

let baseFor = "", base = null, rankFor = "", ranked = null;
onmessage = async e => {
  const q = e.data;
  try {
    if (q.type === "load") {
      const got = {}; let last = 0;
      const tell = k => n => { got[k] = n; const sum = Object.values(got).reduce((a, b) => a + b, 0); if (sum - last > 2e5) { last = sum; postMessage({ type: "progress", bytes: sum }); } };
      const [buffer, weather, meta] = await Promise.all([bytes("data/patterns.json?v=5", tell("a")).then(unpack), bytes("data/weather.json?v=5", tell("b")).then(unpack), fetch("data/library.json?v=5").then(r => r.json())]);
      lib = Engine.openLibrary(meta, buffer, q.library, weather);
      postMessage({ type: "loaded" }); return;
    }
    const id = JSON.stringify([q.key, q.numbers]);
    if (id !== readyFor) { ready = Engine.prepare(lib, q.numbers, q.key, q.trim); readyFor = id; }
    if (q.type === "rank") {
      const rid = id + JSON.stringify([q.change, q.year]); if (rid !== rankFor) { ranked = rank(q.change, q.year); rankFor = rid; }
      postMessage({ type: "rank", key: q.key, kind: q.kind, seed: ranked[q.kind] }); return;
    }
    const early = q.change.lean ? longRun(q.change) : null, run = change => Engine.simulate(ready, Object.assign({ year: q.year, years: q.years, seed: q.seed }, change));
    const year = run(q.change), now = run(q.today);
    if (early) for (let i = 0; i < year.rain.length; i++) year.rain[i] *= early.scale;
    postMessage({ type: "year", id: q.id, key: q.key, year: q.year, years: q.years, now: now.values, nowRain: now.rain, days: year.days, values: year.values, humidity: year.humidity, rain: year.rain, wind: year.wind, solar: year.solar, cloud: year.cloud });
    const bid = id + JSON.stringify(q.today); if (bid !== baseFor) { base = longRun(q.today).stats; baseFor = bid; }
    postMessage({ type: "stats", id: q.id, key: q.key, then: (early || longRun(q.change)).stats, now: base });
  } catch (err) { postMessage({ type: "error", id: q.id, message: String(err.message || err) }); }
};
