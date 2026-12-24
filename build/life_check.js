/* Checks life.js: the same counts from real airport reports (NOAA ISD, 2010 to 2024) and from made-up seasons of the same climate, January to March.
 * usage: node life_check.js SITE ISD_DIR ISDPARSE isd-history.csv part parts > part.json   then: node life_check.js score part*.json
 * Real reports carry no usable rain amounts for most places, so rain is left out of both sides here. The daily record in the report shows rain days. */
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process"), A = process.argv.slice(2);
if (A[0] === "score") {
  const all = A.slice(1).flatMap(f => JSON.parse(fs.readFileSync(f))), mean = v => v.reduce((a, b) => a + b, 0) / v.length, out = [];
  for (const k of Object.keys(all[0].real)) {
    const L = all.map(p => { const r = p.real[k], m = p.made[k]; return { key: p.key, r: mean(r), m: mean(m), odd: mean(r.filter((_, i) => i % 2)), even: mean(r.filter((_, i) => !(i % 2))), inside: r.filter(v => { const s = m.slice().sort((a, b) => a - b); return v >= s[Math.round(0.1 * (s.length - 1))] && v <= s[Math.round(0.9 * (s.length - 1))]; }).length / r.length }; }).filter(o => o.r >= (["hotwork", "spray", "snow0", "snow500", "snow1000", "chill"].includes(k) ? 20 : 3));
    if (L.length < 5) continue; const miss = L.map(o => Math.abs(o.m - o.r)).sort((a, b) => a - b), luck = L.map(o => Math.abs(o.odd - o.even)).sort((a, b) => a - b);
    out.push([k, L.length, mean(L.map(o => o.r)).toFixed(1), mean(L.map(o => o.m)).toFixed(1), miss[miss.length >> 1].toFixed(1), luck[luck.length >> 1].toFixed(1), (100 * mean(L.map(o => o.inside))).toFixed(0) + "%", L.sort((a, b) => Math.abs(b.m - b.r) - Math.abs(a.m - a.r)).slice(0, 3).map(o => `${o.key} ${o.r.toFixed(0)}/${o.m.toFixed(0)}`).join(", ")].join("\t"));
  }
  console.log("count\tplaces\treal\tmade\ttypical miss\todd-even years apart\treal seasons inside 8 in 10\tworst (real/made)\n" + out.join("\n")); process.exit();
}
const [SITE, DIR, PARSE, HIST, I, P] = A, S = path.resolve(SITE) + "/", E = require(S + "engine.js"), Life = require(S + "life.js"), J = f => JSON.parse(fs.readFileSync(S + "data/" + f)), shape = J("shape.json"), C = J("cities.json"), cities = Array.isArray(C) ? C : C.cities;
const have = new Set(fs.readdirSync(DIR).map(f => f.slice(0, 12))), stations = fs.readFileSync(HIST, "utf8").split("\n").slice(1).map(l => l.replace(/"/g, "").split(",")).filter(r => have.has(`${r[0]}-${r[1]}`) && +r[6]).map(r => ({ id: `${r[0]}-${r[1]}`, lat: +r[6], lon: +r[7] })), out = [];
const pairs = cities.map(c => ({ c, s: stations.filter(s => Math.abs(s.lat - c.lat) < 0.06 && Math.abs(s.lon - c.lon) < 0.06)[0] })).filter(o => o.s).filter((_, i) => i % P === +I);
for (const { c, s } of pairs) {
  const place = J(`city/${c.key}.json`), ids = [...new Set(place.numbers.near.flat().map(x => x[0]))], lib = E.gather(Object.fromEntries(ids.map(i => { const q = fs.readFileSync(S + `data/days/${i}.bin`); return [i, q.buffer.slice(q.byteOffset, q.byteOffset + q.length)]; })), shape);
  const made = E.simulate(E.prepare(lib, place.numbers, null, place.trim), { year: 2011, years: 30, seed: 77 }), q = { lat: c.lat, months: [0, 1, 2], mild: [12, 28] }; made.rain.fill(0); made.years = 30; const M = Life.measure(made, { ...q, year: 2011 }).seasons, real = {};
  const files = Array.from({ length: 15 }, (_, i) => `${DIR}/${s.id}-${2010 + i}.gz`).filter(f => fs.existsSync(f)), raw = execFileSync(PARSE, files, { maxBuffer: 1 << 30 }), n = raw.length / 32, V = new DataView(raw.buffer, raw.byteOffset, raw.length), years = {}, zone = Math.round(c.lon / 7.5) / 2;
  for (let i = 0; i < n; i++) { const t = V.getFloat64(i * 32, true) + zone * 60, y = new Date(t * 60000).getUTCFullYear(), from = Date.UTC(y, 0, 1) / 60000, at = (t - from) / 30; if (at > 91 * 48) continue; (years[y] ||= []).push([at, V.getFloat32(i * 32 + 8, true), V.getFloat32(i * 32 + 16, true), V.getFloat32(i * 32 + 20, true)]); }
  for (const y in years) {
    const L = years[y].sort((a, b) => a[0] - b[0]), len = 91 * 48, fill = k => { const v = new Float32Array(len).fill(-999), p = L.filter(o => !isNaN(o[k])); for (let i = 0; i + 1 < p.length; i++) { const [a, b] = [p[i], p[i + 1]]; if (b[0] - a[0] > 6.5) continue; for (let h = Math.max(0, Math.ceil(a[0])); h <= b[0] && h < len; h++) v[h] = b[0] === a[0] ? a[k] : a[k] + (b[k] - a[k]) * (h - a[0]) / (b[0] - a[0]); } return v; };
    const values = fill(1), dew = fill(2), wind = fill(3), humidity = values.map((t, i) => (t < -90 || dew[i] < -90 ? NaN : Math.min(100, 100 * Math.exp(17.625 * dew[i] / (243.04 + dew[i]) - 17.625 * t / (243.04 + t))))), solar = values.map((_, i) => made.solar[i]);
    const r = Life.measure({ values, humidity, wind, solar, rain: new Float32Array(len), days: 90, years: 1 }, { ...q, year: +y }); if (r.seen < 84) continue; for (const k in r.seasons) (real[k] ||= []).push(r.seasons[k][0] * 90 / r.seen);
  }
  if (real.heat && real.heat.length >= 8) out.push({ key: c.key, real, made: M });
}
console.log(JSON.stringify(out));
