/* Runs the model off the main thread so the page stays responsive. */
importScripts("engine.js");
let lib = null, cities = null, ready = null, readyFor = "";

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

function yearStats(v, days, years) {
  let sum = 0, hot30 = 0, hot35 = 0, warmNight = 0, frost = 0; const tops = [], lows = [];
  for (let y = 0; y < years; y++) { tops.push(-Infinity); lows.push(Infinity); }
  const max = new Float64Array(12), min = new Float64Array(12), n = new Float64Array(12);
  for (let d = 0; d < days; d++) {
    let hi = -Infinity, lo = Infinity;
    for (let h = d * 48; h < d * 48 + 48; h++) { const x = v[h]; sum += x; if (x > hi) hi = x; if (x < lo) lo = x; }
    if (hi >= 30) hot30++; if (hi >= 35) hot35++; if (lo >= 20) warmNight++; if (lo <= 0) frost++;
    const date = new Date(Date.UTC(2025, 0, 1) + d * 864e5), y = date.getUTCFullYear() - 2025, m = date.getUTCMonth();
    tops[y] = Math.max(tops[y], hi); lows[y] = Math.min(lows[y], lo); max[m] += hi; min[m] += lo; n[m]++;
  }
  const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
  return { mean: sum / (days * 48), hot30: hot30 / years, hot35: hot35 / years, warmNight: warmNight / years, frost: frost / years, top: avg(tops), low: avg(lows), max: Array.from(max, (x, m) => x / n[m]), min: Array.from(min, (x, m) => x / n[m]) };
}

let baseFor = "", base = null;
onmessage = async e => {
  const q = e.data;
  try {
    if (q.type === "load") {
      const tell = (() => { let last = 0; return n => { if (n - last > 2e5) { last = n; postMessage({ type: "progress", bytes: n }); } }; })();
      const [buffer, meta] = await Promise.all([bytes("data/patterns.json", tell).then(unpack), fetch("data/library.json").then(r => r.json())]);
      cities = q.library; lib = Engine.openLibrary(meta, buffer, cities);
      postMessage({ type: "loaded" }); return;
    }
    const id = JSON.stringify([q.key, q.numbers]);
    if (id !== readyFor) { ready = Engine.prepare(lib, q.numbers, q.key, q.trim); readyFor = id; }
    const year = Engine.simulate(ready, { year: q.year, seed: q.seed, warmMax: q.warmMax, warmMin: q.warmMin });
    const now = Engine.simulate(ready, { year: q.year, seed: q.seed, warmMax: q.nowMax, warmMin: q.nowMin });
    postMessage({ type: "year", id: q.id, values: year.values, now: now.values, days: year.days });
    const N = 20, run = (a, b) => { const r = Engine.simulate(ready, { year: 2025, years: N, seed: 5, warmMax: a, warmMin: b }); return yearStats(r.values, r.days, N); };
    const bid = id + q.nowMax; if (bid !== baseFor) { base = run(q.nowMax, q.nowMin); baseFor = bid; }
    postMessage({ type: "stats", id: q.id, then: run(q.warmMax, q.warmMin), now: base });
  } catch (err) { postMessage({ type: "error", id: q.id, message: String(err.message || err) }); }
};
