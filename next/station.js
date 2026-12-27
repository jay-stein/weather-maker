/* Turn someone's own station file into a place this page can run. Everything happens on their device.
 *
 * read(text, options)   finds the columns, dates, units and gaps, and puts the readings on a half-hourly grid
 * measure(grid, ...)    works out the place's numbers, the same way the airports' were (build/airports.py)
 * build(...)            finds lenders, sets the leanings and rare heat and cold, and does the practice run
 * What the file does not hold (sunshine, thunder, gusts, and any of rain, wind or humidity) comes from the nearest place already here.
 */
(function (root) {
  "use strict";
  const E = root.Engine || require("./engine.js"), DAY = 864e5, HALF = 18e5, ML = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const fail = m => { throw new Error(m); }, mean = v => v.reduce((a, b) => a + b, 0) / v.length;
  const sd = v => { const a = mean(v); return Math.sqrt(v.reduce((s, x) => s + (x - a) ** 2, 0) / v.length); };
  const skew = v => { const a = mean(v); let p = 0, q = 0; for (const x of v) { p += (x - a) ** 3; q += (x - a) ** 2; } return q ? p / v.length / (q / v.length) ** 1.5 : 0; };

  // ---- reading the file ----
  function cells(line, d) {
    if (!line.includes('"')) return line.split(d);
    const out = []; let s = "", q = false;
    for (const c of line) if (c === '"') q = !q; else if (c === d && !q) { out.push(s); s = ""; } else s += c;
    out.push(s); return out;
  }
  const num = s => { if (s === undefined) return NaN; s = s.trim(); return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? +s : NaN; };
  const DATE = /^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})(?:[T ]+(\d{1,2})(?::?(\d{2}))?(?::?\d{2}(?:\.\d+)?)?\s*([ap]m)?\s*(Z|UTC|GMT|[-+]\d{2}:?\d{2})?)?$/i, PACKED = /^(19|20)\d{6}(\d{4}(\d{2})?)?$/;
  const looksDate = s => { s = (s || "").trim(); return DATE.test(s) || PACKED.test(s) || /^1[0-9]{9}(\d{3})?$/.test(s); };
  /* One date, as milliseconds with no time zone. order says which of the first two numbers is the day. */
  function when(s, clock, order) {
    s = s.trim(); let m, y, mo, d, h = 0, mi = 0, ap = "", zone = "";
    if (PACKED.test(s)) { y = +s.slice(0, 4); mo = +s.slice(4, 6); d = +s.slice(6, 8); h = +(s.slice(8, 10) || 0); mi = +(s.slice(10, 12) || 0); }
    else if (/^1\d{9}(\d{3})?$/.test(s)) return [s.length === 10 ? s * 1000 : +s, "Z"];
    else if ((m = DATE.exec(s))) {
      if (m[1].length === 4) [y, mo, d] = [+m[1], +m[2], +m[3]]; else { [d, mo] = order === "md" ? [+m[2], +m[1]] : [+m[1], +m[2]]; y = +m[3]; if (y < 100) y += y < 50 ? 2000 : 1900; }
      h = +(m[4] || 0); mi = +(m[5] || 0); ap = m[6] || ""; zone = m[7] || "";
    } else return null;
    if (clock) { const c = /^(\d{1,2}):?(\d{2})?(?::\d{2})?\s*([ap]m)?$/i.exec(clock.trim()); if (!c) return null; h = +c[1]; mi = +(c[2] || 0); ap = c[3] || ""; }
    if (/pm/i.test(ap) && h < 12) h += 12; if (/am/i.test(ap) && h === 12) h = 0;
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 24 || mi > 59) return null;
    let t = Date.UTC(y, mo - 1, d, h, mi); if (/^[-+]/.test(zone)) { const z = zone.replace(":", ""); t -= (z[0] === "-" ? -1 : 1) * (+z.slice(1, 3) * 60 + +z.slice(3)) * 6e4; }
    return [t, zone ? "Z" : ""];
  }
  const NAMES = {
    temp: [/temp|^t$|^ta$|^tmp|dry.?bulb|^t2m|^tair|°\s*[cf]/i, /dew|wet|soil|ground|grass|max|min|high|low|thw|wbgt|feel|appar|quality|flag|water|sea|normal|departure|humid|ratio|power|heat|chill|indoor|inside/i],
    dew: [/dew|^td$|^dwpt/i, /quality|flag|depress/i], humidity: [/humid|^rel?h|^hum/i, /quality|flag|absolute|specific|indoor|inside|max|min|high|low/i],
    wind: [/wind.*(sp|m\/s|km|kn|mph|ms)|^ws|^sknt|^wspd|^wind$|^ff$/i, /dir|gust|max|high|quality|flag|chill/i], rain: [/rain|precip|prcp/i, /quality|flag|period|days|type|prob|hours|high|rate|\/\s*h|event|week|month|year/i]
  };
  const cleanUnit = h => (/km\/?h|kph|kmh/i.test(h) ? "kmh" : /knot|\bkn\b|\bkt\b|sknt|kts/i.test(h) ? "kt" : /mph|miles/i.test(h) ? "mph" : /m\/s|_ms\b|\bms\b|mps|metres? per|m s-1/i.test(h) ? "ms" : "");
  const WIND = { ms: 1, kmh: 1 / 3.6, kt: 0.5144, mph: 0.44704 };

  /* Several files from one station, such as one for each month, as one. They need the same headings. */
  function join(texts) {
    const heading = t => { const L = t.slice(0, 60000).split(/\r\n|\n|\r/), i = L.findIndex(l => [",", ";", "\t", "|"].some(d => { const c = cells(l, d); return c.length > 1 && c.some(looksDate); })); return i > 0 ? L[i - 1].trim() : ""; };
    if (texts.length > 1 && new Set(texts.map(t => heading(t.replace(/^\uFEFF/, "")))).size > 1) fail("Those files have different headings. Choose files that were saved from the same station in the same way.");
    return texts.map(t => t.replace(/^\uFEFF/, "")).join("\n");
  }
  function read(text, o = {}) {
    text = text.replace(/^\uFEFF/, "").replace(/℃/g, "°C").replace(/℉/g, "°F"); const lines = text.split(/\r\n|\n|\r/); if (/^PK/.test(text)) fail("That looks like an Excel workbook. In Excel, use Save As and choose CSV, then try again.");
    const notes = [], sample = lines.slice(0, 200).filter(l => l.trim()), D = [",", ";", "\t", "|"].map(d => [d, sample.reduce((s, l) => s + (cells(l, d).length > 1), 0), sample.reduce((s, l) => s + cells(l, d).length, 0)]).sort((a, b) => b[1] - a[1] || b[2] - a[2])[0];
    if (!sample.length) fail("The file is empty."); if (!D[1]) fail("No columns were found. The file needs commas, semicolons or tabs between its columns."); const d = D[0];
    // the header is the last line before the readings start
    let first = -1, ymd = null, head = [];
    for (let i = 0; i < Math.min(lines.length, 300) && first < 0; i++) {
      const c = cells(lines[i], d).map(x => x.trim()); if (c.length < 2) continue;
      if (c.some(looksDate) && c.some((x, k) => !looksDate(x) && Number.isFinite(num(x.replace(",", "."))))) first = i;
      else for (let k = 0; k + 3 < c.length; k++) if (/^(19|20)\d{2}$/.test(c[k]) && num(c[k + 1]) >= 1 && num(c[k + 1]) <= 12 && num(c[k + 2]) >= 1 && num(c[k + 2]) <= 31 && num(c[k + 3]) <= 24) { first = i; break; }
    }
    if (first < 0) fail("No dates were found. Each row needs a date and time, such as 2024-01-31 14:30.");
    for (let i = first - 1; i >= 0; i--) if (lines[i].trim() && !/^\s*#\s*$/.test(lines[i])) { const c = cells(lines[i].replace(/^#\s*/, ""), d).map(x => x.trim()); if (c.length > 1) { head = c; break; } }
    const row = i => { const c = cells(lines[i], d); return c.map(x => x.replace(/^(\s*-?\d+),(\d+\s*)$/, "$1.$2")); }, probe = []; for (let i = first; i < lines.length && probe.length < 400; i++) if (lines[i].trim()) probe.push(row(i));
    const width = probe[0].length, isDate = k => probe.filter(c => looksDate(c[k])).length > probe.length * 0.6; while (head.length < width) head.push("");
    let dateCol = -1, clockCol = -1; const dates = Array.from({ length: width }, (_, k) => k).filter(isDate);
    if (dates.length) { dateCol = dates.find(k => /standard|lst|local/i.test(head[k])) ?? dates.find(k => /date|time|valid/i.test(head[k])) ?? dates[0]; if (!/\d[T ]+\d/.test(probe[0][dateCol].trim()) && !/^\d{10,}$/.test(probe[0][dateCol].trim())) clockCol = Array.from({ length: width }, (_, k) => k).find(k => k !== dateCol && probe.filter(c => /^\s*\d{1,2}:\d{2}/.test(c[k] || "")).length > probe.length * 0.6 || k !== dateCol && /^(time|hour|clock)/i.test(head[k]) && probe.every(c => /^\s*\d{1,4}\s*$/.test(c[k] || "0"))) ?? -1; }
    else {     // year, month, day, hour and minute in columns of their own; the last set is standard time in Bureau of Meteorology files
      for (let k = 0; k + 3 < width; k++) if (probe.every(c => /^\s*(19|20)\d{2}\s*$/.test(c[k] || "")) && probe.every(c => num(c[k + 1]) >= 1 && num(c[k + 1]) <= 12 && num(c[k + 2]) >= 1 && num(c[k + 2]) <= 31 && num(c[k + 3]) >= 0 && num(c[k + 3]) <= 24)) ymd = k;
      if (ymd === null) fail("No dates were found. Each row needs a date and time, such as 2024-01-31 14:30.");
    }
    const minutes = ymd !== null && probe.every(c => num(c[ymd + 4]) >= 0 && num(c[ymd + 4]) < 60) && (probe.some(c => num(c[ymd + 4]) === 30) || /^mi|min/i.test(head[ymd + 4]) || probe.every(c => num(c[ymd + 4]) === 0));
    const used = new Set(ymd !== null ? [0, 1, 2, 3, ...(minutes ? [4] : [])].map(k => ymd + k) : [dateCol, clockCol]), col = {};
    const numeric = k => probe.filter(c => Number.isFinite(num(c[k]))).length > probe.length * 0.2;
    for (const q in NAMES) { const [yes, no] = NAMES[q], hits = head.map((h, k) => k).filter(k => !used.has(k) && yes.test(head[k]) && !no.test(head[k]) && numeric(k)); col[q] = o.columns && o.columns[q] !== undefined ? o.columns[q] : hits.length ? hits.find(k => /^air.?temp|^temp|^t$/i.test(head[k])) ?? hits[0] : -1; if (col[q] >= 0) used.add(col[q]); }
    if (col.temp < 0) { const left = Array.from({ length: width }, (_, k) => k).filter(k => !used.has(k) && numeric(k)); if (left.length === 1) col.temp = left[0]; else fail("No temperature column was found. Give it a heading such as temp_c."); }
    // day first or month first: whichever keeps the rows in order
    let order = "dm"; const slash = ymd === null && probe.some(c => { const m = DATE.exec((c[dateCol] || "").trim()); return m && m[1].length < 4; });
    if (slash) {
      const step = Math.max(1, Math.floor((lines.length - first) / 5000)), test = q => { let back = 0, bad = 0, old = -Infinity; for (let i = first; i < lines.length; i += step) { if (!lines[i].trim()) continue; const t = when(row(i)[dateCol] || "", clockCol >= 0 ? row(i)[clockCol] : "", q); if (!t) bad++; else { if (t[0] < old) back++; old = t[0]; } } return bad * 3 + back; }, a = test("dm"), b = test("md");
      order = b < a ? "md" : "dm"; notes.push(`Dates were read as ${order === "dm" ? "day first" : "month first"}.`);
    }
    const T = [], V = { temp: [], dew: [], humidity: [], wind: [], rain: [] }; let zoned = 0, lost = 0;
    for (let i = first; i < lines.length; i++) {
      if (!lines[i].trim()) continue; const c = row(i); let t;
      if (ymd !== null) { const q = [0, 1, 2, 3, 4].map(k => num(c[ymd + k])); t = Number.isFinite(q[0] + q[1] + q[2] + q[3]) ? [Date.UTC(q[0], q[1] - 1, q[2], q[3], minutes ? q[4] : 0), ""] : null; }
      else { let k = clockCol >= 0 ? (c[clockCol] || "").trim() : ""; if (/^\d{1,4}$/.test(k)) k = k.length > 2 ? k.padStart(4, "0").replace(/(..)$/, ":$1") : k + ":00"; t = when(c[dateCol] || "", k, order); }
      if (!t) { lost++; continue; } if (t[1]) zoned++; T.push(t[0]); for (const q in V) V[q].push(col[q] >= 0 ? num(c[col[q]]) : NaN);
    }
    if (T.length < 1000) fail(`Only ${T.length} readings were found. At least a year of hourly readings is needed.`); if (lost > T.length * 0.02) notes.push(`${lost.toLocaleString("en-AU")} rows had no usable date and were skipped.`);
    // units
    const good = V.temp.filter(Number.isFinite).sort((a, b) => a - b); if (good.length < 1000) fail("Too few temperatures were found in that column."); const at = q => good[Math.floor(q * (good.length - 1))], h = head[col.temp]; let unit = o.unit || (/kelvin|\(k\)|\[k\]/i.test(h) || at(0.02) > 180 ? "K" : /°\s*f|\bf\b|_f$|fahr|tmpf/i.test(h) ? "F" : /°\s*c|\bc\b|_c$|cels/i.test(h) ? "C" : at(0.9) > 55 ? "F" : "C");
    const C = unit === "K" ? v => v - 273.15 : unit === "F" ? v => (v - 32) / 1.8 : v => v; V.temp = V.temp.map(C).map(v => (v > -90 && v < 60 ? v : NaN)); V.dew = V.dew.map(col.dew >= 0 && /°\s*f|\bf\b|_f$|dwpf/i.test(head[col.dew]) ? v => (v - 32) / 1.8 : unit === "K" ? C : unit === "F" && !/°?c\b/i.test(head[col.dew] || "") ? C : v => v).map(v => (v > -90 && v < 40 ? v : NaN));
    if (unit !== "C") notes.push(`Temperatures were converted from ${unit === "F" ? "°F" : "kelvin"}.`);
    V.dew = V.dew.map((v, i) => { if (Number.isFinite(v)) return v; const r = V.humidity[i], t = V.temp[i]; if (!(r > 0 && r <= 101) || !Number.isFinite(t)) return NaN; const a = Math.log(Math.min(r, 100) / 100) + 17.625 * t / (243.04 + t); return 243.04 * a / (17.625 - a); });
    let speed = ""; if (col.wind >= 0) { speed = o.windUnit || cleanUnit(head[col.wind]); if (!speed) { notes.push("The wind column doesn’t say its unit, so wind comes from the nearest place instead."); col.wind = -1; V.wind = V.wind.map(() => NaN); } else V.wind = V.wind.map(v => (v >= 0 ? v * WIND[speed] : NaN)).map(v => (v < 75 ? v : NaN)); }
    if (col.rain >= 0) { const inch = /inch|\bin\b|_in$|p01i/i.test(head[col.rain]); V.rain = V.rain.map(v => (v >= 0 && v < 1000 ? v * (inch ? 25.4 : 1) : NaN)); }
    return { T, V, zoned: zoned > T.length / 2, notes, found: Object.fromEntries(Object.entries(col).filter(x => x[1] >= 0).map(([q, k]) => [q, head[k] || `column ${k + 1}`])), unit, speed };
  }

  /* The warmest time of the usual day, in hours, if offset hours are added to the file's times. */
  function warmest(F, offset) {
    const s = new Float64Array(24), c = new Float64Array(24); F.T.forEach((t, i) => { const v = F.V.temp[i]; if (Number.isFinite(v)) { const h = Math.floor(((t / 36e5 + offset) % 24 + 24) % 24); s[h] += v; c[h]++; } });
    const m = Array.from(s, (v, h) => (c[h] ? v / c[h] : NaN)), have = m.map((v, h) => h).filter(h => Number.isFinite(m[h])); let a = 0, b = 0; const lo = Math.min(...have.map(h => m[h])), hi = Math.max(...have.map(h => m[h])); for (const h of have) { const w = Math.max(0, (m[h] - lo) / (hi - lo || 1) - 0.8); a += w * Math.sin((h + 0.25) * Math.PI / 12); b += w * Math.cos((h + 0.25) * Math.PI / 12); }
    return (Math.atan2(a, b) * 12 / Math.PI + 24) % 24;
  }
  /* Are the times local or UTC? Whichever puts the warmest time nearest to when it should be. zone: local standard time, hours ahead of UTC; due: the usual warmest time by the clock. */
  function clock(F, zone, due, choice) {
    const off = h => Math.abs((h - due + 36) % 24 - 12), local = warmest(F, 0), utc = warmest(F, zone); let use = choice === "utc" || choice === "local" ? choice : F.zoned ? "utc" : off(local) > 1.8 && off(utc) < off(local) - 1.2 ? "utc" : "local"; const at = use === "utc" ? utc : local;
    return { offset: use === "utc" ? zone : 0, use, at, odd: off(at) > 3.5 };
  }

  // ---- half-hourly grid ----
  function smoothRounding(x, known) {      // reports in whole degrees leave stair-steps: find the smoothest curve that still rounds to every reading
    const n = x.length, tenth = Uint8Array.from(x, v => Math.abs(v - Math.round(v)) > 0.01); let a = 0, b = 0; for (let i = 0; i < n; i++) if (known[i]) { a++; b += tenth[i]; } if (b / a > 0.8) return x;
    const y = Float64Array.from(x), room = Float32Array.from(x, (_, i) => (known[i] ? (tenth[i] ? 0.05 : 0.5) : 1)), bend = new Float64Array(n);
    for (let k = 0; k < 300; k++) { for (let i = 1; i < n - 1; i++) bend[i] = y[i - 1] - 2 * y[i] + y[i + 1]; for (let i = 0; i < n; i++) { const g = -2 * bend[i] + (i ? bend[i - 1] : 0) + (i < n - 1 ? bend[i + 1] : 0), v = y[i] - g / 16; y[i] = Math.max(x[i] - room[i], Math.min(x[i] + room[i], v)); } }
    return y;
  }
  /* offset: hours to add to the file's times to reach local standard time */
  function grid(F, offset) {
    let lo = Infinity, hi = -Infinity; for (const t of F.T) { if (t < lo) lo = t; if (t > hi) hi = t; } const start = Math.floor((lo + offset * 36e5) / DAY) * DAY, days = Math.ceil((hi + offset * 36e5 - start + 1) / DAY); if (days > 366 * 130) fail("The dates run over more than 130 years. Check the date column.");
    const n = days * 48, x = new Float64Array(n).fill(NaN), gap = new Float64Array(n).fill(1e9), out = {}, sum = {}, num_ = {}; for (const q of ["dew", "wind", "rain"]) { sum[q] = new Float64Array(n); num_[q] = new Uint16Array(n); }
    const R = F.V.rain, idx = F.T.map((_, i) => i).sort((a, b) => F.T[a] - F.T[b]), wetSeq = idx.map(i => R[i]).filter(Number.isFinite); let up = 0, all = 0, drop = 0; for (let i = 1; i < wetSeq.length; i++) if (wetSeq[i - 1] > 0) { all++; if (wetSeq[i] >= wetSeq[i - 1]) up++; else drop++; } const running = all > 50 && up / all > 0.85; let old = 0;
    for (const i of idx) {
      const t = F.T[i] + offset * 36e5 - start, s = Math.round(t / HALF), e = Math.abs(t - s * HALF); if (s < 0 || s >= n) continue;
      if (Number.isFinite(F.V.temp[i]) && e < gap[s]) { gap[s] = e; x[s] = F.V.temp[i]; } for (const q of ["dew", "wind"]) if (Number.isFinite(F.V[q][i])) { sum[q][s] += F.V[q][i]; num_[q][s]++; }
      if (Number.isFinite(R[i])) { sum.rain[s] += running ? (R[i] >= old ? R[i] - old : R[i]) : R[i]; old = R[i]; num_.rain[s]++; }
    }
    // single wild readings
    const seen = []; for (let i = 0; i < n; i++) if (Number.isFinite(x[i])) seen.push(i); const v = seen.map(i => x[i]); let wild = 0; seen.forEach((s, i) => { if (i < 1 || i > v.length - 2) return; const w = v.slice(Math.max(0, i - 2), i + 3).sort((a, b) => a - b), m = w.length % 2 ? w[w.length >> 1] : (w[w.length / 2] + w[w.length / 2 - 1]) / 2; if (Math.abs(v[i] - m) > 8) { x[s] = NaN; wild++; } });
    const known = Uint8Array.from(x, z => +Number.isFinite(z)), join = (a, most) => { let last = -1; const y = Float64Array.from(a); for (let i = 0; i < n; i++) if (Number.isFinite(a[i])) { const w = i - last - 1; if (last >= 0 && w && w <= most) for (let k = last + 1; k < i; k++) y[k] = a[last] + (a[i] - a[last]) * (k - last) / (i - last); last = i; } return y; };
    const filled = join(x, 1e9), long = join(x, 6), ends = Array.from(filled); let q = ends.findIndex(Number.isFinite); ends.fill(ends[q], 0, q); for (let i = q; i < n; i++) if (!Number.isFinite(ends[i])) ends[i] = ends[i - 1];
    const smooth = smoothRounding(ends, known); for (let i = 0; i < n; i++) if (!Number.isFinite(long[i])) smooth[i] = NaN;
    out.x = smooth; for (const k of ["dew", "wind"]) out[k] = join(Float64Array.from(sum[k], (s, i) => (num_[k][i] ? s / num_[k][i] : NaN)), 7); out.rain = Float64Array.from(sum.rain); out.rained = num_.rain; for (let i = 0; i < n; i++) if (out.dew[i] > out.x[i] + 0.5) out.dew[i] = out.x[i];
    let steps = []; for (let i = 1; i < seen.length && steps.length < 5000; i++) steps.push(seen[i] - seen[i - 1]); steps.sort((a, b) => a - b); const every = steps[steps.length >> 1] / 2; if (every > 3) fail(`Readings are about ${every} hours apart. The page needs one at least every 3 hours.`);
    return Object.assign(out, { start, days, wild, every, running });
  }
  const fold = (v, late) => { const n = v.length, o = new Float64Array(n).fill(NaN); for (let i = 0; i < n; i++) if (i + late >= 0 && i + late < n) o[i] = v[i + late]; return o; };
  const dayOk = (v, t) => { for (let h = t * 48; h < t * 48 + 48; h++) if (!Number.isFinite(v[h])) return false; return true; };

  // ---- the place's numbers ----
  function measure(G, lat, noon, shape) {
    const late = Math.round((noon - 12) * 2), x = fold(G.x, late), days = G.days, mon = [], doy = [], yr = [], ok = []; let count = new Array(12).fill(0);
    for (let t = 0; t < days; t++) { const d = new Date(G.start + t * DAY); mon.push(d.getUTCMonth()); yr.push(d.getUTCFullYear()); doy.push(Math.round((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY) + 1); ok.push(dayOk(x, t)); if (ok[t]) count[mon[t]]++; }
    const total = count.reduce((a, b) => a + b, 0); if (Math.min(...count) < 15) fail(`Only ${Math.min(...count)} full days were found in ${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][count.indexOf(Math.min(...count))]}. The page needs at least 15 days in every month of the year.`);
    const hi = [], lo = [], me = []; for (let t = 0; t < days; t++) { let a = -Infinity, b = Infinity, s = 0; if (ok[t]) for (let h = t * 48; h < t * 48 + 48; h++) { a = Math.max(a, x[h]); b = Math.min(b, x[h]); s += x[h]; } hi.push(ok[t] ? a : NaN); lo.push(ok[t] ? b : NaN); me.push(ok[t] ? s / 48 : NaN); }
    const by = (v, f, pass) => Array.from({ length: 12 }, (_, m) => { const q = []; for (let t = 0; t < v.length; t++) if (mon[t] === m && Number.isFinite(v[t]) && (!pass || pass(t))) q.push(v[t]); return q.length ? f(q) : NaN; }), away = v => { const k = E.knots(by(v, mean)); return v.map((z, t) => { const [i, j, f] = E.blend(doy[t]); return z - k[i] * (1 - f) - k[j] * f; }); };
    const ax = away(hi), an = away(lo), am = away(me), lag = Array.from({ length: 12 }, (_, m) => { const a = [], b = []; for (let t = 1; t < days; t++) if (mon[t] === m && Number.isFinite(am[t] + am[t - 1])) { a.push(am[t]); b.push(am[t - 1]); } if (a.length < 5) return 0.6; const p = mean(a), q = mean(b); return Math.max(0.1, Math.min(0.9, a.reduce((s, v, i) => s + (v - p) * (b[i] - q), 0) / a.length / (sd(a) * sd(b) || 1))); });
    const years = [...new Set(yr)], ym = years.map(y => { const v = am.filter((z, t) => yr[t] === y && Number.isFinite(z)); return v.length > 300 ? mean(v) : NaN; }).filter(Number.isFinite), n = { max: by(hi, mean), min: by(lo, mean), sdmax: by(ax, sd), sdmin: by(an, sd), skmax: by(ax, skew), skmin: by(an, skew), lag, drop: by(ax.map((v, t) => v - ax[t - 1]), skew), lat, noon };
    if (ym.length > 5) { const m = ym.length, a = mean(ym), c = (m - 1) / 2, s = ym.reduce((p, v, i) => p + (i - c) * (v - a), 0) / ym.reduce((p, _, i) => p + (i - c) ** 2, 0); n.yearsd = Math.sqrt(ym.reduce((p, v, i) => p + (v - a - s * (i - c)) ** 2, 0) / (m - 2)); }
    const prof = Array.from({ length: 12 }, () => new Float64Array(48)), whole = new Float64Array(48); for (let t = 0; t < days; t++) if (ok[t]) for (let h = 0; h < 48; h++) { prof[mon[t]][h] += x[t * 48 + h] / count[mon[t]]; whole[h] += x[t * 48 + h] / total; }
    const k = whole.indexOf(Math.max(...whole)), l = whole[(k + 47) % 48], r = whole[(k + 1) % 48]; n.peak = (k + 0.5 * (l - r) / (l - 2 * whole[k] + r)) / 2;
    n.shape = prof.map((p, m) => { const w = Math.max(0.5, n.max[m] - n.min[m]), q = Array.from(p, (v, h) => (v - n.min[m]) / w - shape.mean[h]); return shape.basis.map(b => b.reduce((s, v, h) => s + v * q[h], 0)); });
    const extra = {}, part = q => { const f = fold(G[q], late), a = []; for (let t = 0; t < days; t++) { let c = 0, s = 0; for (let h = t * 48; h < t * 48 + 48; h++) if (Number.isFinite(f[h])) { c++; s += f[h]; } a.push(c >= 36 ? s / c : NaN); } return [f, a]; }, enough = a => Math.min(...by(a, v => v.length).map(v => v || 0)) >= 15;
    const [, dew] = part("dew"); if (enough(dew)) { extra.dew = by(dew, mean); extra.sddew = by(dew, sd); }
    const [wf, wd] = part("wind"); if (enough(wd) && mean(wd.filter(Number.isFinite)) > 0.3) {
      extra.windlow = []; extra.windhigh = []; extra.windk = [];
      for (let m = 0; m < 12; m++) {
        const p = new Float64Array(48), c = new Float64Array(48), v = []; for (let t = 0; t < days; t++) if (mon[t] === m && Number.isFinite(wd[t])) for (let h = 0; h < 48; h++) { const z = wf[t * 48 + h]; if (Number.isFinite(z)) { p[h] += z; c[h]++; } } for (let h = 0; h < 48; h++) p[h] /= c[h] || 1;
        let aa = 0, ab = 0, bb = 0, ay = 0, bY = 0; for (let h = 0; h < 48; h++) { const b = E.BUMP[h], a = 1 - b; aa += a * a; ab += a * b; bb += b * b; ay += a * p[h]; bY += b * p[h]; } const det = aa * bb - ab * ab; extra.windlow.push((ay * bb - bY * ab) / det); extra.windhigh.push((bY * aa - ay * ab) / det);
        for (let t = 0; t < days; t++) if (mon[t] === m && Number.isFinite(wd[t])) for (let h = 0; h < 48; h++) { const z = wf[t * 48 + h]; if (Number.isFinite(z)) v.push(z / Math.max(0.2, p[h])); } extra.windk.push(weibull(v));
      }
    }
    const rain = new Array(days).fill(NaN); for (let t = 0; t < days; t++) { let c = 0, s = 0; for (let h = t * 48; h < t * 48 + 48; h++) { c += G.rained[h] > 0; s += G.rain[h]; } if (c >= Math.min(20, 24 / Math.max(0.5, G.every)) * 0.7) rain[t] = s; } if (enough(rain)) { extra.rain = by(rain, mean).map((v, m) => v * ML[m]); extra.wet = by(rain, v => v.filter(z => z >= 1).length / v.length).map((v, m) => v * ML[m]); }
    const ends = f => Array.from({ length: 12 }, (_, m) => { let b = null; for (let t = 0; t < days; t++) if (mon[t] === m && ok[t]) { const v = f > 0 ? hi[t] : lo[t]; if (b === null || f * v > f * b) b = v; } return +b.toFixed(1); }), hist = extra.windk ? wf.filter(Number.isFinite) : null;
    return { numbers: n, extra, full: total, share: total / days, years: total / 365.25, period: [yr[ok.indexOf(true)], yr[ok.lastIndexOf(true)]], top: [ends(1), ends(-1)], wind: hist, x: G.x, mon };
  }
  function weibull(v) {      // light winds, often reported as calm, count by number only
    const e = [0.45]; for (let q = 0.55; q < 6; q += 0.1) e.push(q); const c = new Float64Array(e.length); for (const z of v) { let i = 0; if (z >= 0.45) i = Math.min(e.length - 1, Math.floor((z - 0.45) / 0.1) + 1); c[i]++; }
    const L = (k, a) => { let s = 0, old = 0; for (let i = 0; i < e.length; i++) { const F = 1 - Math.exp(-((e[i] / a) ** k)); s += c[i] * Math.log(Math.max(F - old, 1e-12)); old = F; } return s; }; let k = 1.8, a = 1.1, sk = 0.6, sa = 0.3, best = L(k, a);
    while (sk > 0.005) { let moved = false; for (const [x, y] of [[sk, 0], [-sk, 0], [0, sa], [0, -sa], [sk, sa], [-sk, -sa]]) { if (k + x < 0.5 || k + x > 6 || a + y < 0.2) continue; const z = L(k + x, a + y); if (z > best) { best = z; k += x; a += y; moved = true; break; } } if (!moved) { sk /= 2; sa /= 2; } } return k;
  }

  // ---- how suddenly it changes: see build/suddenfit.js, which does the same for the airports ----
  const Q = [[0.9, 0.96, 0.985], [0.92, 0.97, 0.99], [0.9, 0.96, 0.985]], PART = [0.5, 0.3, 0.2], GAIN = [1, 0.5, 1];
  function sharp(v, days) {
    const f = [], g = [], w = []; let before = NaN;
    for (let d = 0; d < days; d++) { let top = -99, a = -9, b = -9, c = 0; for (let h = d * 48; h < d * 48 + 48; h++) { if (!Number.isFinite(v[h])) { c++; continue; } if (v[h] > top) top = v[h]; if (h > 2) { const z = v[h] - v[h - 3]; if (z > b) b = z; if (h >= d * 48 + 15 && -z > a) a = -z; } } const ok = c < 5; f.push(ok ? a : NaN); w.push(ok ? b : NaN); g.push(ok ? before - top : NaN); before = ok ? top : NaN; }
    return [f, g, w];
  }
  const around = (v, mon, m) => v.filter((z, t) => Number.isFinite(z) && [(m + 11) % 12, m, (m + 1) % 12].includes(mon[t]));
  function leanings(lib, n, trim, M, start, tell) {
    const real = sharp(M.x, M.mon.length).map((v, q) => Array.from({ length: 12 }, (_, m) => { const w = around(v, M.mon, m).sort((a, b) => a - b); if (w.length < 60) return null; const t = Q[q].map(p => Math.max(0.5, w[Math.floor(p * (w.length - 1))])); return [t, t.map(a => w.filter(z => z >= a - 0.01).length / w.length)]; }));
    const YEARS = 12, mon = []; for (let d = 0; d < 366 * YEARS; d++) mon.push(new Date(Date.UTC(2001, 0, 1) + d * DAY).getUTCMonth()); const r = E.prepare(lib, n, null, { max: trim.max, min: trim.min, wet: null }); n.sudden = [0, 1, 2].map(q => (start[q] || new Array(12).fill(0)).slice()); const keep = [0, 1, 2].map(() => new Array(12).fill(0)), trust = Math.min(1, M.years / 4);
    for (let k = 0; k < 4; k++) {
      const s = E.simulate(r, { year: 2001, years: YEARS, seed: 100 + k }), made = sharp(s.values, s.days);
      n.sudden = n.sudden.map((v, q) => v.map((a, m) => { if (!real[q][m]) return a; const w = around(made[q], mon, m), [t, p] = real[q][m], L = PART.reduce((z, c, l) => z + c * (w.filter(y => y >= t[l] - 0.01).length + 0.5) / (p[l] * w.length + 0.5), 0); return Math.max(-2, Math.min(2, a - 0.7 * Math.log(L) / GAIN[q])); }));
      if (k > 1) keep.forEach((v, q) => v.forEach((_, m) => (v[m] += n.sudden[q][m] / 2))); tell && tell(0.3 + 0.12 * (k + 1));
    }
    return keep.map((v, q) => v.map((a, m) => +(a * trust + ((start[q] || [])[m] || 0) * (1 - trust)).toFixed(2)));
  }

  /* base: the nearest place's file. borrow(numbers): fetches the lenders' days. */
  async function build(M, base, lenders, borrow, tell) {
    const n = JSON.parse(JSON.stringify(base.numbers)), old = base.numbers, w = M.years / (M.years + 1.5), r3 = v => (Array.isArray(v) ? v.map(r3) : +(+v).toFixed(3)); delete n.near; delete n.tail;
    for (const k in M.numbers) n[k] = ["skmax", "skmin", "drop", "lag"].includes(k) ? M.numbers[k].map((v, m) => w * v + (1 - w) * old[k][m]) : M.numbers[k]; const got = Object.assign({}, M.extra), notes = [];
    if (got.rain) { const a = got.rain.reduce((s, v) => s + v, 0), b = old.rain.reduce((s, v) => s + v, 0); if (a > 2.5 * b + 100 || a < b / 2.5 - 100) { notes.push(`The file’s rain adds up to ${Math.round(a)} mm a year, but ${Math.round(b)} mm falls at the nearest place. It may be a running total or another unit, so the nearest place’s rain is used instead.`); delete got.rain; delete got.wet; } }
    Object.assign(n, got); if (!got.dew) { const shift = m => (M.numbers.min[m] - old.min[m]); n.dew = old.dew.map((v, m) => v + shift(m)); }
    if (got.windlow && n.peaks) { const f = (mean(got.windlow) + mean(got.windhigh)) / (mean(old.windlow) + mean(old.windhigh)); for (const k of ["wind", "gust"]) n.peaks[k] = [n.peaks[k][0].map(v => v * f), n.peaks[k][1]]; }
    const L = { months: lenders.months.map(([id, ...f]) => ({ key: id.slice(0, id.lastIndexOf("-")), m: +id.slice(id.lastIndexOf("-") + 1) - 1, id, f })), sd: lenders.sd }; n.near = Array.from({ length: 12 }, (_, m) => { const q = E.search(L, n, m, M.not || (() => false)); return q.near.map((x, i) => [x.s.id, +(q.w[i] / q.total).toFixed(3)]); }); for (const k in n) if (k !== "near") n[k] = r3deep(n[k]);
    tell && tell(0.1); const lib = await borrow(n); tell && tell(0.3); n.sudden = leanings(lib, n, base.trim, M, old.sudden || [], tell);
    // rare heat and cold: how far this model reaches at this place, bent by what long records show at the nearest one
    const wetless = Object.assign({}, n); delete wetless.rain; const first = E.prepare(lib, wetless, null, null, 20), run = E.simulate(first, { year: 2001, years: 30, seed: 5 }), top = [], low = [], H = [], C = []; for (let d = 0; d < run.days; d++) { let a = -99, b = 99; for (let h = d * 48; h < d * 48 + 48; h++) { const v = run.values[h]; if (v > a) a = v; if (v < b) b = v; } H.push(a); C.push(-b); const y = new Date(Date.UTC(2001, 0, 1) + d * DAY).getUTCFullYear() - 2001; top[y] = Math.max(top[y] ?? -99, a); low[y] = Math.max(low[y] ?? -99, -b); }
    if (old.tail) { const mark = (v, t, q) => { if (!q) return q; v.sort((a, b) => a - b); t.sort((a, b) => a - b); const u = v[Math.floor(0.95 * (v.length - 1))], a = Math.max(0.3, mean(t) - u), b = Math.max(a + 0.3, t[Math.floor(0.95 * (t.length - 1))] - u); return [u, a, b, q[3], q[4]].map(z => +z.toFixed(3)); }; n.tail = { hot: mark(H, top, old.tail.hot), cold: mark(C, low, old.tail.cold) }; }
    tell && tell(0.88); const z = E.prepare(lib, n, null, null, 30); tell && tell(1);
    return { numbers: n, trim: { max: r3(z.trimMax), min: r3(z.trimMin), wet: z.wet }, got: Object.keys(M.extra).filter(k => got[k]), notes };
  }
  const r3deep = v => (Array.isArray(v) ? v.map(r3deep) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, r3deep(x)])) : typeof v === "number" ? +v.toFixed(3) : v);
  // ---- a place from monthly temperatures alone ----
  /* Which places to borrow the rest from: close by, with a similar year. One degree of difference counts like 200 km. Tested at 488 airports: see MODEL.md.
   * want: {lat, lon, max, min}; places: [{key, lat, lon, max, min, cover}]. Returns the best four with shares. */
  /* Plain clues: 0, 1 or 2 for the lowest, middle or highest third of the world's places. CUTS are the marks between the thirds:
   * average wind in m/s, how much it rises from its calmest to its windiest hour, and the leaning towards sudden cool changes. */
  const CUTS = { wind: [3.11, 4.05], breeze: [1.43, 1.87], sudden: [-0.31, 0.19] };
  const third = (k, v) => (v < CUTS[k][0] ? 0 : v < CUTS[k][1] ? 1 : 2), clueOf = n => ({ wind: third("wind", (mean(n.windlow) + mean(n.windhigh)) / 2), breeze: third("breeze", mean(n.windhigh) - mean(n.windlow)), sudden: third("sudden", n.sudden ? mean(n.sudden[0]) : 0) });
  /* Moves a value into the third that was picked, then halfway to the middle of that third. */
  const MIDS = { wind: [2.48, 3.56, 4.85], breeze: [1.01, 1.64, 2.4], sudden: [-0.78, -0.06, 0.56] }, into = (k, v, t) => (Math.max(t > 0 ? CUTS[k][t - 1] : -99, Math.min(t < 2 ? CUTS[k][t] : 99, v)) + MIDS[k][t]) / 2;
  function helpers(want, places, count = 4) {
    const q = Math.PI / 180, far = p => 6371 * Math.acos(Math.min(1, Math.sin(want.lat * q) * Math.sin(p.lat * q) + Math.cos(want.lat * q) * Math.cos(p.lat * q) * Math.cos((want.lon - p.lon) * q)));
    const list = places.filter(p => Math.abs(want.lat) < 15 || want.lat * p.lat > 0).map(p => { let e = 0; for (let m = 0; m < 12; m++) e += ((p.max[m] - want.max[m]) ** 2 + (p.min[m] - want.min[m]) ** 2) / 24; const km = far(p), gap = Math.sqrt(e); let odd = 0; if (p.clue) for (const k in want.clue || {}) odd += Math.abs(p.clue[k] - want.clue[k]); return { key: p.key, km, gap, score: gap + km / 200 + 3 * (1 - (p.cover ?? 1)) + 0.3 * odd }; }).sort((a, b) => a.score - b.score).slice(0, count);
    const all = list.reduce((t, p) => t + 1 / (p.score + 0.3), 0); list.forEach(p => { p.share = 1 / (p.score + 0.3) / all; }); return list;
  }
  /* With only monthly averages, the gap between day and night is borrowed too. Fills in want.max and want.min. */
  function fromMeans(want, places) {
    const mid = p => p.max.map((v, m) => (v + p.min[m]) / 2), list = helpers({ ...want, max: want.mean, min: want.mean }, places.map(p => ({ ...p, max: mid(p), min: mid(p) }))), at = new Map(places.map(p => [p.key, p]));
    const half = want.mean.map((_, m) => list.reduce((t, h) => t + h.share * (at.get(h.key).max[m] - at.get(h.key).min[m]) / 2, 0)); want.max = want.mean.map((v, m) => v + half[m]); want.min = want.mean.map((v, m) => v - half[m]); return list;
  }
  /* The numbers in typed or pasted text, such as "30.0, 29.8" or "Jan 30.0° Feb 29,8°". */
  const typed = t => (String(t).replace(/[−–](?=\d)/g, "-").replace(/(^|[^\d])(\d+),(\d)(?!\d)(?=\s|;|$|°)/g, "$1$2.$3").match(/(?<![\d.])-?\d+(?:\.\d+)?/g) || []).map(Number);
  /* Mixes the helpers' numbers, puts the typed months in, and does the practice run. files: the helpers' files, in the same order. */
  async function fromMonths(want, helpers, files, lenders, borrow, tell) {
    const mix = get => { const v = files.map(get); const go = a => (Array.isArray(a[0]) ? a[0].map((_, i) => go(a.map(x => x[i]))) : a[0] && typeof a[0] === "object" ? Object.fromEntries(Object.keys(a[0]).map(k => [k, go(a.map(x => x[k]))])) : a.reduce((t, x, i) => t + x * helpers[i].share, 0)); return go(v); }, r3 = v => (Array.isArray(v) ? v.map(r3) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, r3(x)])) : +(+v).toFixed(3)), n = {}, first = files[0].numbers;
    for (const k in first) if (!["near", "tail", "lat", "dew", "noon", "max", "min"].includes(k)) { const has = files.filter(f => f.numbers[k] !== undefined && f.numbers[k] !== null); if (has.length === files.length) n[k] = mix(f => f.numbers[k]); else if (has.length) n[k] = JSON.parse(JSON.stringify(has[0].numbers[k])); }
    n.max = want.max.map((v, m) => Math.max(v, want.min[m] + 1)); n.min = want.min.slice(); n.lat = want.lat; n.noon = first.noon + (files[0].lon - want.lon) / 15; n.dew = mix(f => f.numbers.dew.map((v, m) => v - f.numbers.min[m])).map((v, m) => v + n.min[m]); if (want.rain) { const old = n.rain; n.rain = want.rain.slice(); n.wet = n.wet.map((v, m) => Math.min(30, v * Math.sqrt(Math.max(0.05, Math.min(9, want.rain[m] / Math.max(1, old[m])))))); }
    const c = want.clue || {};
    if (c.breeze !== undefined) { const is = mean(n.windhigh) - mean(n.windlow), by = (into("breeze", is, c.breeze) - is) / 2; n.windhigh = n.windhigh.map(v => v + by); n.windlow = n.windlow.map(v => Math.max(0.3, v - by)); }
    if (c.wind !== undefined) { const is = (mean(n.windlow) + mean(n.windhigh)) / 2, by = into("wind", is, c.wind) / is; n.windlow = n.windlow.map(v => v * by); n.windhigh = n.windhigh.map(v => v * by); if (n.peaks) for (const k of ["wind", "gust"]) n.peaks[k][0] = n.peaks[k][0].map(v => v * by); }
    if (c.sudden !== undefined && n.sudden) { const is = mean(n.sudden[0]), by = into("sudden", is, c.sudden) - is; n.sudden[0] = n.sudden[0].map(v => v + by); }
    const L = { months: lenders.months.map(([id, ...f]) => ({ key: id.slice(0, id.lastIndexOf("-")), m: +id.slice(id.lastIndexOf("-") + 1) - 1, id, f })), sd: lenders.sd }; n.near = Array.from({ length: 12 }, (_, m) => { const q = E.search(L, n, m, want.not || (() => false)); return q.near.map((x, i) => [x.s.id, +(q.w[i] / q.total).toFixed(3)]); }); for (const k in n) if (k !== "near") n[k] = r3(n[k]);
    tell && tell(0.1); const lib = await borrow(n); tell && tell(0.5); const loud = files.every(f => f.trim && f.trim.loud) ? r3(mix(f => f.trim.loud)) : undefined, z = E.prepare(lib, n, null, null, 30), trim = { max: r3(z.trimMax), min: r3(z.trimMin), wet: z.wet }; if (loud) trim.loud = loud; tell && tell(0.7);
    // rare heat and cold: how far this place's own practice run reaches, bent by what long records show at the helpers
    if (files.every(f => f.numbers.tail && f.numbers.tail.hot && f.numbers.tail.cold)) {
      const run = E.simulate(Object.assign(E.prepare(lib, n, null, trim), { wet: null }), { year: 2001, years: 30, seed: 5 }), top = [], low = [], H = [], C = []; for (let d = 0; d < run.days; d++) { let a = -99, b = 99; for (let h = d * 48; h < d * 48 + 48; h++) { const v = run.values[h]; if (v > a) a = v; if (v < b) b = v; } H.push(a); C.push(-b); const y = new Date(Date.UTC(2001, 0, 1) + d * DAY).getUTCFullYear() - 2001; top[y] = Math.max(top[y] ?? -99, a); low[y] = Math.max(low[y] ?? -99, -b); }
      const mark = (v, t, k) => { v.sort((a, b) => a - b); t.sort((a, b) => a - b); const u = v[Math.floor(0.95 * (v.length - 1))], a = Math.max(0.3, mean(t) - u), b = Math.max(a + 0.3, t[Math.floor(0.95 * (t.length - 1))] - u); return r3([u, a, b, mix(f => f.numbers.tail[k][3]), mix(f => f.numbers.tail[k][4])]); }; n.tail = { hot: mark(H, top, "hot"), cold: mark(C, low, "cold") };
      // a typed record is taken as the once-in-20-years extreme
      const pin = (t, v) => { const f = Math.max(0.4, Math.min(2.5, (v - t[0]) / t[2])); t[3] *= Math.sqrt(f / t[4]); t[4] = f; }; if (Number.isFinite(want.hottest)) pin(n.tail.hot, want.hottest); if (Number.isFinite(want.coldest)) pin(n.tail.cold, -want.coldest); n.tail = { hot: r3(n.tail.hot), cold: r3(n.tail.cold) };
    }
    if (want.hotdays && n.tail) matchHotDays(n, trim, lib, want.hotdays, Number.isFinite(want.hottest)); tell && tell(1); return { numbers: n, trim };
  }
  /* A typed count of hot days, {over, days}. Stretches or shrinks the warm side of the year until that many days a year pass the mark,
   * then lowers or raises every day of each month a little, so the monthly averages stay as typed. A count of more than about 40 days says
   * little about the very hottest ones, so those then stay where the helpers put them. */
  function matchHotDays(n, trim, lib, { over, days }, pinned) {
    const run = E.simulate(Object.assign(E.prepare(lib, Object.assign({}, n, { tail: undefined }), null, trim), { wet: null }), { year: 2001, years: 30, seed: 5 }), H = [], M = [], Y = []; for (let d = 0; d < run.days; d++) { let a = -99; for (let h = d * 48; h < d * 48 + 48; h++) if (run.values[h] > a) a = run.values[h]; const t = new Date(Date.UTC(2001, 0, 1) + d * DAY); H.push(a); M.push(t.getUTCMonth()); Y.push(t.getUTCFullYear() - 2001); }
    const bend = (v, [u, a, b, fa, fb]) => { const e = v - u; return e <= 0 ? v : u + e * (e < a ? 1 + (fa - 1) * e / a : fa + (fb - fa) * Math.min(1, (e - a) / (b - a))); }, old = n.tail.hot.slice(), want = Math.max(0.3, days), at = (v, d) => { const s = v.slice().sort((a, b) => b - a); return s[Math.min(s.length - 1, Math.round(d * 30))]; }, monthly = v => { const t = Array(12).fill(0), k = Array(12).fill(0); v.forEach((x, i) => { t[M[i]] += x; k[M[i]]++; }); return t.map((x, m) => x / k[m]); };
    const now = H.map(v => bend(v, old)); if (days < 0.3 && at(now, 0.3) <= over) return; const aim = monthly(now), shift = Array(12).fill(0); let tail = old;
    for (let round = 0; round < 12; round++) {
      const raw = H.map((v, i) => v + shift[M[i]]), x = at(raw, want), top = []; raw.forEach((v, i) => (top[Y[i]] = Math.max(top[Y[i]] ?? -99, v))); top.sort((a, b) => a - b); const rare = top[Math.floor(0.95 * (top.length - 1))];
      // the stretch starts well below the mark, so the count can move without a jump
      const u = at(raw, Math.min(270, 4 * want + 25)), a = Math.max(0.5, x - u), fa = Math.max(0.6, Math.min(2.5, (over - u) / a)), b = Math.max(a + 0.5, rare - u);
      let end = pinned ? bend(rare, old) : over + (rare - x) * Math.sqrt(fa) * Math.max(0.5, Math.min(1.5, (bend(rare, old) - bend(x, old)) / Math.max(0.5, rare - x))); const far = Math.max(0, Math.min(1, (80 - want) / 40)); end = Math.max(over + 0.3, far * end + (1 - far) * bend(rare, old)); tail = [u, a, b, fa, Math.max(0.4, Math.min(3, (end - u) / b))];
      const got = monthly(raw.map(v => bend(v, tail))); for (let m = 0; m < 12; m++) shift[m] += (aim[m] - got[m]) * 0.9;
    }
    n.tail.hot = tail.map(v => +v.toFixed(3)); trim.max = trim.max.map((v, m) => +(v + shift[m]).toFixed(3));
  }
  const api = { join, read, clock, grid, measure, build, clueOf, helpers, fromMeans, typed, fromMonths }; if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Station = api;
})(typeof self !== "undefined" ? self : this);
