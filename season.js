/* The season-ahead report: what the next three months may bring at one place, how sure that is, where it comes from, and its limits.
 * worker.js simulates the season in three climates (1991 to 2020, today, and the season ahead). This file adds NOAA's forecasts run by run (data/season/, build/season_data.py) and the place's own
 * records (data/past/), and turns them into one list of pages: words, tables and charts. seasondraw.js draws that list twice: on the page and as a PDF.
 * Official outlooks are typed into data/official.json from the forecasters' own pages. How well chances like these did in 2019 to 2026 comes from build/season_check.py. */
(function (root) {
  "use strict";
  const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const mean = v => v.reduce((a, b) => a + b, 0) / v.length, spread = v => { const m = mean(v); return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)); };
  const at = (v, p) => { const s = Array.from(v).sort((a, b) => a - b), q = p * (s.length - 1), i = Math.floor(q); return s[i] + (q - i) * ((s[i + 1] ?? s[i]) - s[i]); };
  /* The share of a bell curve below z (Abramowitz and Stegun 26.2.17). */
  const below = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), p = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - p : p; };
  const minus = s => String(s).replace("-", "−"), whole = v => minus(Math.round(v) || 0), near = v => Math.round(v / 5) * 5;
  /* The chance that a season of climate b beats the average season of climate a. Both were made with the same run of weather, so the gap between them is steady. */
  const chance = (a, b) => { const s = spread(a) || 1e-6; return Math.max(0.05, Math.min(0.95, below((mean(b) - mean(a)) / s))); };
  const odds = p => { const n = near(p * 100); return n >= 95 ? "more than 90%" : n <= 5 ? "less than 10%" : `about ${n}%`; };

  /* Made-up seasons differ in rain only 0.77 times as much as real ones do (152 long records, build/season_spread.py), so their totals are spread out by 1.3 around the middle. Temperature needs no such fix (1.03). */
  const widen = c => { const v = c.rain.map(Math.cbrt), m = mean(v); return Object.assign({}, c, { rain: v.map(x => Math.max(0, m + 1.3 * (x - m)) ** 3) }); };

  /* A chance and its opposite in words, for the bars. The far ends are capped, so they are not given as exact numbers. */
  const pair = p => { const n = near(p * 100); return n >= 95 ? ["over 90%", "under 10%"] : n <= 5 ? ["under 10%", "over 90%"] : [`${n}%`, `${100 - n}%`]; };

  /* Which official statements cover this place. */
  function covers(o, c) { return (!o.in || o.in.includes(c.country)) && !(o.not || []).includes(c.state) && (o.south === undefined || c.lat >= o.south) && (o.north === undefined || c.lat < o.north); }

  // ---- what the report is made from ----
  let meta = null, maps = null, index = null; const files = {};
  const need = async (u, kind) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r[kind](); };
  /* NOAA's runs for one place. The layout of the file is described in build/season_data.py. */
  function unpack(buf, k) {
    const at0 = k * meta.size, I = new Int8Array(buf, at0, meta.size), U = new Uint8Array(buf, at0, meta.size), V = new DataView(buf, at0), runs = Array.from({ length: 40 }, (_, r) => ({ t: Array.from({ length: 9 }, (_, m) => I[r * 9 + m] / 10), p: Array.from({ length: 9 }, (_, m) => U[360 + r * 9 + m] / 50) }));
    const more = n => Array.from({ length: 9 }, (_, y) => V.getInt16(736 + 2 * (n * 9 + y), true) / 10);
    return { runs, pastT: Array.from({ length: 8 }, (_, y) => I[720 + y] / 10), pastP: Array.from({ length: 8 }, (_, y) => U[728 + y] / 50), sun: more(0), soil: more(1), moist: more(2), euT: Array.from(I.subarray(790, 841), v => v / 10), euP: Array.from(U.subarray(841, 892), v => v / 50) };
  }
  /* One station's daily record, as seasons: average temperature, highest, lowest and rain for each year. The file format is past.js's. */
  async function seasons(id, months) {
    const r = await fetch(`data/past/${id}.gz`); if (!r.ok) throw new Error(id);
    const b = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(), V = new DataView(b), d0 = V.getInt32(0, true), n = V.getInt32(4, true), B = new Uint8Array(b, 12), mask = B.subarray(0, n), plane = (k, run) => { const a = B.subarray(n * (1 + 2 * k)), out = new Int32Array(n); let s = 0; for (let i = 0; i < n; i++) { const u = a[i] + 256 * a[n + i]; if (run) { s += u & 1 ? -(u + 1) / 2 : u / 2; out[i] = s; } else out[i] = u; } return out; };
    const hi = plane(0, true), range = plane(1, false), rain = plane(2, false), Y = {};
    for (let i = Math.max(0, -7305 - d0); i < n; i++) {   // from 1950
      const d = new Date((d0 + i) * 864e5); if (!months.includes(d.getUTCMonth())) continue; const o = (Y[d.getUTCFullYear()] ||= { n: 0, by: [0, 0, 0], t: 0, top: -99, low: 99, w: 0, rain: 0, c: { d30: 0, d35: 0, d40: 0, warm20: 0, warm25: 0, frost2: 0, frost0: 0, soak10: 0, wet: 0 } });
      if (mask[i] & 1) { const h = hi[i] / 10, l = (hi[i] - range[i] / 2) / 10; o.n++; o.by[months.indexOf(d.getUTCMonth())]++; o.t += (h + l) / 2; if (h > o.top) o.top = h; if (l < o.low) o.low = l; for (const v of [30, 35, 40]) if (h >= v) o.c["d" + v]++; if (l >= 20) o.c.warm20++; if (l >= 25) o.c.warm25++; if (l <= 2) o.c.frost2++; if (l <= 0) o.c.frost0++; } if (mask[i] & 2) { o.w++; o.rain += rain[i] / 10; if (rain[i] >= 100) o.c.soak10++; if (rain[i] >= 10) o.c.wet++; }
    }
    return Object.entries(Y).map(([y, o]) => ({ y: +y, t: o.n >= 55 && Math.min(...o.by) >= 14 ? o.t / o.n : null, top: o.n >= 78 ? o.top : null, low: o.n >= 78 ? o.low : null, rain: o.w >= 78 ? o.rain / o.w * 90 : null, count: Object.fromEntries(Object.entries(o.c).map(([k, v]) => { const n = /soak|wet/.test(k) ? o.w : o.n; return [k, n >= 78 ? v / n * 90 : null]; })) })).filter(o => o.t !== null || o.rain !== null);
  }
  /* Everything beyond the simulation. A part that will not load is left out of the report, not guessed. */
  async function load(city, months, version, nearest) {   // nearest: the closest listed place, for one that is not on the list
    meta ||= await need(`data/season/meta.json?v=${version}`, "json"); maps ||= new Int8Array(await need(`data/season/maps.bin?v=${version}`, "arrayBuffer"));
    let k = meta.keys.indexOf(city.key); const borrowed = k < 0; if (borrowed) k = meta.keys.indexOf(nearest);
    const f = k >> 6, buf = k < 0 ? null : (files[f] ||= await need(`data/season/p${f}.bin?v=${version}`, "arrayBuffer")), out = { meta, maps, mine: buf && unpack(buf, k & 63), borrowed, real: null };
    try {
      index ||= await need(`data/past.json?v=${version}`, "json"); let best = null;
      for (const [id, km] of (index.places[city.key] || []).filter(p => p[1] <= 40)) { const v = await seasons(id, months), t = v.filter(o => o.t !== null), n = t.length + 4 * t.filter(o => o.y >= 2018).length; if (t.length >= 20 && (!best || n > best.n)) best = { n, id, km, years: v, name: index.stations[id][0].replace(/ Amo$/, "") || "the airport weather station" }; }   // long records win, and so do ones that reach today
      out.real = best;
    } catch (e) { out.real = null; }
    return out;
  }

  // ---- how sure: chances with their own error bands ----
  /* The chance of beating the 1991-2020 average, tried 600 times with the warming, the lean and the usual spread each nudged by as much as they could fairly be wrong: a quarter, a half (plus 0.1 deg C) and a tenth. Gives the middle 8 in 10. */
  function chanceBand(past, usual, next, stray) {
    const grown = mean(usual) - mean(past), lean = mean(next) - mean(usual), s = spread(past) || 1e-6; let q = 4321; const u = () => (q = (q * 16807) % 2147483647) / 2147483647, z = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
    const v = Array.from({ length: 600 }, () => below((grown * (1 + z() / 4) + lean * (1 + z() / 2) + stray * z()) / (s * Math.max(0.6, 1 + z() / 10)))); return [at(v, 0.1), at(v, 0.9)];
  }
  const between = ([a, b], p) => { const lo = Math.min(near(a * 100), near(p * 100)), hi = Math.max(near(b * 100), near(p * 100)), end = v => (v >= 95 ? "over 90%" : v <= 5 ? "under 10%" : v + "%"); return end(lo) === end(hi) ? end(lo) : `${lo <= 5 ? "under 10%" : lo + "%"} to ${end(hi)}`; };
  const STRONG = [1958, 1966, 1973, 1983, 1988, 1992, 1998, 2016, 2024];   // years after a strong El Nino began (NOAA's Oceanic Nino Index at 1.5 or more)

  /* m: the worker's answer. x: what load() gave. lean: how far each month of the year leans, deg C and share of rain. */
  function report(city, name, m, x, official, lean, today) {
    const [past, usual, next] = m.climates.map(widen), M = official.months, span = `${LONG[M[0]]} to ${LONG[M[2]]} ${official.year}`, temp = c => c.hi.map((v, i) => (v + c.lo[i]) / 2), root3 = v => v.map(Math.cbrt), T0 = temp(past), T1 = temp(usual), T2 = temp(next);
    const tropic = Math.abs(city.lat) <= 23.5, warm = chance(T0, T2), extra = chance(T1, T2), dryTime = mean(usual.rain) < 15, wet = dryTime ? null : chance(root3(past.rain), root3(next.rain)), warmBand = chanceBand(T0, T1, T2, 0.1), wetBand = dryTime ? null : chanceBand(root3(past.rain), root3(usual.rain), root3(next.rain), 0.1 * spread(root3(past.rain)));
    const cold = mean(usual.hi) < 13, mine = x.mine, real = x.real, meta = x.meta, short = M.map(k => LONG[k].slice(0, 3)), deg = v => minus((+v).toFixed(1)) + " °C", C0 = v => minus(Math.round(v)) + " °C";
    const lead = warm >= 0.575 ? `${name} is ${warm >= 0.775 ? "very likely" : "more likely than not"} to have a warmer season than its 1991–2020 average.` : warm <= 0.425 ? `${name} is more likely than not to have a cooler season than its 1991–2020 average.` : `${name} has roughly even chances of a warmer or cooler season than its 1991–2020 average.`;
    const rainy = dryTime ? "Rain is rare there at this time of year, so there is no rain outlook." : wet >= 0.575 ? "Rain leans wetter than usual." : wet <= 0.425 ? "Rain leans drier than usual." : "Rain could go either way.";
    const issued = new Date(official.read).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), age = Math.floor((today - Date.parse(official.read)) / 864e5);

    // the forecast runs here
    const three = f => mine.runs.map(r => (f(r, 0) + f(r, 1) + f(r, 2)) / 3), runT = mine && three((r, k) => r.t[k]), runP = mine && three((r, k) => r.p[k]), hot40 = mine && runT.filter(v => v > 0).length, wet40 = mine && runP.filter(v => v > 1).length, hotE = mine && mine.euT.filter(v => v > 0).length, wetE = mine && mine.euP.filter(v => v > 1).length, hotAll = hot40 + hotE, wetAll = wet40 + wetE, split = (hot40 >= 20) !== (hotE >= 25.5);
    const rank = v => v.slice().sort((a, b) => b - a).indexOf(v[8]) + 1, DIAL = mine && !cold ? [["Sunshine", mine.sun, "sunniest", "dullest"], ["Water in the soil", mine.soil, "wettest", "driest"], ["Moisture in the air", mine.moist, "most humid", "driest"]] : mine ? [["Sunshine", mine.sun, "sunniest", "dullest"], ["Moisture in the air", mine.moist, "most humid", "driest"]] : [];
    if (mine && !dryTime) DIAL.unshift(["Rain", mine.pastP.map(v => (v - 1) * 100).concat((mean(runP) - 1) * 100), "wettest", "driest"]);
    // the most extreme day: hot, or cold where the season is winter
    const key = cold ? "low" : "top", E = c => c[key], sign = cold ? -1 : 1, day = m.daily, len = day.len, NN = usual.hi.length, over = (c, v) => mean(E(c).map(t => below(sign * (t - v) / 0.6))), mid = Math.round(at(E(next), 0.5)), steps = Array.from({ length: 7 }, (_, i) => mid + sign * (i - 2)).map(v => { const p = over(next, v), q = over(usual, v), slope = Math.abs(over(next, v - 0.4) - over(next, v + 0.4)) / 2, e = 1.28 * Math.hypot(Math.sqrt(p * (1 - p) / NN), slope); return { v, p, q, lo: Math.max(0, p - e), hi: Math.min(1, p + e) }; });
    const weeks = new Array(13).fill(0); for (const c of day.sets) for (let y = 0; y < NN; y++) { let b = 0, v = cold ? 999 : -999; for (let d = 0; d < len; d++) { const t = (cold ? c.lo : c.hi)[y * len + d]; if (sign * t > sign * v) { v = t; b = d; } } weeks[Math.min(12, Math.floor(b / 7))]++; } weeks.forEach((v, i) => (weeks[i] = v / (2 * NN) / ((i === 12 ? len - 84 : 7) / 7)));
    const wk = weeks.indexOf(Math.max(...weeks)), dateOf = d => { const t = new Date(Date.UTC(official.year, M[0], 1 + d)); return `${t.getUTCDate()} ${LONG[t.getUTCMonth()]}`; };
    // day by day, smoothed over nine days, with one ordinary season left as it was made
    const fan = (a, p) => Array.from({ length: len }, (_, d) => { const v = []; for (let q = Math.max(0, d - 4); q <= Math.min(len - 1, d + 4); q++) for (let y = 0; y < NN; y++) v.push(a[y * len + q]); return at(v, p); });
    const [, S] = day.sets, F = { hi: [0.1, 0.5, 0.9].map(p => fan(S.hi, p)), lo: [0.1, 0.5, 0.9].map(p => fan(S.lo, p)), uhi: fan(day.sets[0].hi, 0.5), ulo: fan(day.sets[0].lo, 0.5) };
    const plain = T2.map((v, i) => [Math.abs(v - mean(T2)), i]).sort((a, b) => a[0] - b[0])[0][1], one = { hi: Array.from(S.hi.subarray(plain * len, (plain + 1) * len)), lo: Array.from(S.lo.subarray(plain * len, (plain + 1) * len)) };
    const pile = (c, tot, raw) => Array.from({ length: NN }, (_, y) => { const k = tot[y] / Math.max(raw[y], 0.1); let s = 0; return Array.from({ length: len }, (_, d) => (s += c.rain[y * len + d] * k)); }), G = pile(S, next.rain, m.climates[2].rain), g = pile(day.sets[0], usual.rain, m.climates[1].rain), across = (L, p) => Array.from({ length: len }, (_, d) => at(L.map(r => r[d]), p)), order = G.map((r, i) => [r[len - 1], i]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
    const R = { p10: across(G, 0.1), p25: across(G, 0.25), p50: across(G, 0.5), p75: across(G, 0.75), p90: across(G, 0.9), usual: across(g, 0.5), some: [0.2, 0.5, 0.8].map(p => G[order[Math.floor(p * NN)]]) };

    // the real record: every season since 1950, against 1991-2020 (or all of it, if that stretch is thin)
    let H = null;
    if (real) {
      const ok = real.years.filter(o => o.t !== null && o.y < official.year), b = ok.filter(o => o.y >= 1991 && o.y <= 2020), whole30 = b.length >= 20, base = mean((whole30 ? b : ok).map(o => o.t)), pts = ok.map(o => ({ y: o.y, v: o.t - base })), top = pts.reduce((a, o) => (o.v > a.v ? o : a)), shift = whole30 ? 0 : mean(ok.map(o => o.y)) < 1985 ? 0.3 : 0, warmed = mean(T1) - mean(T0) + shift, lately = ok.filter(o => o.y >= official.year - 10).map(o => o.t - base), g50 = (lately.length >= 7 ? (warmed + mean(lately)) / 2 : warmed) + mean(T2) - mean(T1), gs = Math.hypot(spread(T2), 0.5 * (mean(T2) - mean(T1)), 0.1, 0.25 * (mean(T1) - mean(T0)));   // the middle sits halfway between the warming we work out and what this station has measured in the last ten years
      const nearby = (y, k, f) => { const v = real.years.filter(o => o[k] !== null && o.y !== y && Math.abs(o.y - y) <= 5 && !STRONG.includes(o.y)); return v.length >= 6 ? f(v.map(o => o[k])) : null; }, nino = STRONG.map(y => { const o = real.years.find(o => o.y === y), t = o && o.t !== null && nearby(y, "t", mean), r = o && o.rain !== null && nearby(y, "rain", mean); return { y, t: t || t === 0 ? o.t - t : null, r: r && r > 15 ? o.rain / r - 1 : null }; }).filter(o => o.t !== null || o.r !== null);
      const track = mine ? meta.hind.map((h, i) => ({ y: h + (meta.month === 12 ? 1 : 0), f: mine.pastT[i] })).map(o => ({ ...o, a: (ok.find(q => q.y === o.y) || {}).t })).filter(o => o.a !== undefined) : [], fair = track.map(o => ({ y: o.y, f: o.f, a: o.a - mean(track.filter(q => q !== o).map(q => q.a)) }));
      const tops = real.years.filter(o => o[key] !== null).reduce((a, o) => (!a || sign * o[key] > sign * a[key] ? o : a), null);
      H = { pts, base: whole30 ? "1991–2020 average" : "average of the whole record", top, record: 1 - below((top.v - g50) / gs), box: [g50 - 1.28 * gs, g50, g50 + 1.28 * gs], nino, track: fair.length >= 6 ? fair : [], name: real.name, km: real.km, first: pts[0].y, tops };
    }

    // where the uncertainty comes from, deg C on the season's average temperature, each as the half-width that covers 8 seasons in 10
    const c = city.cycles && city.cycles.nino, luck = 1.28 * spread(T2), shift = mean(T2) - mean(T1), perNino = c ? mean(M.map(k => (c.max[k] + c.min[k]) / 2)) / 1.086 : 0;
    const budget = [["Luck of the weather", luck, "luck"], ["The lean could be wrong", 1.28 * Math.hypot(0.5 * shift, 0.1)], ["Local warming could be faster or slower", 1.28 * 0.25 * Math.abs(mean(T1) - mean(T0))], ["El Niño could be stronger or weaker", 1.28 * 0.5 * Math.abs(perNino)], ["The world could be warmer or cooler", 0.12 * city.warm.mean], ["Only 120 seasons were made", luck / Math.sqrt(120)]].sort((a, b) => b[1] - a[1]), all = Math.hypot(...budget.map(b => b[1])), share = luck * luck / (all * all);
    const test = tropic ? meta.test.near : meta.test.far, grade = tropic ? "Fair to good" : "Weak to fair";

    const fig = (draw, title, note, data, o = {}) => ({ kind: "fig", draw, title, note, data, ...o });
    // what stands out, best first
    const pick = [], say = (w, big, text) => pick.push({ w, big, text }), rec = H && H.record;
    if (mine) say(Math.abs(hotAll - 45.5) / 45.5 + 0.55, `${Math.max(hotAll, 91 - hotAll)} of 91`, `forecast runs give ${name} a ${hotAll > 45 ? "warmer" : "cooler"} season than their models’ last eight forecasts did: ${hotAll > 45 ? hot40 : 40 - hot40} of 40 from NOAA and ${hotAll > 45 ? hotE : 51 - hotE} of 51 from Europe.${tropic ? "" : " We trust only part of that lean."}`);
    const e = steps.filter(s => s.p >= 0.08 && s.p <= 0.6).sort((a, b) => Math.abs(a.p - 0.25) - Math.abs(b.p - 0.25))[0]; if (e) say(1.1, near(e.p * 100) + "%", `chance of ${cold ? "a night down to" : "a day of"} ${C0(e.v)} or ${cold ? "colder" : "more"} at the airport. The fair range is ${near(e.lo * 100) ? near(e.lo * 100) + "%" : "almost nothing"} to ${near(e.hi * 100)}%.`);
    if (H && H.top.v > 0) say(rec < 0.02 ? 0.55 : 0.9 + Math.min(0.5, rec * 2), rec >= 0.95 ? "Over 90%" : rec >= 0.095 ? near(rec * 100) + "%" : rec >= 0.01 ? "1 in " + (Math.round(1 / rec / 5) * 5 || 5) : "Under 1%", `chance of beating ${H.top.y}, the warmest ${short[0]}–${short[2]} in a record that starts in ${H.first}.`);
    const front = meta.nino.map(r => mean(r.slice(0, 3))), before = Math.max(...meta.ninoPast.map(r => mean(r.slice(0, 3)))); if (mean(front) > before) say(0.98, "+" + mean(front).toFixed(1) + " °C", `is how far NOAA’s 40 runs put the central Pacific above the last eight forecasts. The highest of those was ${before > 0 ? "+" : ""}${minus(before.toFixed(1))} °C.`);
    for (const [n, v, a, b] of DIAL) { const r = rank(v); if (r === 1 || r === 9) say(n === "Rain" ? 1 : 0.8, r === 1 ? "1st of 9" : "Last of 9", `is where this season’s ${{ Rain: "rain", Sunshine: "sunshine", "Water in the soil": "soil water", "Moisture in the air": "humidity" }[n]} ranks here in nine years of forecasts, counting from the ${a}.`); }
    if (H) { const v = H.nino.filter(o => o.t !== null), up = v.filter(o => o.t > 0).length; if (v.length >= 5) say(0.6 + Math.abs(up / v.length - 0.5), `${Math.max(up, v.length - up)} of ${v.length}`, `seasons after a strong El Niño were ${up >= v.length / 2 ? "warmer" : "cooler"} here than the years around them.`); }
    say(0.75, Math.round(share * 100) + "%", "of the uncertainty is pure luck of the weather. No forecast can remove it.");
    const life = m.life && root.Season.lives ? root.Season.lives({ city, name, life: m.life, months: M, year: official.year, short, real, lean, fig, dryTime }) : null; if (life) life.stand.forEach((o, i) => say(2 - i / 10, o[0], o[1]));
    const stand = pick.sort((a, b) => b.w - a.w).slice(0, 5);

    // the numbers table
    const rows = [], row = (label, k, unit, show = whole) => { const u = show(at(usual[k], 0.5)), n = show(at(next[k], 0.5)), a = show(at(next[k], 0.1)), b = show(at(next[k], 0.9)); rows.push([label, u + unit, n + unit, a === b ? n + unit : `${a} to ${b}${unit}`]); };
    row("Hottest day", "top", " °C"); const mark = ["h40", "h35", "h30", "h25"].find(k => mean(usual[k]) >= 4) || (mean(usual.h25) >= 0.5 ? "h25" : null); if (mark) row(`Days at ${mark.slice(1)} °C or more`, mark, "");
    row("Coldest night", "low", " °C"); if (mean(usual.frost) >= 1) row("Nights at or below 0 °C", "frost", ""); else if (mean(usual.warm) >= 4) row("Nights that stay above 20 °C", "warm", "");
    row(mean(usual.frost) >= 5 ? "Rain and melted snow" : "Rain", "rain", " mm", v => whole(v >= 100 ? Math.round(v / 10) * 10 : v)); row("Wettest day", "soak", " mm"); row("Average daily high", "hi", " °C", v => minus(v.toFixed(1))); row("Average nightly low", "lo", " °C", v => minus(v.toFixed(1)));

    const here = official.here.filter(o => covers(o, city)), side = p => (p >= 0.575 ? 1 : p <= 0.425 ? -1 : 0), t = side(warm), r = wet === null ? null : side(wet), said = k => (here.map(o => o[k]).filter(Boolean)[0] || 0), ow = said("warm") || (city.country === "Antarctica" || city.country === "United States" ? 0 : 1), or = said("wet"), compare = [];
    if (ow) compare.push(t === ow ? "This report leans the same way on temperature." : t === -ow ? "This report leans the other way on temperature, so be extra careful with it." : "This report sees no clear lean in temperature."); if (or && r !== null) compare.push(r === or ? "It leans the same way on rain." : r === -or ? "It leans the other way on rain, so treat the rain as undecided." : "It sees no clear lean in rain.");
    const billion = (meta.values / 1e9).toFixed(2), trackRight = H && H.track.filter(o => (o.f > 0) === (o.a > 0)).length, words = (dt, dr) => `${Math.abs(dt) < 0.15 ? "no clear lean in temperature" : `about ${Math.abs(dt).toFixed(1)} °C ${dt > 0 ? "warmer" : "cooler"} than recent years`}, ${Math.abs(dr) < 0.05 ? "no clear lean in rain" : `about ${Math.round(Math.abs(dr) * 100)}% ${dr > 0 ? "more" : "less"} rain`}`;
    const later = [1, 4].map(n => [n, n + 1, n + 2].map(k => M[2] + k)).filter(q => q[2] < 12).map(q => { const total = q.reduce((s, k) => s + city.numbers.rain[k], 0); return `${LONG[q[0]]} to ${LONG[q[2]]}: ${words(mean(q.map(k => lean.temp[k])), total < 15 ? 0 : q.reduce((s, k) => s + lean.rain[k] * city.numbers.rain[k], 0) / total)}.`; }).join(" ");
    const nine = Array.from({ length: 9 }, (_, i) => LONG[(M[0] + i) % 12].slice(0, 3));

    const pages = [];
    // 1. the season at a glance
    pages.push({ hero: true, blocks: [
      { kind: "chances", list: [{ a: "Warmer", b: "Cooler", p: warm, band: between(warmBand, warm), ends: warmBand }].concat(wet === null ? [] : [{ a: "Wetter", b: "Drier", p: wet, band: between(wetBand, wet), ends: wetBand, rain: true }]), note: `${extra < 0.5 || warm < 0.575 ? "Long-term warming lifts the temperature chance." : near(warm * 100) - near(extra * 100) < 10 ? "The forecast lean and long-term warming both push the temperature chance up." : extra < 0.5 + (warm - 0.5) / 2 ? "Most of the temperature chance is long-term warming." : "Part of the temperature chance is long-term warming."} Against the climate of the last few years, the chance of a warmer season is ${odds(extra)}. The marks on each bar show the fair range for the chance itself.` },
      { kind: "stand", title: "What stands out", list: stand }] });
    if (life) pages.push(...life.pages);
    // 2. the runs
    if (mine) pages.push({ kicker: "The forecast", title: "Inside the forecast runs", intro: `NOAA ran its CFSv2 climate model forty times, four a day from ${official.runs}. The European Centre ran its SEAS5 model 51 times from ${meta.europe.start}. Each run starts slightly differently. Where they agree, there is a signal. Where they scatter, there isn’t.`, blocks: [
      fig("plume", `Forty possible temperatures for ${name}`, `Each thin line is one run, month by month, against the average of the last eight years’ forecasts. The dark line is the middle and the shading holds 8 runs in 10. These are the raw runs. We only trust part of them, as the last page explains.`, { runs: mine.runs.map(r => r.t), months: nine, first: M[0] }),
      fig("swarm", split ? "The two models disagree on warmth" : `${Math.max(hotAll, 91 - hotAll)} of 91 runs lean ${hotAll > 45 ? "warmer" : "cooler"}`, `Each dot is one run’s ${short[0]}–${short[2]} average, °C against the same model’s last eight forecasts.${tropic ? " The report blends both." : ""}`, { sets: [["NOAA", runT], ["Europe", mine.euT]], zero: 0, unit: "°C", cols: ["cool", "hot"] }, { half: true }),
      dryTime ? fig("dials", "Beyond temperature", "This year’s forecast (large dot) beside the last eight.", { list: DIAL.map(d => ({ name: d[0], v: d[1], rank: rank(d[1]), a: d[2], b: d[3] })) }, { half: true }) : fig("swarm", (wet40 >= 20) !== (wetE >= 25.5) ? "The two models disagree on rain" : wetAll >= 36 && wetAll <= 55 ? "The runs split on rain" : `${Math.max(wetAll, 91 - wetAll)} of 91 runs lean ${wetAll > 45 ? "wetter" : "drier"}`, `Each dot is one run’s rain, % of the same model’s last eight forecasts. ${tropic ? "Our rain odds use Europe’s runs, which passed a 45-year test here. NOAA’s did no better than chance." : "This far from the equator neither beat past El Niños by much in our tests, so our rain odds don’t use them."}`, { sets: [["NOAA", runP.map(v => v * 100)], ["Europe", mine.euP.map(v => v * 100)]], zero: 100, unit: "%", cols: ["gold", "teal"] }, { half: true }),
      fig("nino", mean(front) > 0.8 && mean(meta.nino.map(r => r[8])) < -0.4 ? "The Pacific swings from hot to cool, run by run" : "The Pacific, run by run", `The central Pacific (Niño 3.4) against the rest of the tropics, °C above the average of the last eight forecasts. Grey lines are those eight, one a year.`, { runs: meta.nino, past: meta.ninoPast, hind: meta.hind, shift: meta.month === 12 ? 1 : 0, months: nine, year: official.year }),
      dryTime ? null : fig("dials", "Beyond temperature: how unusual is NOAA’s forecast?", "This year’s forecast (large dot) beside the same forecasts of the last eight years (small dots), % from their average. We have not tested how good the model is at sunshine, soil or humidity.", { list: DIAL.map(d => ({ name: d[0], v: d[1], rank: rank(d[1]), a: d[2], b: d[3] })) }),
      { kind: "tech", text: `**The supercomputer.** NOAA runs CFSv2 on Dogwood and Cactus, twin HPE Cray machines in Virginia and Arizona. One does the work and the other stands by. Each was rated at 14.5 million billion calculations a second in 2023. New runs start every day at 00, 06, 12 and 18 UTC, 16 in all. Four of them reach nine months ahead, and the rest stop at 45 days or one season. Ten days of the long ones make our forty. Air, ocean, sea ice and soil move forward together, with the air in cells about 100 km wide and 64 layers deep. Comparing each model with its own past forecasts cancels most of its built-in errors. We read ${billion} billion values from NOAA’s archive alone.` }].filter(Boolean) });
    // 3. the world and the season
    pages.push({ kicker: "The season", title: `What it could feel like in ${name}`, intro: `This page shows 120 possible seasons, made from real airport weather and tilted by the forecasts. Our tests set how much of the forecast to believe.`, blocks: [
      fig("fan", "Day by day", "Shading holds 8 days in 10. Thick lines are the middle of this season. The thin jagged line is one made-up season, to show what living through it looks like.", { F, one, len, months: M, year: official.year }),
      fig("ladder", cold ? "How cold could a night get?" : "How hot could a day get?", `Chance of at least one ${cold ? "night this cold or colder" : "day this hot or hotter"} in the season. Lines show the fair range. Hollow dots are today’s usual.`, { steps, cold }, { half: true }),
      fig("weeks", `The ${cold ? "coldest night" : "hottest day"} most often comes in the week of ${dateOf(wk * 7)}`, `Share of made-up seasons with their ${cold ? "coldest night" : "hottest day"} in each week.`, { weeks, wk, year: official.year, m0: M[0], cold }, { half: true }),
      dryTime ? null : fig("rain", "How the rain could add up", `Millimetres since 1 ${LONG[M[0]]}. Shading holds 5 and 8 seasons in 10. The three thin lines are a dry, a middling and a wet season. The dashed line is usual.`, { R, len, months: M, year: official.year }),
      { kind: "table", head: ["", "Usual", "This season", "8 in 10 range"], rows, note: "“Usual” is today’s climate, not 1991–2020." },
      { kind: "tech", text: "**Under the hood.** Each season borrows whole real days from about 300 airports and fits them to this place. The mean and spread match local records. Made-up rain varies less from season to season than real rain does (0.77 times), so we widen it by 1.3." }].filter(Boolean) });
    // 4. the record
    pages.push({ kicker: "The evidence", title: H ? "Set against the real record" : "The wider world", intro: H ? `Real measurements from ${H.name}${H.km < 1.5 ? "" : `, ${Math.round(H.km)} km away`}. Nothing on this chart is made up except the ${official.year} bar. The stripes along the top are the same seasons, blue for cool and red for warm.` : `${name} has no long daily record close by, so this page shows the wider pattern.`, blocks: [
      H && fig("history", `Every ${short[0]}–${short[2]} since ${H.first}`, `Average temperature against the ${H.base}, °C. Ringed years followed a strong El Niño. The ${official.year} bar holds 8 in 10 possible seasons. We have not tested our odds of a record on past years.`, { ...H, year: official.year, strong: STRONG }),
      H && H.nino.length >= 3 ? fig("ninos", "After the big El Niños", `Each against the years around it, so long-term warming doesn’t count.${H.nino.some(o => o.r !== null) ? " Rain in %." : ""}`, { list: H.nino }, { half: true }) : null,
      H && H.track.length ? fig("track", `The model’s own score here: ${trackRight} of ${H.track.length}`, `Seasons where the raw forecast leant the right way. Hollow dots are forecasts and solid dots are what happened, °C against the other years.`, { list: H.track }, { half: true }) : null,
      fig("maps", "The world this forecast lives in", `The average of NOAA’s 40 runs for ${short[0]}–${short[2]}, against the last eight forecasts. The model has ${meta.warmShare}% of the globe warmer. The dot marks ${name}.`, { maps: [["Rain, %", "rain", 60, ["gold", "teal"]], ["Sea surface, °C", "sst", 2.5, ["cool", "hot"]], ["Runs that agree on warm or cool", "agree", 100, ["cool", "hot"]], ["Height of the 500 hPa surface, m", "z500", 60, ["cool", "hot"]]] }),
      { kind: "tech", text: "**Reading the maps.** An El Niño warms the central Pacific and moves the tropical rain east. That sets off waves in the high air, seen as alternating highs and lows in the 500 hPa map, which nudge weather thousands of kilometres away. A dark area on the agreement map means the runs can’t decide." }].filter(Boolean) });
    // 5. how sure
    pages.push({ kicker: "The error bars", title: "How sure are we?", intro: `${Math.round(share * 100)}% of the uncertainty in the season’s temperature is luck of the weather. That sets a hard limit on any outlook this long.`, blocks: [
      fig("budget", "Where the uncertainty comes from", `How far each could move the season’s average, ± °C, covering 8 cases in 10. Together: ± ${all.toFixed(1)} °C. The lean itself is ${Math.abs(shift) < 0.05 ? "close to zero" : `${shift > 0 ? "+" : "−"}${Math.abs(shift).toFixed(1)} °C`}. All but the luck and the 120 seasons are our own estimates.`, { list: budget, all }, { half: true }),
      fig("honest", "When we say 70%, is it 70%?", tropic ? `Across is the chance given, up is how often it came true near the equator over 45 seasons, ${meta.test.long[0]} to ${meta.test.long[1]}, from Europe’s model and past El Niños. NOAA’s runs only go back to 2018 here.` : `Across is the chance given, up is how often it came true away from the equator. Temperature: NOAA’s runs, ${meta.test.years[0]} to ${meta.test.years[1]}, before we halved the lean. Rain: past El Niños, ${meta.test.long[0]} to ${meta.test.long[1]}.`, { t: test, r: tropic ? meta.test.rainNear : meta.test.rainFar, you: Math.max(extra, 1 - extra) }, { half: true }),
      { kind: "table", head: ["", "How far to trust it", "Why"], wide: true, rows: [["Warmer or cooler", grade, tropic ? official.tests.nearShort : official.tests.farShort], ["Long-term warming", "Good", "Measured, and matches climate models"], ["Wetter or drier", dryTime ? "Not given" : tropic ? "Fair" : "Weak", tropic ? official.tests.rainNearShort : official.tests.rainShort], ["Hottest day, day by day", "Fair", "The spread matches past years. The date is luck"]] },
      { kind: "list", title: "What the official forecasters say", items: here.concat(official.world).map(o => ({ lead: o.who, url: o.url, text: `${o.date}. ${o.say}` })), note: compare.join(" ") },
      { kind: "list", title: "Where this comes from", items: [
        { lead: "Forecasts", url: "https://registry.opendata.aws/noaa-cfs/", text: `NOAA’s CFSv2, 40 runs started ${official.runs}, and 320 runs from the eight years before.` },
        { lead: "Second forecast", url: "https://registry.opendata.aws/planette_c3s_seasonal_forecast_data/", text: `The European Centre’s SEAS5, 51 runs started ${meta.europe.start}, from the Copernicus Climate Change Service. ${tropic ? "It shares the work with NOAA’s here." : "It is shown but not used in the odds here, because it didn’t improve them in our tests."}` },
        { lead: "Supercomputer", url: "https://www.noaa.gov/news-release/noaa-completes-upgrade-to-weather-and-climate-supercomputer-system", text: "NOAA, August 2023. The run schedule is from Saha and others (2014), and matches the files NOAA posted on 22 December 2026." },
        { lead: "El Niño", url: "https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso/roni/probabilities/", text: `What El Niño years since 1959 did here, scaled to the one NOAA expects. ${tropic ? "Our rain lean blends this with Europe’s runs." : "Our rain lean relies on this alone."}` },
        { lead: "Warming", url: "https://www.metoffice.gov.uk/about-us/news-and-media/media-centre/weather-and-climate-news/2026/2027-heading-for-a-global-temperature-record", text: "The Met Office’s 2027 world forecast, made local with climate models (IPCC, CMIP6)." },
        { lead: "Weather records", url: "https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily", text: "NOAA’s airport reports and GHCN-Daily, from the world’s weather services. The stripes follow Ed Hawkins’s warming stripes." }] },
      { kind: "list", title: "Limitations", items: [`It shifts the odds. It can’t say what any day, week or storm will bring.`, "It uses two seasonal models. Forecast centres blend up to nine, so trust them first.", "This El Niño is among the strongest on record, so past ones may be a poor guide.", "Temperatures follow airport reports. Official summer highs average about 0.5 °C more.", "Cyclones, floods, fire danger and air quality are not covered.", "Daily-life counts are for the airport. Paddocks, playgrounds and mountains have weather of their own."].map(text => ({ text })) },
      later ? { kind: "tech", text: `**Further ahead, and weaker still.** ${later}` } : null,
      { kind: "foot", text: "This is an independent project, not an official forecast. For warnings and decisions about safety, use your national weather service." }].filter(Boolean) });

    return { name, span, issued, city: { lat: city.lat, lon: city.lon }, stripes: H && H.pts.map(o => o.v), old: age > 40 ? `This report uses outlooks read ${age} days ago. Newer ones will be better.` : "", lead: `${lead} ${rainy}`, borrowed: x.borrowed, meta, maps: x.maps, pages, facts: `${meta.runs + meta.europe.runs} forecast runs from two models, ${billion} billion model values${H ? `, ${H.pts.length} real seasons` : ""} and 120 possible ones` };
  }

  root.Season = { report, load, chance, pair, mean, LONG };
  if (typeof module !== "undefined") module.exports = root.Season;
})(typeof self !== "undefined" ? self : globalThis);
