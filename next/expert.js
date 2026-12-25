/* Expert mode: typed-in settings, many simulated years at once, degree days, reference years and files.
 * app.js calls makeExpert() with the few things of its own that this needs. The simulating happens in worker.js. */
function makeExpert(app) {
"use strict";
const { $, esc, frame, line, hand, MON } = app, DAYS = 365, LENGTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const LONG = "January February March April May June July August September October November December".split(" ");
const START = { 6: ["July to June"], 0: ["January to December"], 9: ["October to September"], 8: ["September to August"] };
const AVERAGE = { three: "Eight readings, 3 am to midnight", ends: "Halfway between high and low (Bureau)", mean: "All 48 half-hours" };
const POINTS = { bom18: ["Bureau 18 / 24", 18, 24, "ends"], bom12: ["Bureau 12 / 24", 12, 24, "ends"], us: ["US 65 °F", 18.3, 18.3, "ends"] };
let set = { from: 6, count: 100, world: "best", heat: 18, cool: 24, avg: "three", hot: 35, cold: 0, warm: new Array(12).fill(0), rain: new Array(12).fill(0) };
try { const k = JSON.parse(localStorage.getItem("expert") || "{}"); for (const q of ["from", "count", "heat", "cool", "avg", "hot", "cold"]) if (q in k && typeof k[q] === typeof set[q]) set[q] = k[q]; if (!START[set.from]) set.from = 6; if (!AVERAGE[set.avg]) set.avg = "three"; if (!(set.count >= 10 && set.count <= 500)) set.count = 100; } catch (e) {}
const keep = () => { try { localStorage.setItem("expert", JSON.stringify(set)); } catch (e) {} };

// ---- what each year is judged by ----
const MEASURES = {
  cdd: ["Cooling degree days", "", 0], hdd: ["Heating degree days", "", 0], hot: ["Hottest day", " °C", 1], hot3: ["Hottest 3 days, average", " °C", 1], cold: ["Coldest night", " °C", 1], cold3: ["Coldest 3 days, average", " °C", 1],
  mean: ["Average temperature", " °C", 1], over: ["Hot days", "", 0], under: ["Cold nights", "", 0], rain: ["Rain", " mm", 0], sun: ["Sunlight a day, kWh/m²", "", 2], wind: ["Average wind", " m/s", 2]
};
const nameOf = k => (k === "over" ? `Days above ${String(set.hot).replace("-", "−")} °C` : k === "under" ? `Nights below ${String(set.cold).replace("-", "−")} °C` : MEASURES[k][0]);
const show = (v, d = 0) => (v == null || !isFinite(v) ? "–" : (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toLocaleString("en-AU", { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−"));
const val = (k, v) => (v == null || !isFinite(v) ? "–" : show(v, MEASURES[k][2]) + MEASURES[k][1]);
const average = (R, i) => (set.avg === "ends" ? (R.hi[i] + R.lo[i]) / 2 : R[set.avg][i]);

/* Every measure for every year of a run, and each month's share of the ones that add up. */
function measure(R, count, from) {
  const out = Object.fromEntries(Object.keys(MEASURES).map(k => [k, new Float64Array(count)])), month = Object.fromEntries(["cdd", "hdd", "hi", "lo", "rain"].map(k => [k, Array.from({ length: 12 }, () => new Float64Array(count))]));
  for (let y = 0; y < count; y++) {
    let hot = -99, hot3 = -99, cold = 99, cold3 = 99, a1 = NaN, a2 = NaN, d = y * DAYS;
    for (let q = 0; q < 12; q++) {
      const m = (from + q) % 12, n = LENGTH[m];
      for (let i = 0; i < n; i++, d++) {
        const t = average(R, d), hi = R.hi[d], lo = R.lo[d], c = Math.max(0, t - set.cool), h = Math.max(0, set.heat - t), three = (R.mean[d] + a1 + a2) / 3; a2 = a1; a1 = R.mean[d];
        out.cdd[y] += c; out.hdd[y] += h; month.cdd[m][y] += c; month.hdd[m][y] += h; month.hi[m][y] += hi / n; month.lo[m][y] += lo / n; month.rain[m][y] += R.rain[d];
        if (hi > hot) hot = hi; if (lo < cold) cold = lo; if (three > hot3) hot3 = three; if (three < cold3) cold3 = three; if (hi > set.hot) out.over[y]++; if (lo < set.cold) out.under[y]++;
        out.mean[y] += R.mean[d] / DAYS; out.rain[y] += R.rain[d]; out.sun[y] += R.sun[d] / DAYS; out.wind[y] += R.wind[d] / DAYS;
      }
    }
    out.hot[y] = hot; out.hot3[y] = hot3; out.cold[y] = cold; out.cold3[y] = cold3;
  }
  return { out, month };
}
/* The value beaten by p% of years, which is a probability of exceedance (POE). */
function poe(v, p) { const s = Float64Array.from(v).sort(), x = (1 - p / 100) * (s.length - 1), i = Math.floor(x); return s[i] + (s[Math.min(s.length - 1, i + 1)] - s[i]) * (x - i); }

// ---- asking for the years ----
let run = null, base = null, M = null, B = null, ask = 0, working = null, look = "cdd", real = null, realKeys = null, pick = "p10", full = null, picks = null;
const spec = () => { const c = app.change(set.world), off = set.warm, wet = set.rain; if (off.some(v => v)) { c.warmMax = c.warmMax.map((v, m) => v + off[m]); c.warmMin = c.warmMin.map((v, m) => v + off[m]); } if (wet.some(v => v)) c.rain = c.rain.map((v, m) => v * (1 + wet[m] / 100)); return { ...app.place(), change: c, count: set.count, from: set.from, seed: app.seed(), year: app.year() }; };
const same = (a, b) => a && b && JSON.stringify([a.key, a.numbers, a.change, a.count, a.from, a.seed]) === JSON.stringify([b.key, b.numbers, b.change, b.count, b.from, b.seed]);
function send(q, what) { working = { q, what, id: ++ask }; app.worker.postMessage(Object.assign({ type: "many", id: ask }, q)); }
function start() {
  if (!app.ready()) return; const q = spec(); if (working && same(working.q, q)) return; if (!working && run && same(run.q, q)) return; say(0); send(q, "run");
}
function say(share) { $("xbar").hidden = false; $("xbar").value = share; $("xgo").disabled = true; $("xnote").textContent = working && working.what === "base" ? "Making the same years in today’s climate, to compare…" : `Making ${set.count} possible years…`; }
/* Messages from the worker. Returns true when the message was for expert mode. */
function hear(m) {
  if (m.type === "manyshare") { if (working && m.id === working.id) say(m.share); return true; }
  if (m.type === "manyerror") { working = null; $("xbar").hidden = true; $("xgo").disabled = false; $("xnote").textContent = "Something went wrong: " + m.message; return true; }
  if (m.type === "whole") { if (full && m.id === full.id) { full.year = m.year; drawYear(); } return true; }
  if (m.type !== "many") return false;
  if (!working || m.id !== working.id) return true; const { q, what } = working; working = null;
  if (what === "run") {
    run = { q, days: m.days, text: settings() }; full = null; const plain = { ...q, ...app.plain(), change: app.today() };
    if (same(plain, q)) base = null; else if (!base || !same(base.q, plain)) { base = null; send(plain, "base"); say(0); }
  } else base = { q, days: m.days };
  if (!working) { $("xbar").hidden = true; $("xgo").disabled = false; $("xnote").textContent = ""; }
  count(); draw(); return true;
}
function count() { M = run && measure(run.days, run.q.count, run.q.from); B = run && base ? measure(base.days, base.q.count, base.q.from) : null; picks = null; realRows = null; }
const stale = () => run && !same(run.q, spec());

// ---- the settings page ----
const box = (id, name, v, min, max, step, small = "") => `<label>${name}<input type="number" id="${id}" value="${v}" min="${min}" max="${max}" step="${step}" inputmode="${min < 0 ? "text" : "decimal"}">${small ? `<small>${small}</small>` : ""}</label>`;
const NUDGE = { warm: ["Warmer or colder, °C", 0.1, "Added to every reading"], rain: ["Rain, %", 1, "0 is as projected"], swings: ["Hot and cold spells, %", 1, "How far they stray from usual"], seasons: ["Summer to winter gap, %", 1, ""], wind: ["Wind, %", 1, ""], sun: ["Sky", 0.1, "−2 cloudier, 2 sunnier"], humid: ["Air moisture", 0.1, "−1.5 drier, 1.5 damper"], storm: ["Thunder", 0.1, "−3 less, 3 more"] };
const OCEAN = { nino: "El Niño", iod: "Indian Ocean dipole", nao: "North Atlantic Oscillation" };
function drawSetup() {
  if (!app.city()) return; const D = app.dials(), C = app.cycles(), lim = app.limits();
  $("xplace").textContent = `${app.city().name}, set up by numbers`;
  $("xmain").innerHTML = box("x-year", "Climate of the year", app.year(), app.now, 2150, 1) + `<label>Emissions<select id="x-path">${Object.entries(app.paths).map(([k, n]) => `<option value="${k}"${k === app.path() ? " selected" : ""}>${n}</option>`).join("")}</select></label><label>World warming<select id="x-world">${[["low", "Low estimate"], ["best", "Best estimate"], ["high", "High estimate"]].map(([k, n]) => `<option value="${k}"${k === set.world ? " selected" : ""}>${n}</option>`).join("")}</select></label><label>Each year runs<select id="x-from">${Object.entries(START).map(([k, n]) => `<option value="${k}"${+k === set.from ? " selected" : ""}>${n[0]}</option>`).join("")}</select></label>` + box("x-count", "Simulated years", set.count, 10, 500, 10, "10 to 500") + box("x-seed", "Weather number", app.seed(), 1, 999999, 1, "Same number, same years");
  $("xwhat").innerHTML = Object.entries(NUDGE).map(([k, n]) => box("x-d-" + k, n[0], D[k] || 0, lim[k][0], lim[k][1], n[1], n[2])).join("") + Object.entries(OCEAN).map(([k, n]) => box("x-c-" + k, n, C[k] || 0, -3, 3, 0.1, "1 is a usual-sized event")).join("");
  $("xmonths").innerHTML = `<p class="note">Extra warmth, °C</p><div class="cells">${MON.map((m, i) => `<label>${m}<input type="number" id="x-w-${i}" value="${set.warm[i]}" min="-10" max="10" step="0.1" inputmode="text"></label>`).join("")}</div><p class="note">Extra rain, %</p><div class="cells">${MON.map((m, i) => `<label>${m}<input type="number" id="x-r-${i}" value="${set.rain[i]}" min="-80" max="100" step="5" inputmode="text"></label>`).join("")}</div>`;
}
/* Reads one box, kept inside its limits. An empty or broken entry goes back to what it was. */
function number(e, was) { const v = parseFloat(String(e.value).replace("−", "-").replace(",", ".")), x = Number.isFinite(v) ? Math.max(+e.min, Math.min(+e.max, v)) : was; e.value = x; return x; }
function typed(e) {
  const id = e.target.id; if (!id.startsWith("x-")) return;
  if (id === "x-year") app.setYear(Math.round(number(e.target, app.year()))); else if (id === "x-path") app.setPath(e.target.value); else if (id === "x-world") set.world = e.target.value;
  else if (id === "x-from") set.from = +e.target.value; else if (id === "x-count") set.count = e.target.value = Math.round(number(e.target, set.count) / 10) * 10; else if (id === "x-seed") app.setSeed(Math.round(number(e.target, app.seed())));
  else if (id.startsWith("x-d-")) app.setDial(id.slice(4), number(e.target, 0)); else if (id.startsWith("x-c-")) app.setCycle(id.slice(4), number(e.target, 0));
  else if (id.startsWith("x-w-")) set.warm[+id.slice(4)] = number(e.target, 0); else if (id.startsWith("x-r-")) set.rain[+id.slice(4)] = number(e.target, 0);
  keep(); drawStale();
}
function drawStale() { const s = stale(); $("xgo").textContent = s || !run ? "Run these settings" : "Up to date"; $("xgo").classList.toggle("main", !!s || !run); document.querySelectorAll(".xold").forEach(e => { e.hidden = !s || !!working; }); }
function settings() {
  const D = app.dials(), C = app.cycles(), on = [...Object.keys(NUDGE).filter(k => D[k]).map(k => `${NUDGE[k][0]} ${D[k]}`), ...Object.keys(OCEAN).filter(k => C[k]).map(k => `${OCEAN[k]} ${C[k]}`)];
  if (set.warm.some(v => v)) on.push("monthly warmth " + set.warm.join(" ")); if (set.rain.some(v => v)) on.push("monthly rain % " + set.rain.join(" ")); if (app.edited()) on.push("edited place numbers");
  return { climate: app.year(), path: app.paths[app.path()], world: set.world === "best" ? "best estimate" : set.world + " estimate", changes: on.length ? on.join("; ") : "none" };
}

// ---- tables and charts ----
const table = (heads, rows) => `<thead><tr>${heads.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody>`;
const place = () => { const c = app.city(), s = run.text; return `${esc(c.name)}, climate of ${s.climate}${s.climate > app.now ? `, ${esc(s.path.toLowerCase())} emissions` : ""}. ${run.q.count} simulated years${s.changes === "none" ? "" : ", with your changes"}.`; };
function drawBrief() {
  const keys = Object.keys(MEASURES); $("xsum").innerHTML = place();
  $("xbrief").innerHTML = table(["In a year", "90% POE", "50% POE", "10% POE", ...(B ? ["Today, 50%"] : [])], keys.map(k => [esc(nameOf(k)), ...[90, 50, 10].map(p => val(k, poe(M.out[k], p))), ...(B ? [val(k, poe(B.out[k], 50))] : [])]));
}
function drawSpread() {
  $("xlook").innerHTML = Object.keys(MEASURES).map(k => `<option value="${k}"${k === look ? " selected" : ""}>${esc(nameOf(k))}</option>`).join("");
  const v = M.out[look], P = [90, 50, 10].map(p => poe(v, p)), lo0 = Math.min(...v), hi0 = Math.max(...v), rl = realValues(look), lo1 = Math.min(lo0, ...rl.map(r => r[1])), hi1 = Math.max(hi0, ...rl.map(r => r[1])), wide = hi1 - lo1 || 1, step = [0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(s => wide / s <= 26) || 2000;
  const a = Math.floor(lo1 / step) * step, n = Math.max(1, Math.floor((hi1 - a) / step) + 1), bins = new Array(n).fill(0); v.forEach(x => bins[Math.min(n - 1, Math.floor((x - a) / step + 1e-6))]++);
  const top = Math.max(...bins), f = frame($("xhist"), a, a + n * step, 0, top * 1.22, { left: 40 }), by = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].find(s => n * step / s <= (f.w < 500 ? 5 : 9)) || 5000; let s = f.s, d = Math.max(0, -Math.floor(Math.log10(by)));
  bins.forEach((c, i) => { if (c) s += `<path d="M${f.X(a + i * step) + 1} ${f.Y(0)}V${f.Y(c) + 3}q0-3 3-3H${f.X(a + (i + 1) * step) - 4}q3 0 3 3V${f.Y(0)}Z" fill="var(--cool)" fill-opacity=".75"><title>${show(a + i * step, d)} to ${val(look, a + (i + 1) * step)}: ${c} of ${v.length} years</title></path>`; });
  for (let x = Math.ceil(a / by - 1e-9) * by; x <= a + n * step + 1e-9; x += by) s += `<text x="${f.X(x)}" y="${f.base}" text-anchor="middle">${show(x, d)}</text>`;
  [90, 50, 10].forEach((p, i) => { const x = f.X(P[i]); s += `<line x1="${x}" x2="${x}" y1="${f.Y(top * 1.12)}" y2="${f.Y(0)}" stroke="var(--ink)" stroke-width="${p === 50 ? 2 : 1.5}" ${p === 50 ? "" : 'stroke-dasharray="4 4"'}/><text class="b" x="${x}" y="${f.Y(top * 1.14)}" text-anchor="middle">${p}%</text>`; });
  rl.forEach(([y, x]) => { s += `<circle cx="${f.X(x)}" cy="${f.Y(0) - 6}" r="4.5" fill="var(--hot)" stroke="var(--bg)" stroke-width="1.5"><title>Real ${y}: ${val(look, x)}</title></circle>`; });
  $("xhist").innerHTML = s;
  $("xhisttext").innerHTML = `<b>${val(look, P[1])}</b> is the middle year. One year in ten is above ${val(look, P[2])}, and one in ten is below ${val(look, P[0])}.`;
  $("xhistkey").textContent = `Height is the number of simulated years. Lines mark the 90%, 50% and 10% POE.${rl.length ? ` Red dots are the ${rl.length} real years.` : ""} The highest of all ${v.length} is ${val(look, hi0)} and the lowest ${val(look, lo0)}.`;
}
function drawDegree() {
  const T = [["hdd", "Heating", "var(--cool)"], ["cdd", "Cooling", "var(--hot)"]];
  $("xdegfigs").innerHTML = T.map(([k, n]) => `<div><b>${show(poe(M.out[k], 50))}</b><span>${n} degree days in the middle year. ${show(poe(M.out[k], 90))} to ${show(poe(M.out[k], 10))} in 8 years out of 10.${B ? ` ${show(poe(B.out[k], 50))} in today’s climate.` : ""}</span></div>`).join("");
  const order = Array.from({ length: 12 }, (_, i) => (run.q.from + i) % 12), q = (k, m, p) => poe(M.month[k][m], p), most = Math.max(10, ...order.flatMap(m => T.map(t => q(t[0], m, 10)))), f = frame($("xdegchart"), 0, 12, 0, most * 1.05, { left: 40 }); let s = f.s;
  order.forEach((m, i) => { T.forEach(([k, n, c], j) => { const w = (f.X(1) - f.X(0)) * 0.36, x = f.X(i + 0.5) + (j ? 1 : -w - 1), v = q(k, m, 50), a = q(k, m, 90), b = q(k, m, 10); s += `<g><title>${LONG[m]}, ${n.toLowerCase()}: middle year ${show(v)}, 8 years in 10 between ${show(a)} and ${show(b)}</title><rect x="${x}" width="${w}" y="${f.Y(v)}" height="${Math.max(0, f.Y(0) - f.Y(v))}" fill="${c}" fill-opacity=".8" rx="2"/>${b >= 1 ? `<line x1="${x + w / 2}" x2="${x + w / 2}" y1="${f.Y(a)}" y2="${f.Y(b)}" stroke="var(--ink)" stroke-width="1.5"/>` : ""}</g>`; }); s += `<text x="${f.X(i + 0.5)}" y="${f.base}" text-anchor="middle">${f.w < 480 ? MON[m][0] : MON[m]}</text>`; });
  $("xdegchart").innerHTML = s;
  $("xdegtable").innerHTML = table(["Month", "Heating", "90–10% POE", "Cooling", "90–10% POE"], order.map(m => [MON[m], show(q("hdd", m, 50)), `${show(q("hdd", m, 90))}–${show(q("hdd", m, 10))}`, show(q("cdd", m, 50)), `${show(q("cdd", m, 90))}–${show(q("cdd", m, 10))}`]));
}

// ---- real years ----
/* Daily records from 2010 to 2024 for the main cities and Australian airports. */
async function loadReal() {
  const key = app.city().key; real = null; realRows = null; realKeys ||= fetch("../data/real.json?v=38").then(r => r.json()).then(a => new Set(a)).catch(() => { realKeys = null; return new Set(); });
  if (!(await realKeys).has(key)) { if (key === app.city().key) { real = { key, none: true }; draw(); } return; }
  try { const b = new Int16Array(await (await fetch(`../data/real/${key}.bin?v=38`)).arrayBuffer()), n = b.length / 4; if (key !== app.city().key) return; real = { key, n }; ["hi", "lo", "three", "mean"].forEach((k, i) => { real[k] = Float32Array.from(b.subarray(i * n, i * n + n), v => (v < -9000 ? NaN : v / 10)); }); } catch (e) { real = { key, none: true }; }
  realRows = null; draw();
}
let realRows = null;
/* Each real year. A month with a few days missing is scaled up; a year missing more than 30 days, or half a month, is left out. */
function realYears() {
  if (realRows) return realRows; realRows = []; if (!real || real.none || real.key !== app.city().key || !run) return realRows; const from = run.q.from, zero = Date.UTC(2010, 0, 1);
  for (let y = 2010; y <= 2024; y++) {
    const a = (Date.UTC(y, from, 1) - zero) / 864e5, b = (Date.UTC(y + 1, from, 1) - zero) / 864e5; if (b > real.n) continue;
    const o = { name: from ? `${y}–${String(y + 1).slice(2)}` : String(y), cdd: 0, hdd: 0, hot: -99, hot3: -99, cold: 99, cold3: 99, mean: 0, over: 0, under: 0 }, sum = Array.from({ length: 12 }, () => [0, 0, 0, 0, 0, 0, 0]); let a1 = NaN, a2 = NaN, got = 0;
    for (let d = a; d < b; d++) {
      const m = new Date(zero + d * 864e5).getUTCMonth(), q = sum[m], hi = real.hi[d], lo = real.lo[d], t = average(real, d); q[6]++; const three = (real.mean[d] + a1 + a2) / 3; a2 = a1; a1 = real.mean[d];
      if (three > o.hot3) o.hot3 = three; if (three < o.cold3) o.cold3 = three; if (!(hi > -99)) continue; got++; q[0]++; q[1] += Math.max(0, t - set.cool); q[2] += Math.max(0, set.heat - t); q[3] += real.mean[d]; if (hi > set.hot) q[4]++; if (lo < set.cold) q[5]++; if (hi > o.hot) o.hot = hi; if (lo < o.cold) o.cold = lo;
    }
    if (b - a - got > 30 || sum.some(q => q[0] < 15)) continue;
    for (const q of sum) { const f = q[6] / q[0]; o.cdd += q[1] * f; o.hdd += q[2] * f; o.mean += q[3] * f / (b - a); o.over += q[4] * f; o.under += q[5] * f; } realRows.push(o);
  }
  return realRows;
}
const realValues = k => realYears().filter(o => k in o).map(o => [o.name, o[k]]);
function drawReal() {
  const R = realYears(), T = B || M, wait = !real || real.key !== app.city().key; $("xrealbox").hidden = !R.length; $("xnoreal").hidden = !!R.length;
  $("xnoreal").textContent = wait ? "Loading the real years…" : "Real years are ready for the 190 main cities and Australian airports. Pick one of those to see them here."; if (!R.length) return;
  const rank = (k, v) => { const p = 100 * T.out[k].reduce((n, x) => n + (x > v) + (x === v) / 2, 0) / T.out[k].length; return p < 1 ? "under 1%" : p > 99 ? "over 99%" : Math.round(p) + "%"; }, usual = Object.fromEntries(["cdd", "hdd", "hot", "cold"].map(k => [k, R.reduce((s, o) => s + o[k], 0) / R.length]));
  $("xreal").innerHTML = table(["Year", "HDD", "CDD", "CDD’s POE", "Hottest day", "Coldest night"], [...R.map(o => [o.name, show(o.hdd), show(o.cdd), rank("cdd", o.cdd), val("hot", o.hot), val("cold", o.cold)]), ["<b>Average</b>", show(usual.hdd), show(usual.cdd), "", val("hot", usual.hot), val("cold", usual.cold)], ["<b>Simulated, today</b>", ...["hdd", "cdd"].map(k => show(T.out[k].reduce((a, b) => a + b, 0) / T.out[k].length)), "", ...["hot", "cold"].map(k => val(k, T.out[k].reduce((a, b) => a + b, 0) / T.out[k].length))]]);
}

// ---- choosing reference years from the simulated ones ----
/* The typical year is stitched from twelve typical months. A month is typical when its daily values are spread like those of all the simulated years together (the Finkelstein-Schafer test), weighted as for Australian building files. */
const WEIGHT = { hi: 0.05, lo: 0.05, mean: 0.1, dew: 0.2, wind: 0.1, sun: 0.5 };
function typicalMonths() {
  const { days, q } = run, out = []; let at = 0;
  for (let i = 0; i < 12; i++) {
    const n = LENGTH[(q.from + i) % 12], miss = new Float64Array(q.count);
    for (const k in WEIGHT) {
      const all = new Float32Array(n * q.count); for (let y = 0; y < q.count; y++) all.set(days[k].subarray(y * DAYS + at, y * DAYS + at + n), y * n); all.sort();
      const below = v => { let a = 0, b = all.length; while (a < b) { const c = (a + b) >> 1; if (all[c] <= v) a = c + 1; else b = c; } return a / all.length; };
      for (let y = 0; y < q.count; y++) { const own = days[k].slice(y * DAYS + at, y * DAYS + at + n).sort(); let s = 0; own.forEach((v, j) => { s += Math.abs(below(v) - (j + 0.5) / n); }); miss[y] += WEIGHT[k] * s / n; }
    }
    out.push(miss.indexOf(Math.min(...miss))); at += n;
  }
  return out;
}
function choose() {
  if (picks) return picks; const v = Array.from(M.out[look]), near = p => { const t = poe(v, p); return v.reduce((b, x, i) => (Math.abs(x - t) < Math.abs(v[b] - t) ? i : b), 0); }, one = i => new Array(12).fill(i);
  picks = { typical: ["Typical year", typicalMonths()], p90: ["90% POE", one(near(90))], p50: ["50% POE", one(near(50))], p10: ["10% POE", one(near(10))] }; if (run.q.count >= 200) picks.p1 = ["1% POE", one(near(1))]; if (!picks[pick]) pick = "p10"; return picks;
}
function askYear() { const P = choose(), months = P[pick][1], id = JSON.stringify([ask, months]); if (full && full.id === id) return; full = { id, months, name: P[pick][0], judged: pick === "typical" ? "" : nameOf(look) }; app.worker.postMessage(Object.assign({ type: "whole", id, months }, run.q)); }
/* One year's days, cut from the run by month. */
function daysOfPick(k) { const out = new Float32Array(DAYS); let at = 0; full.months.forEach((y, i) => { const n = LENGTH[(run.q.from + i) % 12]; out.set(run.days[k].subarray(y * DAYS + at, y * DAYS + at + n), at); at += n; }); return out; }
function drawPicks() {
  const P = choose(); $("xjudge").innerHTML = Object.keys(MEASURES).map(k => `<option value="${k}"${k === look ? " selected" : ""}>${esc(nameOf(k))}</option>`).join("");
  $("xpicks").innerHTML = Object.entries(P).map(([k, p]) => `<button data-k="${k}" aria-pressed="${k === pick}">${p[0]}</button>`).join(""); askYear(); drawYear();
}
const label = () => { const y = app.year(); return run.q.from ? `${y - 1}–${String(y).slice(2)}` : String(y); };
function drawYear() {
  if (!full || !run || !M) return; const O = Object.fromEntries(Object.keys(run.days).map(k => [k, daysOfPick(k)])), o = measure(O, 1, run.q.from).out, f = frame($("xyear"), 0, DAYS, Math.floor(Math.min(...O.lo) - 1), Math.ceil(Math.max(...O.hi) + 1)); let s = f.s, d = 0;
  for (let i = 0; i < DAYS; i++) s += `<line x1="${f.X(i + 0.5)}" x2="${f.X(i + 0.5)}" y1="${f.Y(O.hi[i])}" y2="${f.Y(O.lo[i])}" stroke="${O.hi[i] > set.hot ? "var(--hot)" : "var(--cool)"}" stroke-width="${Math.max(1, (f.X(1) - f.X(0)) * 0.7)}"/>`;
  for (let i = 0; i < 12; i++) { const m = (run.q.from + i) % 12; s += `<text x="${f.X(d + LENGTH[m] / 2)}" y="${f.base}" text-anchor="middle">${f.w < 480 ? MON[m][0] : MON[m]}</text>`; d += LENGTH[m]; }
  $("xyear").innerHTML = s;
  const n = full.months[0] + 1; $("xyearsay").innerHTML = full.judged ? `Simulated year ${n} of ${run.q.count}. Its ${esc(full.judged.replace(/^./, c => c.toLowerCase()))}: <b>${val(look, o[look][0])}</b>.` : `Twelve typical months, each taken from the simulated year that shows it best, then joined smoothly.`;
  $("xyeartable").innerHTML = table(["", "This year", "50% POE"], Object.keys(MEASURES).map(k => [esc(nameOf(k)), val(k, o[k][0]), val(k, poe(M.out[k], 50))]));
  const okay = !!full.year; for (const id of ["xhalf", "xgrid"]) $(id).disabled = !okay; $("xpicked").textContent = `${full.name}${full.judged ? " for " + full.judged.toLowerCase() : ""}`;
}

// ---- files ----
const stem = () => `${run.q.key}_${run.text.climate}_${run.q.count}years_seed${run.q.seed}`;
const about = extra => { const c = app.city(), t = run.text; return [`# Weather maker, expert mode: https://jay-stein.github.io/weather-maker/`, `# Simulated weather, not a forecast or a record`, `# Place: ${c.name.replace(/[\r\n]/g, " ")} (${c.lat}, ${c.lon})`, `# Climate of ${t.climate}, ${t.path} emissions, world warming ${t.world}`, `# Changes: ${t.changes}`, `# ${run.q.count} simulated years, weather number ${run.q.seed}, ${START[run.q.from][0].toLowerCase()}, 365 days each`, `# Heating set point ${set.heat} C, cooling set point ${set.cool} C, daily average: ${AVERAGE[set.avg]}`, ...extra]; };
const dateOf = i => { const from = run.q.from, y = run.text.climate - (from ? 1 : 0); let m = from, d = i; while (d >= LENGTH[m]) { d -= LENGTH[m]; m = (m + 1) % 12; } return [y + (m < from ? 1 : 0), m + 1, d + 1]; };
const two = v => String(v).padStart(2, "0");
function saveYears() { const K = Object.keys(MEASURES), D = { cdd: 1, hdd: 1, hot: 1, hot3: 1, cold: 1, cold3: 1, mean: 2, over: 0, under: 0, rain: 1, sun: 3, wind: 2 }; hand(stem() + "_summary.csv", [...about([]), ["simulated_year", "cooling_degree_days", "heating_degree_days", "hottest_day_c", "hottest_3_day_average_c", "coldest_night_c", "coldest_3_day_average_c", "average_c", `days_above_${set.hot}c`, `nights_below_${set.cold}c`, "rain_mm", "sunlight_kwh_m2_day", "average_wind_ms"].join(), ...Array.from({ length: run.q.count }, (_, y) => [y + 1, ...K.map(k => M.out[k][y].toFixed(D[k]))].join()), ...[90, 50, 10].map(p => [`POE${p}`, ...K.map(k => poe(M.out[k], p).toFixed(D[k]))].join())].join("\n") + "\n", "text/csv"); }
function saveDays() { const rows = [...about([]), "simulated_year,date,high_c,low_c,average_c,heating_degree_days,cooling_degree_days,rain_mm,sunlight_kwh_m2,average_wind_ms,dew_point_c"], R = run.days; for (let y = 0; y < run.q.count; y++) for (let i = 0; i < DAYS; i++) { const d = y * DAYS + i, t = average(R, d), [a, b, c] = dateOf(i); rows.push([y + 1, `${a}-${two(b)}-${two(c)}`, R.hi[d].toFixed(1), R.lo[d].toFixed(1), t.toFixed(2), Math.max(0, set.heat - t).toFixed(2), Math.max(0, t - set.cool).toFixed(2), R.rain[d].toFixed(1), R.sun[d].toFixed(2), R.wind[d].toFixed(1), R.dew[d].toFixed(1)].join()); } hand(stem() + "_daily.csv", rows.join("\n") + "\n", "text/csv"); }
const which = () => `# Reference year: ${full.name}${full.judged ? " for " + full.judged : ", stitched from simulated years " + full.months.map(v => v + 1).join(" ")}`;
const COLS = { values: ["temp_c", 1], humidity: ["humidity_pct", 0], rain: ["rain_mm", 2], wind: ["wind_ms", 1], gust: ["gust_ms", 1], direction: ["wind_from_deg", 0], solar: ["sunlight_wm2", 0], cloud: ["cloud_0_to_1", 2], snow: ["snow_cm", 1] };
function saveHalf() { const Y = full.year, K = Object.keys(COLS).filter(k => Y[k]), rows = [...about([which(), "# Local standard time, start of each half-hour"]), ["time", ...K.map(k => COLS[k][0])].join()]; for (let i = 0; i < DAYS; i++) { const [a, b, c] = dateOf(i); for (let h = 0; h < 48; h++) rows.push([`${a}-${two(b)}-${two(c)} ${two(h >> 1)}:${h % 2 ? "30" : "00"}`, ...K.map(k => Y[k][i * 48 + h].toFixed(COLS[k][1]))].join()); } hand(`${stem()}_${pick}_halfhourly.csv`, rows.join("\n") + "\n", "text/csv"); }
/* One row a day and 48 columns. No comment lines, so other programs can read it as it is. */
function saveGrid() { const k = $("xvar").value, v = full.year[k], rows = [["Year", "Month", "Day", ...Array.from({ length: 48 }, (_, h) => two(h + 1))].join()]; for (let i = 0; i < DAYS; i++) rows.push([...dateOf(i), ...Array.from(v.subarray(i * 48, i * 48 + 48), x => x.toFixed(COLS[k][1]))].join()); hand(`${stem()}_${pick}_${COLS[k][0]}_trace.csv`, rows.join("\n") + "\n", "text/csv"); }

// ---- keeping the pages up to date ----
function draw() {
  const t = app.tab(); if (!app.expert(t) || !app.city()) return; if (!run || run.q.key !== app.city().key) { document.querySelectorAll(".xneeds").forEach(e => { e.hidden = true; }); document.querySelectorAll(".xwait").forEach(e => { e.hidden = false; }); drawStale(); return; }
  document.querySelectorAll(".xneeds").forEach(e => { e.hidden = false; }); document.querySelectorAll(".xwait").forEach(e => { e.hidden = true; });
  if (t === "setup") drawBrief(); if (t === "spread") drawSpread(); if (t === "degree") drawDegree(); if (t === "refs") { drawReal(); drawPicks(); } if (t === "files") { drawPicks(); }
  drawStale();
}
/* Called when an expert page opens, or the place changes while one is open. */
let seen = "";
function open(t) {
  if (!app.city()) return; if (seen !== app.city().key) { seen = app.city().key; loadReal(); } if (t === "setup") drawSetup(); for (const [k, id] of [["heat", "xheat"], ["cool", "xcool"], ["hot", "xhot"], ["cold", "xcold"]]) if (document.activeElement !== $(id)) $(id).value = set[k]; $("xavg").value = set.avg;
  if (!run || run.q.key !== app.city().key) start(); draw();
}
$("xavg").innerHTML = Object.entries(AVERAGE).map(([k, n]) => `<option value="${k}">${n}</option>`).join("");
$("xvar").innerHTML = [["values", "Temperature, °C"], ["solar", "Sunlight, W/m²"], ["wind", "Wind, m/s"], ["humidity", "Humidity, %"], ["rain", "Rain, mm"]].map(([k, n]) => `<option value="${k}">${n}</option>`).join("");
const drawPoints = () => { $("xpoints").innerHTML = Object.entries(POINTS).map(([k, p]) => `<button data-k="${k}" aria-pressed="${set.heat === p[1] && set.cool === p[2] && set.avg === p[3]}">${p[0]}</button>`).join(""); };
drawPoints(); $("p-setup").addEventListener("change", typed); $("xgo").onclick = start; document.querySelectorAll(".xrerun").forEach(b => { b.onclick = start; });
$("xreset").onclick = () => { set.warm.fill(0); set.rain.fill(0); set.world = "best"; app.reset(); keep(); drawSetup(); drawStale(); };
const points = () => { keep(); drawPoints(); if (run) { count(); draw(); } };
for (const [k, id] of [["heat", "xheat"], ["cool", "xcool"], ["hot", "xhot"], ["cold", "xcold"]]) $(id).onchange = e => { set[k] = number(e.target, set[k]); points(); };
$("xavg").onchange = e => { set.avg = e.target.value; points(); };
$("xpoints").onclick = e => { const b = e.target.closest("button"); if (!b) return; const p = POINTS[b.dataset.k]; set.heat = p[1]; set.cool = p[2]; set.avg = p[3]; $("xheat").value = set.heat; $("xcool").value = set.cool; $("xavg").value = set.avg; points(); };
$("xlook").onchange = e => { look = e.target.value; picks = null; drawSpread(); }; $("xjudge").onchange = e => { look = e.target.value; picks = null; if (pick === "typical") pick = "p10"; drawPicks(); };
$("xpicks").onclick = e => { const b = e.target.closest("button"); if (b) { pick = b.dataset.k; drawPicks(); } };
$("xyears").onclick = saveYears; $("xdaily").onclick = saveDays; $("xhalf").onclick = saveHalf; $("xgrid").onclick = saveGrid;
addEventListener("resize", () => draw());
return { hear, open, draw, start, measure, poe };
}
