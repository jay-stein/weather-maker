{
const $ = id => document.getElementById(id), MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const MEASURES = {
  max: ["Average daily maximum, °C", "The usual top temperature of a day in each month.", 0.5, -40, 60],
  min: ["Average daily minimum, °C", "The usual lowest temperature of a day. Keep it below the maximum.", 0.5, -50, 45],
  sdmax: ["Spread of maximums, °C", "How far days stray from usual. About two days in three fall within this distance of the average.", 0.1, 0.3, 12],
  sdmin: ["Spread of minimums, °C", "The same, for the coldest part of the day.", 0.1, 0.3, 14],
  skmax: ["Lean of maximums", "Above 0, hot spikes reach further than cool ones, as in a Melbourne summer. Below 0, it is the other way round.", 0.1, -2.5, 2.5],
  skmin: ["Lean of minimums", "Below 0, cold snaps reach further than warm nights, as in a Moscow winter.", 0.1, -2.5, 2.5],
  lag: ["Persistence, 0 to 1", "How much of today’s warmth or chill carries into tomorrow. Higher means longer spells.", 0.05, 0, 0.95],
  drop: ["Lean of day-to-day changes", "Below 0, temperature climbs slowly and falls suddenly, like a cool change.", 0.1, -2, 2]
};
const YEARLY = { lat: ["Latitude", 0.5, -66, 66], peak: ["Warmest hour, sun time", 0.1, 10, 18], yearsd: ["Year-to-year spread, °C", 0.05, 0, 2], noon: ["Clock time of solar noon", 0.05, 10, 14] };
const PATHS = { ssp126: "Strong cuts", ssp245: "Middle path", ssp370: "High", ssp585: "Very high" };
const STOPS = [[-35, 22, 28, 92], [-12, 38, 88, 180], [4, 134, 180, 226], [17, 244, 239, 228], [26, 245, 178, 104], [34, 222, 84, 40], [43, 142, 18, 32], [54, 52, 4, 16]];
function colour(t) {
  let i = 1; while (i < STOPS.length - 1 && t > STOPS[i][0]) i++;
  const a = STOPS[i - 1], b = STOPS[i], f = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
  return [1, 2, 3].map(k => Math.round(a[k] + f * (b[k] - a[k])));
}
let D, G, city, numbers, edited = false, seed = 1, last = null, stats = null, ask = 0, busy = false, timer = 0, downloads = null, libraryReady = false;
const worker = new Worker("worker.js");
const state = () => ({ city: city.key, year: +$("year").value, path: $("path").value, seed, from: +$("from").value, numbers: edited ? numbers : null });

// ---- climate ----
const world = (y, path = $("path").value, which = "best") => G[path][which][y - 2000];
function baseWorld(c, path) { let s = 0, n = 0; for (let y = c.period[0]; y <= c.period[1]; y++) { s += world(y, path); n++; } return s / n; }
const warming = (c, y) => { const g = world(y) - baseWorld(c); return { max: c.warm.max.map(v => v * g), min: c.warm.min.map(v => v * g) }; };
function range(c, y) {   // city warming since 2025, with world and local uncertainty combined
  const g = world(y) - world(2025), lo = world(y, undefined, "low") - world(2025, undefined, "low"), hi = world(y, undefined, "high") - world(2025, undefined, "high"), w = c.warm, mid = g * w.mean;
  return [mid, mid - Math.hypot((g - lo) * w.mean, g * (w.mean - w.lo)), mid + Math.hypot((hi - g) * w.mean, g * (w.hi - w.mean))];
}

// ---- asking the model ----
function request(wait = 0) { clearTimeout(timer); timer = setTimeout(send, wait); }
function send() {
  if (!libraryReady) return;
  if (busy) { timer = setTimeout(send, 60); return; }
  busy = true; const y = +$("year").value, a = warming(city, y), b = warming(city, 2025);
  $("msg").textContent = "Simulating…";
  worker.postMessage({ type: "run", id: ++ask, key: city.key, numbers, trim: edited ? null : city.trim, year: y, seed, warmMax: a.max, warmMin: a.min, nowMax: b.max, nowMin: b.min });
}
worker.onmessage = e => {
  const m = e.data;
  if (m.type === "progress") $("msg").textContent = "Loading the shared weather library… " + (m.bytes / 1e6).toFixed(1) + " MB of about 6.3 MB";
  else if (m.type === "loaded") { libraryReady = true; send(); }
  else if (m.type === "year") { last = m; drawStrip(); drawClose(); }
  else if (m.type === "stats") { busy = false; stats = m; $("msg").textContent = ""; drawFigs(); drawRecord(); }
  else if (m.type === "error") { busy = false; $("msg").textContent = "Something went wrong: " + m.message; }
};
worker.onerror = e => { $("msg").textContent = "The model could not start. If you opened this file directly, run it from a web server instead."; };

// ---- charts ----
const NS = "http://www.w3.org/2000/svg";
function frame(svg, x0, x1, y0, y1, o = {}) {
  const w = svg.clientWidth || 600, h = +svg.getAttribute("height"), L = o.left ?? 34, R = o.right ?? 10, T = 14, B = 26;
  const X = v => L + (v - x0) / (x1 - x0) * (w - L - R), Y = v => T + (y1 - v) / (y1 - y0) * (h - T - B);
  const step = o.step || [0.5, 1, 2, 5, 10, 20].find(s => (y1 - y0) / s <= 6) || 20; let s = "";
  for (let v = Math.ceil(y0 / step) * step; v <= y1 + 1e-9; v += step) s += `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${Y(v) + 5}" text-anchor="end">${+v.toFixed(1)}</text>`;
  return { X, Y, w, h, s, base: h - 6 };
}
const line = (pts, c, w = 2, extra = "") => `<polyline points="${pts.map(p => p.map(v => v.toFixed(1)).join()).join(" ")}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" ${extra}/>`;

function drawStrip() {
  const c = $("strip"), g = c.getContext("2d"); c.width = last.days; c.height = 48;
  const im = g.createImageData(last.days, 48);
  for (let d = 0; d < last.days; d++) for (let h = 0; h < 48; h++) { const [r, gg, b] = colour(last.values[d * 48 + h]), i = 4 * (h * last.days + d); im.data[i] = r; im.data[i + 1] = gg; im.data[i + 2] = b; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); c.style.imageRendering = "pixelated";
  let lo = 99, hi = -99; for (const v of last.values) { if (v < lo) lo = v; if (v > hi) hi = v; }
  lo = Math.floor(lo); hi = Math.ceil(hi); $("k0").textContent = lo + " °C"; $("k1").textContent = hi + " °C";
  $("ramp").style.background = "linear-gradient(90deg," + Array.from({ length: 16 }, (_, i) => `rgb(${colour(lo + (hi - lo) * i / 15)})`).join() + ")";
}
const dateOf = d => { const t = new Date(Date.UTC(+$("year").value, 0, 1) + d * 864e5); return t.getUTCDate() + " " + MON[t.getUTCMonth()]; };
function drawClose() {
  const svg = $("close"), from = Math.min(+$("from").value, last.days - 14), a = last.values.subarray(from * 48, (from + 14) * 48), b = last.now.subarray(from * 48, (from + 14) * 48);
  let lo = 99, hi = -99; for (const s of [a, b]) for (const v of s) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const f = frame(svg, 0, 14, Math.floor(lo - 1), Math.ceil(hi + 1)), pts = s => Array.from(s, (v, i) => [f.X(i / 48), f.Y(v)]);
  let s = f.s; const every = f.w < 560 ? 4 : 2; for (let d = 0; d < 14; d += every) s += `<text x="${f.X(d)}" y="${f.base}">${dateOf(from + d)}</text>`;
  svg.innerHTML = s + (+$("year").value > 2025 ? line(pts(b), "var(--cool)", 1.5) : "") + line(pts(a), "var(--hot)", 2);
  $("closerhead").textContent = "Two weeks up close, from " + dateOf(from);
}
function drawFigs() {
  const t = stats.then, n = stats.now, y = +$("year").value, r = range(city, y), k = v => v < 10 && v > 0 ? v.toFixed(1) : Math.round(v);
  const F = [["Average temperature", t.mean, n.mean, 1], ["Hottest day of the year", t.top, n.top, 1], ["Coldest night of the year", t.low, n.low, 1], ["Days at 30 °C or more", t.hot30, n.hot30], ["Days at 35 °C or more", t.hot35, n.hot35], ["Nights that stay above 20 °C", t.warmNight, n.warmNight], ["Nights at or below 0 °C", t.frost, n.frost]].filter(f => f[3] || Math.max(f[1], f[2]) >= 0.3);
  $("figs").innerHTML = F.map(f => `<div><b>${f[3] ? f[1].toFixed(1) + " °C" : k(f[1])}</b>${f[0]}<span>${y > 2025 ? "2025 climate: " + (f[3] ? f[2].toFixed(1) + " °C" : k(f[2])) : "in the 2025 climate"}</span></div>`).join("");
  $("figsnote").textContent = "Averages over 20 simulated years. " + (y > 2025 ? `${city.name} is projected to be ${r[0].toFixed(1)} °C warmer in ${y} than in 2025 on this path, with a range of ${r[1].toFixed(1)} to ${r[2].toFixed(1)} °C.` : "Move the year to see the climate change.");
}
function drawRecord() {
  const svg = $("record"), H = city.history, t = stats.then, hi = Math.max(...H.hi.map(h => h[0]), ...t.max), lo = Math.min(...H.lo.map(h => h[0]), ...t.min), f = frame(svg, 0, 12, Math.floor(lo - 2), Math.ceil(hi + 2)), w = (f.w - 44) / 12;
  svg.innerHTML = f.s + MON.map((m, i) => { const x = f.X(i + .5); return `<rect x="${x - w * .28}" width="${w * .56}" y="${f.Y(t.max[i])}" height="${Math.max(1, f.Y(t.min[i]) - f.Y(t.max[i]))}" rx="3" fill="var(--hot)" opacity=".55"/><circle cx="${x}" cy="${f.Y(H.hi[i][0])}" r="4.5" fill="var(--hot)"><title>${m} record high ${H.hi[i][0]} °C, ${H.hi[i][1]}</title></circle><circle cx="${x}" cy="${f.Y(H.lo[i][0])}" r="4.5" fill="var(--cool)"><title>${m} record low ${H.lo[i][0]} °C, ${H.lo[i][1]}</title></circle><text x="${x}" y="${f.base}" text-anchor="middle">${f.w < 480 ? m[0] : m}</text>`; }).join("");
}
const nice = d => { const t = new Date(d + "T00:00Z"); return t.getUTCDate() + " " + MON[t.getUTCMonth()] + " " + t.getUTCFullYear(); };
function drawCity() {
  const H = city.history, w = city.warm;
  $("title").textContent = "A made-up year in " + city.name; $("rechead").textContent = "What " + city.name + "’s records say";
  $("rectext").textContent = `The hottest day in this record is ${H.hiday[0].toFixed(1)} °C, on ${nice(H.hiday[1])}. The coldest night is ${H.loday[0].toFixed(1)} °C, on ${nice(H.loday[1])}. Station: ${H.station}, ${H.first} to ${H.last}${["sydney", "melbourne", "perth", "tokyo", "beijing", "newyork", "losangeles", "anchorage", "reykjavik", "paris", "moscow", "london"].includes(city.key) ? "" : ", with gaps and some doubtful readings removed"}.`;
  $("cctext").textContent = `For each 1 °C the world warms, climate models have ${city.name} warming by about ${w.mean.toFixed(1)} °C (${w.lo.toFixed(1)} to ${w.hi.toFixed(1)} across models). ${w.mean > 1.15 ? "That is faster than the world average." : w.mean < 0.9 ? "That is slower than the world average." : "That is close to the world average."}`;
  $("speed").innerHTML = D.cities.slice().sort((a, b) => b.warm.mean - a.warm.mean).map(c => `<button data-c="${c.key}" class="${c === city ? "sel" : ""}">${esc(c.name)}</button><div class="${c === city ? "on" : ""}" style="width:${c.warm.mean / 1.8 * 100}%"></div><span>${c.warm.mean.toFixed(1)} °C</span>`).join("");
  $("good").innerHTML = D.cities.map(c => { const r = c.check.real, m = c.check.made; return `<tr class="${c === city ? "sel" : ""}"><td>${esc(c.name)}${c.unseen ? " *" : ""}</td><td>${Math.round(r[1])} / ${Math.round(m[1])}</td><td>${r[5].toFixed(1)} / ${m[5].toFixed(1)} °C</td><td>${r[6].toFixed(1)} / ${m[6].toFixed(1)} °C</td></tr>`; }).join("");
  drawWorld(); drawObs(); drawNumbers(); 
}
function drawWorld() {
  const svg = $("paths"), P = $("path").value, y = +$("year").value, f = frame(svg, 2000, 2150, 0, 9, { step: 1, right: 78 }), pts = (p, w) => G[p][w].map((v, i) => [f.X(2000 + i), f.Y(v)]);
  const band = pts(P, "low").concat(pts(P, "high").reverse()).map(p => p.map(v => v.toFixed(1)).join()).join(" ");
  svg.innerHTML = f.s + `<polygon points="${band}" fill="var(--hotfill)"/>` + Object.keys(PATHS).map(p => line(pts(p, "best"), p === P ? "var(--hot)" : "var(--soft)", p === P ? 3 : 1.5) + `<text class="${p === P ? "b" : ""}" x="${f.X(2150) + 6}" y="${f.Y(G[p].best[150]) + 5}">${PATHS[p]}</text>`).join("") + [2000, 2050, 2100, 2150].map(v => `<text x="${f.X(v)}" y="${f.base}" text-anchor="middle">${v}</text>`).join("") + `<circle cx="${f.X(y)}" cy="${f.Y(world(y))}" r="6" fill="var(--hot)" stroke="var(--bg)" stroke-width="2"/><text class="b" x="${f.X(y)}" y="${f.Y(world(y)) - 14}" text-anchor="${y > 2125 ? "end" : "middle"}">${y}: ${world(y).toFixed(1)} °C</text>`;
}
function drawObs() {
  const svg = $("obs"), H = city.history, Y = H.years; $("obshead").textContent = "Measured so far in " + city.name;
  if (Y.length < 15) { $("obsnote").textContent = "This station has too many gaps for fair yearly averages."; svg.innerHTML = ""; return; }
  $("obsnote").textContent = "Average daily maximum (red) and minimum (blue) each year, °C. Years with too many gaps are left out. Station moves and city growth can also cause changes.";
  const lo = Math.floor(Math.min(...H.tmin) - .5), hi = Math.ceil(Math.max(...H.tmax) + .5), f = frame(svg, Y[0], 2025, lo, hi), dots = (v, c) => v.map((t, i) => `<circle cx="${f.X(Y[i])}" cy="${f.Y(t)}" r="2.2" fill="${c}" opacity=".6"/>`).join("");
  const smooth = v => Y.map((y, i) => { let s = 0, n = 0; Y.forEach((q, j) => { if (Math.abs(q - y) <= 5) { s += v[j]; n++; } }); return n >= 5 ? [f.X(y), f.Y(s / n)] : null; }).filter(Boolean);
  const gap = Math.ceil((2025 - Y[0]) / 5 / 10) * 10; let t = ""; for (let y = Math.ceil(Y[0] / gap) * gap; y <= 2025; y += gap) t += `<text x="${f.X(y)}" y="${f.base}" text-anchor="middle">${y}</text>`;
  svg.innerHTML = f.s + t + dots(H.tmax, "var(--hot)") + dots(H.tmin, "var(--cool)") + line(smooth(H.tmax), "var(--hot)", 2.5) + line(smooth(H.tmin), "var(--cool)", 2.5);
}
function drawZonal() {
  const svg = $("zonal"), Z = D.zonal, f = frame(svg, -90, 90, 0, 4, { step: 1 }), P = v => Z.lat.map((l, i) => [f.X(l), f.Y(v[i])]);
  svg.innerHTML = f.s + `<polygon points="${P(Z.lo).concat(P(Z.hi).reverse()).map(p => p.map(v => v.toFixed(1)).join()).join(" ")}" fill="var(--hotfill)"/><line x1="${f.X(-90)}" x2="${f.X(90)}" y1="${f.Y(1)}" y2="${f.Y(1)}" stroke="var(--ink)" stroke-dasharray="5 4"/>` + line(P(Z.mean), "var(--hot)", 3) + [[-90, "South Pole", "start"], [0, "Equator", "middle"], [90, "North Pole", "end"]].map(([l, t, a]) => `<text x="${f.X(l)}" y="${f.base}" text-anchor="${a}">${t}</text>`).join("") + `<text class="b" x="${f.X(58)}" y="${f.Y(3.1)}" text-anchor="end">Arctic: about 3 times the world average</text>`;
}

// ---- the 100 numbers ----
function drawNumbers() {
  const k = $("measure").value, m = MEASURES[k]; $("mtext").textContent = m[1];
  $("cells").innerHTML = MON.map((n, i) => `<label>${n}<input type="number" id="n${i}" step="${m[2]}" min="${m[3]}" max="${m[4]}" value="${+numbers[k][i].toFixed(2)}"></label>`).join("");
  $("four").innerHTML = Object.entries(YEARLY).map(([q, y]) => `<label>${y[0]}<input type="number" id="y-${q}" step="${y[1]}" min="${y[2]}" max="${y[3]}" value="${+numbers[q].toFixed(2)}"></label>`).join("");
}
function editNumber(e) {
  const v = parseFloat(e.target.value), id = e.target.id; if (!isFinite(v)) return;
  const x = Math.max(+e.target.min, Math.min(+e.target.max, v)), next = JSON.parse(JSON.stringify(numbers));
  if (id.startsWith("y-")) next[id.slice(2)] = x; else next[$("measure").value][+id.slice(1)] = x;
  if (next.max.some((t, i) => t - next.min[i] < 0.5)) { e.target.value = id.startsWith("y-") ? numbers[id.slice(2)] : numbers[$("measure").value][+id.slice(1)]; $("msg").textContent = $("mtext").textContent = "The maximum must be at least half a degree above the minimum."; return; }
  e.target.value = x; numbers = next; edited = true; request(500);
}
function setCity(key, keep) {
  city = D.cities.find(c => c.key === key) || D.cities[0]; numbers = keep || JSON.parse(JSON.stringify(city.numbers)); edited = !!keep;
  $("city").value = city.key; try { localStorage.setItem("city", city.key); } catch (e) {}
  drawCity(); request();
}

// ---- saving ----
async function save() {
  const y = +$("year").value, rows = ["time,temp_c"], start = Date.UTC(y, 0, 1);
  last.values.forEach((v, i) => rows.push(new Date(start + i * 18e5).toISOString().slice(0, 16).replace("T", " ") + "," + v.toFixed(1)));
  const name = `${city.key}_${y}_${$("path").value}_seed${seed}${edited ? "_edited" : ""}.csv`, text = rows.join("\n") + "\n";
  try {
    if (downloads) await downloads.save({ filename: name, data: text });
    else { const a = document.createElement("a"), u = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
  } catch (e) { $("msg").textContent = "The file was not saved."; }
}

async function start() {
  [D, G] = await Promise.all(["data/cities.json", "data/gmst.json"].map(u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); })));
  $("city").innerHTML = D.cities.slice().sort((a, b) => a.name.localeCompare(b.name)).map(c => `<option value="${c.key}">${esc(c.name)}</option>`).join("");
  $("measure").innerHTML = Object.entries(MEASURES).map(([k, m]) => `<option value="${k}">${m[0]}</option>`).join("");
  $("months").innerHTML = MON.map(m => `<span>${innerWidth < 480 ? m[0] : m}</span>`).join("");
  const un = D.cities.filter(c => c.unseen), avg = (k, i) => (un.reduce((s, c) => s + c.check[k][i], 0) / un.length).toFixed(1);
  $("goodtext").textContent = `The fair test is four cities the library has never seen (marked *): Sydney, London, New York and Moscow. Their 100 numbers came from odd years only. Simulated years were then compared with the even years. Monthly average maximums were off by ${avg("err", 0)} °C. The real odd and even years differ from each other by ${avg("yard", 0)} °C, so the simulation is nearly as close as real years are.`;
  $("borrow").textContent = Object.values(D.libraryNames).join(", ") + ".";
  let kept = "singapore"; try { kept = localStorage.getItem("city") || kept; } catch (e) {}
  const boot = s => {
    if (s && s.city) { $("year").value = s.year; $("path").value = s.path; seed = s.seed; $("from").value = s.from; }
    $("yearout").value = $("year").value; setCity(s && s.city || kept, s && s.numbers); drawZonal();
  };
  const hot = window.claude && window.claude.hot;
  if (hot) { hot.snapshot(state); hot.ready ? hot.ready(boot) : boot(hot.data); } else boot();
  worker.postMessage({ type: "load", library: D.library });

  $("city").onchange = e => setCity(e.target.value);
  $("speed").onclick = e => { const b = e.target.closest("button"); if (b) { setCity(b.dataset.c); scrollTo({ top: 0 }); } };
  $("path").onchange = () => { drawWorld(); request(); };
  $("year").oninput = () => { $("yearout").value = $("year").value; drawWorld(); request(120); };
  $("again").onclick = () => { seed = 1 + Math.floor(Math.random() * 99999); request(); };
  $("from").oninput = () => last && drawClose();
  $("measure").onchange = drawNumbers; $("cells").onchange = editNumber; $("four").onchange = editNumber;
  $("reset").onclick = () => setCity(city.key); $("save").onclick = () => last && save();
  const strip = $("strip"), tip = $("tip"), at = e => { const r = strip.getBoundingClientRect(); return [Math.max(0, Math.min(last.days - 1, Math.floor((e.clientX - r.left) / r.width * last.days))), Math.max(0, Math.min(47, Math.floor((e.clientY - r.top) / r.height * 48))), e.clientX - r.left, e.clientY - r.top, r.width]; };
  strip.onpointermove = e => { if (!last) return; const [d, h, x, y, w] = at(e); tip.textContent = `${dateOf(d)}, ${String(h >> 1).padStart(2, "0")}:${h % 2 ? "30" : "00"}  ${last.values[d * 48 + h].toFixed(1)} °C`; tip.style.left = Math.max(90, Math.min(w - 90, x)) + "px"; tip.style.top = Math.max(40, y) + "px"; tip.style.opacity = 1; };
  strip.onpointerleave = () => (tip.style.opacity = 0);
  strip.onclick = e => { if (!last) return; $("from").value = Math.max(0, at(e)[0] - 7); drawClose(); $("closerhead").scrollIntoView({ block: "nearest" }); };
  let w0 = innerWidth; addEventListener("resize", () => { if (innerWidth === w0) return; w0 = innerWidth; drawWorld(); drawObs(); drawZonal(); if (last) drawClose(); if (stats) drawRecord(); });
  if (window.claude && window.claude.use) { downloads = await window.claude.use("downloads"); $("save").hidden = !downloads; } else $("save").hidden = false;
}
start().catch(e => { $("msg").textContent = "The page’s data could not be loaded: " + e.message + ". If you opened this file directly, run it from a web server instead."; });
}
