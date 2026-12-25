/* Draws the season-ahead report that season.js writes: once on the page (SVG, follows light and dark) and once as an A4 PDF (vector, real text).
 * Every chart is written once, against a small "pen" with two versions, so the page and the PDF can't drift apart. Charts work in units: a pixel on the page, a fixed fraction of a millimetre in the PDF. */
(function (root) {
  "use strict";
  const { LONG } = root.Season, SHORT = LONG.map(m => m.slice(0, 3)), mean = v => v.reduce((a, b) => a + b, 0) / v.length;
  const at = (v, p) => { const s = Array.from(v).sort((a, b) => a - b), q = p * (s.length - 1), i = Math.floor(q); return s[i] + (q - i) * ((s[i + 1] ?? s[i]) - s[i]); };
  const minus = s => String(s).replace("-", "−"), sign = (v, d = 1) => { const s = Math.abs(v).toFixed(d); return (+s === 0 ? "" : v > 0 ? "+" : "−") + s; }, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // name: [light page and PDF, dark page]
  const COLOUR = { ink: ["#1c1a1f", "#f2eff0"], soft: ["#605b66", "#aaa4b0"], line: ["#dedae0", "#3a3741"], bg: ["#ffffff", "#17161b"], wash: ["#f4f1ee", "#221f28"], hot: ["#c2331c", "#ff8468"], cool: ["#2d62b8", "#83b0f2"], gold: ["#9a6a10", "#d9a441"], teal: ["#0b7d78", "#3fbdb3"] };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

  // ---- two pens ----
  function svgPen(dark, wide) {   // wide: how many units a string takes, measured on a canvas
    const out = [], c = n => COLOUR[n] ? COLOUR[n][+dark] : n, n1 = v => +v.toFixed(1), esc = s => String(s).replace(/[&<>"]/g, q => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[q]), path = p => "M" + p.map(q => n1(q[0]) + " " + n1(q[1])).join("L");
    return { dark, wide, out,
      line: (p, o = {}) => out.push(`<path d="${path(p)}" fill="none" stroke="${c(o.c || "ink")}" stroke-width="${o.w || 1}" stroke-linejoin="round" stroke-linecap="${o.dash ? "butt" : "round"}"${o.o ? ` opacity="${o.o}"` : ""}${o.dash ? ` stroke-dasharray="${o.dash.join(" ")}"` : ""}/>`),
      area: (p, o = {}) => out.push(`<path d="${path(p)}Z" fill="${c(o.c)}"${o.o ? ` opacity="${o.o}"` : ""}/>`),
      rect: (x, y, w, h, o = {}) => out.push(`<rect x="${n1(x)}" y="${n1(y)}" width="${n1(Math.max(0, w))}" height="${n1(Math.max(0, h))}" fill="${c(o.c)}"${o.r ? ` rx="${o.r}"` : ""}${o.o ? ` opacity="${o.o}"` : ""}/>`),
      dot: (x, y, r, o = {}) => out.push(`<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" fill="${c(o.hollow ? "bg" : o.c)}" stroke="${c(o.hollow ? o.c : o.ring || "none")}" stroke-width="${o.hollow ? 1.8 : o.ring ? 1.5 : 0}"${o.o ? ` opacity="${o.o}"` : ""}/>`),
      text: (x, y, s, o = {}) => out.push(`<text x="${n1(x)}" y="${n1(y)}" text-anchor="${o.a || "start"}" style="font-size:${o.size || 12.5}px;fill:${c(o.c || "soft")}${o.bold || o.title ? ";font-weight:600" : ""}${o.title ? ";font-family:Archivo,sans-serif" : ""}"${o.halo ? ` stroke="${c("bg")}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"` : ""}>${esc(s)}</text>`),
      image: (x, y, w, h, canvas) => out.push(`<image x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" href="${canvas.toDataURL("image/png")}"/>`),
      tip: (x, y, w, h, s) => out.push(`<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" fill="transparent" data-tip="${esc(s)}"/>`) };
  }
  function pdfPen(d, X, Y, u) {   // u: millimetres in a unit
    const c = n => rgb((COLOUR[n] || [n])[0]), faint = (o, f) => { if (!o) return f(); d.setGState(new d.GState({ opacity: o, "stroke-opacity": o })); f(); d.setGState(new d.GState({ opacity: 1, "stroke-opacity": 1 })); }, x1 = v => X + v * u, y1 = v => Y + v * u;
    const run = (p, how, close) => d.lines(p.slice(1).map((q, i) => [(q[0] - p[i][0]) * u, (q[1] - p[i][1]) * u]), x1(p[0][0]), y1(p[0][1]), [1, 1], how, close), size = o => (o.size || 12.5) * u / 0.3528, face = o => d.setFont(o.title ? "T" : "S", o.title ? "normal" : o.bold ? "bold" : "normal");
    return { dark: false, wide: (s, o = {}) => { face(o); d.setFontSize(size(o)); return d.getTextWidth(String(s)) / u; },
      line: (p, o = {}) => faint(o.o, () => { d.setDrawColor(...c(o.c || "ink")); d.setLineWidth((o.w || 1) * u); d.setLineJoin("round"); d.setLineCap(o.dash ? "butt" : "round"); d.setLineDashPattern(o.dash ? o.dash.map(v => v * u) : [], 0); run(p, "S", false); d.setLineDashPattern([], 0); }),
      area: (p, o = {}) => faint(o.o, () => { d.setFillColor(...c(o.c)); run(p, "F", true); }),
      rect: (x, y, w, h, o = {}) => { if (w > 0 && h > 0) faint(o.o, () => { d.setFillColor(...c(o.c)); o.r ? d.roundedRect(x1(x), y1(y), w * u, h * u, Math.min(o.r, w / 2, h / 2) * u, Math.min(o.r, w / 2, h / 2) * u, "F") : d.rect(x1(x), y1(y), w * u, h * u, "F"); }); },
      dot: (x, y, r, o = {}) => faint(o.o, () => { d.setFillColor(...c(o.hollow ? "bg" : o.c)); if (o.hollow || o.ring) { d.setDrawColor(...c(o.hollow ? o.c : o.ring)); d.setLineWidth((o.hollow ? 1.8 : 1.5) * u); } d.circle(x1(x), y1(y), r * u, o.hollow || o.ring ? "FD" : "F"); }),
      text: (x, y, s, o = {}) => { face(o); d.setFontSize(size(o)); if (o.halo) { const w = d.getTextWidth(String(s)), l = x1(x) - (o.a === "end" ? w : o.a === "middle" ? w / 2 : 0); d.setFillColor(255, 255, 255); faint(0.8, () => d.rect(l - 0.4, y1(y) - size(o) * 0.27, w + 0.8, size(o) * 0.35, "F")); } d.setTextColor(...c(o.c || "soft")); d.text(String(s), x1(x), y1(y), { align: o.a === "end" ? "right" : o.a === "middle" ? "center" : "left" }); },
      image: (x, y, w, h, canvas) => d.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", x1(x), y1(y), w * u, h * u, undefined, "FAST"), tip: () => {} };
  }

  // ---- the world map: Equal Earth (Savric, Patterson and Jenny, 2018), centred on the place ----
  const A = [1.340264, -0.081106, 0.000893, 0.003796], XM = 2.7066, YM = 1.3173, ROOT3 = Math.sqrt(3), up = t => t * (A[0] + A[1] * t ** 2 + A[2] * t ** 6 + A[3] * t ** 8), slope = t => A[0] + 3 * A[1] * t ** 2 + 7 * A[2] * t ** 6 + 9 * A[3] * t ** 8;
  const place = (lon, lat, lon0) => { const l = ((lon - lon0 + 540) % 360 + 360) % 360 - 180, t = Math.asin(ROOT3 / 2 * Math.sin(lat * Math.PI / 180)); return [2 * ROOT3 * l * Math.PI / 180 * Math.cos(t) / (3 * slope(t)) / XM, up(t) / YM]; };   // -1 to 1
  let coast = null;
  const loadCoast = async () => (coast ||= (await fetch("data/land.json").then(r => r.json())).path.split("M").filter(Boolean).map(s => { const v = s.replace(/Z/g, "").split("L").map(q => q.trim().split(/[ ,]+/).map(Number)).map(([x, y]) => [x - 180, 80 - y]); return v.concat([v[0]]); }));
  const GLOW = [[150, 205, 255], [58, 124, 235], [38, 35, 50], [226, 78, 44], [255, 214, 130]], RAINY = [[255, 214, 130], [201, 128, 30], [38, 35, 50], [16, 140, 132], [160, 245, 225]], blend = (stops, v) => { const q = clamp((v + 1) / 2, 0, 1) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(q)), f = q - i; return stops[i].map((a, k) => a + f * (stops[i + 1][k] - a)); };
  function worldMap(R, name, most, W, o) {   // o: stops, back (the colour outside the globe, or null), coast, pin
    const m = R.meta, H = Math.round(W * YM / XM), cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d"), im = g.createImageData(W, H), D = im.data, names = Object.keys(m.maps), k = names.indexOf(name) * 28800, unit = m.maps[name], lon0 = R.city.lon;
    for (let j = 0; j < H; j++) {
      const y = (1 - 2 * (j + 0.5) / H) * YM; let t = y / A[0]; for (let i = 0; i < 6; i++) t -= (up(t) - y) / slope(t);
      const lat = Math.asin(clamp(2 * Math.sin(t) / ROOT3, -1, 1)) * 180 / Math.PI, r = clamp((89.25 - lat) / 1.5, 0, 119), r0 = Math.min(118, Math.floor(r)), fr = r - r0, half = Math.PI * 2 * ROOT3 * Math.cos(t) / (3 * slope(t)) / XM;
      for (let i = 0; i < W; i++) {
        const x = 2 * (i + 0.5) / W - 1, p = 4 * (j * W + i), edge = (half - Math.abs(x)) * W / 2; if (edge < 0) { if (o.back) { D[p] = o.back[0]; D[p + 1] = o.back[1]; D[p + 2] = o.back[2]; D[p + 3] = 255; } continue; }
        const c = (((x / half * 180 + lon0 + 179.25) / 1.5) % 240 + 240) % 240, c0 = Math.floor(c), fc = c - c0, c1 = (c0 + 1) % 240, q = k + r0 * 240, v = ((R.maps[q + c0] * (1 - fc) + R.maps[q + c1] * fc) * (1 - fr) + (R.maps[q + 240 + c0] * (1 - fc) + R.maps[q + 240 + c1] * fc) * fr) * unit, C = blend(o.stops, v / most);
        D[p] = C[0]; D[p + 1] = C[1]; D[p + 2] = C[2]; D[p + 3] = o.back ? 255 : 255 * Math.min(1, edge);
      }
    }
    g.putImageData(im, 0, 0); g.strokeStyle = o.coast; g.lineWidth = W / 900; g.lineJoin = "round"; g.beginPath();
    for (const ring of coast) { let last = null; for (const [lon, lat] of ring) { const [x, y] = place(lon, lat, lon0), px = (x + 1) / 2 * W, py = (1 - y) / 2 * H; if (last === null || Math.abs(px - last) > W / 4) g.moveTo(px, py); else g.lineTo(px, py); last = px; } } g.stroke();
    const [x, y] = place(lon0, R.city.lat, lon0), px = (x + 1) / 2 * W, py = (1 - y) / 2 * H, s = W / 500 * (o.pin || 1); for (const [r, c, w] of [[4 * s, null, 0], [9 * s, 0.9, 1.6 * s], [16 * s, 0.4, 1.2 * s]]) { g.beginPath(); g.arc(px, py, r, 0, 7); if (!w) { g.fillStyle = o.dot || "#fff"; g.fill(); } else { g.globalAlpha = c; g.strokeStyle = o.dot || "#fff"; g.lineWidth = w; g.stroke(); g.globalAlpha = 1; } }
    return cv;
  }

  // ---- shared parts of the charts ----
  function ticks(lo, hi, n) { const raw = (hi - lo) / n, e = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map(q => q * e).find(q => q >= raw * 0.999), out = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + 1e-9; v += s) out.push(+v.toFixed(6)); return out; }
  const label = v => minus(+v.toFixed(2)), plus = v => (v > 0 ? "+" : "") + label(v);
  function yAxis(p, x0, x1, y, marks, name = label, strong = null) { for (const v of marks) { p.line([[x0, y(v)], [x1, y(v)]], { c: v === strong ? "soft" : "line", w: 1 }); p.text(x0 - 7, y(v) + 4, name(v), { a: "end" }); } }
  const scale = (a, b, p, q) => v => p + (v - a) / (b - a) * (q - p), both = (up, down) => up.concat(down.slice().reverse());
  /* Names at the ends of lines, pushed apart so they never touch. */
  function ends(p, x, list, gap = 15, lo = 8, hi = 1e9) { const v = list.slice().sort((a, b) => a.y - b.y); for (let i = 0; i < v.length; i++) v[i].at = Math.max(v[i].y, i ? v[i - 1].at + gap : lo); let over = v.length ? v[v.length - 1].at - hi : 0; if (over > 0) for (let i = v.length - 1, top = hi; i >= 0; i--, top -= gap) v[i].at = Math.min(v[i].at, top); for (const o of v) p.text(x, o.at + 4, o.s, { c: o.c || "soft", bold: o.bold }); }
  const key = (p, x, y, list) => { for (const o of list) { if (o.kind === "dot") p.dot(x + 5, y - 4, 4.5, o); else if (o.kind === "band") p.rect(x, y - 9, 14, 10, { c: o.c, o: o.o, r: 2 }); else p.line([[x, y - 4], [x + 16, y - 4]], o); x += (o.kind === "dot" ? 14 : 21); p.text(x, y, o.s); x += p.wide(o.s) + 16; } };
  const months = (p, list, x, y, step = 1) => list.forEach((m, i) => { if (i % step === 0) p.text(x(i), y, m, { a: "middle" }); });
  function days(p, d, x, top, bottom) { let n = 0; d.months.forEach((m, i) => { const len = new Date(Date.UTC(d.year, m + 1, 0)).getUTCDate(); if (i) p.line([[x(n), top], [x(n), bottom]], { c: "line" }); p.text((x(n) + x(n + len - 1)) / 2, bottom + 17, LONG[m], { a: "middle" }); n += len; }); }
  const dateOf = (d, i) => { const t = new Date(Date.UTC(d.year, d.months ? d.months[0] : d.m0, 1 + i)); return `${t.getUTCDate()} ${SHORT[t.getUTCMonth()]}`; };

  // ---- the charts: [height, or a function of the width and data; drawing] ----
  const DRAW = {
    chance: [() => 74, (p, W, H, d) => {
      const n = Math.round(d.p * 20) * 5, say = v => (v >= 95 ? "over 90%" : v <= 5 ? "under 10%" : v + "%"), c = d.rain ? "teal" : "hot", y = 40, X = v => clamp(v, 0.02, 0.98) * W;
      p.text(0, 28, `${d.a} ${say(n)}`, { size: 23, title: true, c: "ink" }); p.text(W, 28, `${d.b} ${say(100 - n)}`, { size: 14, a: "end" });
      p.rect(0, y, W, 13, { c: "line", r: 4 }); p.rect(0, y, W * n / 100, 13, { c, r: 4 }); const [a, b] = d.ends.map(X); p.line([[a, y + 21], [b, y + 21]], { c: "ink", w: 1.6 }); for (const v of [a, b]) p.line([[v, y + 17], [v, y + 25]], { c: "ink", w: 1.6 });
      const s = `Fair range ${d.band}`, w = p.wide(s); b + 10 + w < W ? p.text(b + 10, y + 26, s) : p.text(a - 10, y + 26, s, { a: "end" }); p.tip(0, y - 8, W, 40, `${d.a}: ${say(n)}. Fair range ${d.band}`);
    }],
    plume: [() => 250, (p, W, H, d) => {
      const all = d.runs.flat(), lo = Math.min(-0.5, at(all, 0.004)), hi = Math.max(0.5, at(all, 0.996)), x = scale(0, 8, 46, W - 14), y = scale(lo, hi, H - 26, 26), q = f => d.runs[0].map((_, k) => f(d.runs.map(r => r[k]))), hold = v => clamp(v, lo, hi), P = v => v.map((t, k) => [x(k), y(hold(t))]), a = P(q(v => at(v, 0.1))), b = P(q(v => at(v, 0.9))), m = q(mean);
      p.rect(x(0) - 8, 20, x(2) - x(0) + 16, H - 42, { c: "wash", r: 4 }); yAxis(p, 40, W, y, ticks(lo, hi, 5), v => plus(v) + "°", 0); p.area(both(b, a), { c: "hot", o: 0.13 });
      for (const r of d.runs) p.line(P(r), { c: mean(r) >= 0 ? "hot" : "cool", w: 0.9, o: 0.42 }); p.line(P(m), { c: "ink", w: 3 }); months(p, d.months, x, H - 6);
      key(p, 40, 12, [{ s: "Warmer run", c: "hot", w: 1.5 }, { s: "Cooler run", c: "cool", w: 1.5 }, { s: "Middle", c: "ink", w: 3 }]); d.runs[0].forEach((_, k) => p.tip(x(k) - (x(1) - x(0)) / 2, 20, x(1) - x(0), H - 40, `${LONG[(k + d.first) % 12]}: middle ${sign(m[k])} °C, 8 runs in 10 from ${sign(at(d.runs.map(r => r[k]), 0.1))} to ${sign(at(d.runs.map(r => r[k]), 0.9))} °C`));
    }],
    swarm: [(W, d) => 95 * d.sets.length - (d.sets.length > 2 ? 110 : 0), (p, W, H, d) => {   // one row of dots for each model
      const all = d.sets.flatMap(q => q[1]), least = Math.min(...all), most = Math.max(...all), pad = (most - least) * 0.05 || 1, lo = Math.min(least - pad, d.zero - pad), hi = Math.max(most + pad, d.zero + pad), x = scale(lo, hi, 8, W - 8), base = H - 24, h = base / d.sets.length, pc = d.unit === "%";
      p.line([[x(d.zero), 4], [x(d.zero), base]], { c: "soft", dash: [3, 3] }); p.line([[8, base], [W - 8, base]], { c: "line" }); for (const t of ticks(lo, hi, 5)) p.text(clamp(x(t), 14, W - 16), base + 16, pc ? label(t) + "%" : plus(t) + "°", { a: "middle" });
      d.sets.forEach(([name, v], s) => {
        v = v.slice().sort((a, b) => a - b); const top = s * h, mid = top + 16 + (h - 18) / 2, room = (h - 18) / 2; let r = 5, put;
        const stack = () => { put = []; for (const t of v) { let k = 0, y; for (;;) { y = mid + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * r * 0.7; if (!put.some(q => (q[0] - x(t)) ** 2 + (q[1] - y) ** 2 < (2 * r + 0.8) ** 2)) break; k++; } put.push([x(t), y]); } return put.some(q => Math.abs(q[1] - mid) > room - r); }; while (stack() && r > 1.2) r -= 0.2;   // smaller dots until they all fit
        const m = mean(v), n = v.filter(t => t > d.zero).length; p.line([[x(m), top + 16], [x(m), top + h - 2]], { c: "ink", w: 2 }); v.forEach((t, i) => { const y = put[i][1]; p.dot(x(t), y, +r.toFixed(2), { c: d.cols[+(t >= d.zero)], ring: r > 3 ? "bg" : null }); p.tip(x(t) - r - 2, y - r - 2, 2 * r + 4, 2 * r + 4, pc ? `One ${name} run: ${Math.round(t)}% of the average past forecast` : `One ${name} run: ${sign(t)} °C`); });
        p.text(0, top + 11, name, { c: "ink", bold: true }); p.text(W, top + 11, `${n >= v.length / 2 ? n : v.length - n} of ${v.length} ${pc ? (n >= v.length / 2 ? "wetter" : "drier") : n >= v.length / 2 ? "warmer" : "cooler"}, middle ${pc ? Math.round(m) + "%" : sign(m) + "°"}`, { a: "end" });
      });
    }],
    nino: [() => 230, (p, W, H, d) => {
      const all = d.runs.concat(d.past).flat(), lo = Math.min(...all) - 0.1, hi = Math.max(...all) + 0.1, right = W - 92, x = scale(0, 8, 46, right), y = scale(lo, hi, H - 26, 24), P = v => v.map((t, k) => [x(k), y(t)]), m = d.runs[0].map((_, k) => mean(d.runs.map(r => r[k])));
      yAxis(p, 40, right, y, ticks(lo, hi, 5), v => plus(v) + "°", 0); d.past.forEach(v => p.line(P(v), { c: "soft", w: 1.2, o: 0.6 })); for (const r of d.runs) p.line(P(r), { c: "hot", w: 0.9, o: 0.4 }); p.line(P(m), { c: "hot", w: 3 }); months(p, d.months, x, H - 6);
      const last = d.past.map((v, i) => ({ y: y(v[8]), v: v[8], s: String(d.hind[i] + d.shift) })).sort((a, b) => a.y - b.y), pick = [last[0], last[last.length - 1]]; ends(p, right + 8, pick.concat({ y: y(m[8]), s: `${d.year}, 40 runs`, c: "ink", bold: true }), 15, 24, H - 26);
      key(p, 40, 12, [{ s: `The ${d.year} runs`, c: "hot", w: 3 }, { s: W < 420 ? "Last eight years" : "Forecasts from the last eight years", c: "soft", w: 1.2 }]); m.forEach((v, k) => p.tip(x(k) - (x(1) - x(0)) / 2, 20, x(1) - x(0), H - 40, `${sign(v)} °C on average. Highest of the last eight: ${sign(Math.max(...d.past.map(r => r[k])))} °C`));
    }],
    dials: [(W, d) => d.list.length * 45 + 4, (p, W, H, d) => {
      const h = (H - 4) / d.list.length, nth = r => ["", "", "2nd ", "3rd ", "4th ", "5th "][r];
      d.list.forEach((o, i) => { const y = i * h + h * 0.74, now = o.v[8], most = Math.max(...o.v.map(Math.abs)) * 1.08 || 1, x = scale(-most, most, 8, W - 8), say = o.rank === 5 ? "middle of nine" : o.rank < 5 ? `${nth(o.rank)}${o.a} of nine` : `${nth(10 - o.rank)}${o.b} of nine`, big = Math.abs(now) >= 10 ? 0 : 1;
        p.text(0, i * h + h * 0.4, o.name, { c: "ink", bold: true, size: 13.5 }); p.text(W, i * h + h * 0.4, `${sign(now, big)}%, ${say}`, { a: "end", size: 13 }); p.rect(0, y - 2, W, 4, { c: "line", r: 2 }); p.line([[x(0), y - 8], [x(0), y + 8]], { c: "soft" }); for (const v of o.v.slice(0, 8)) p.dot(x(v), y, 3.8, { c: "soft", ring: "bg" }); p.dot(x(now), y, 7.5, { c: now >= 0 === (o.name !== "Sunshine") ? "teal" : "gold", ring: "bg" });
        p.tip(0, y - 26, W, 38, `${o.name}: ${sign(now, 1)}% this year. Past eight: ${sign(Math.min(...o.v.slice(0, 8)), 1)}% to ${sign(Math.max(...o.v.slice(0, 8)), 1)}%`); });
    }],
    fan: [() => 250, (p, W, H, d) => {
      const F = d.F, one = d.one, all = F.hi.concat(F.lo, [one.hi, one.lo]).flat(), lo = Math.min(...all) - 1, hi = Math.max(...all) + 1, right = W - 52, x = scale(0, d.len - 1, 40, right), y = scale(lo, hi, H - 26, 22), P = v => v.map((t, k) => [x(k), y(t)]);
      yAxis(p, 36, right, y, ticks(lo, hi, 5), v => label(v) + "°"); days(p, d, x, 20, H - 26);
      for (const [f, u, c] of [[F.hi, F.uhi, "hot"], [F.lo, F.ulo, "cool"]]) { p.area(both(P(f[0]), P(f[2])), { c, o: 0.2 }); p.line(P(c === "hot" ? one.hi : one.lo), { c, w: 1, o: 0.75 }); p.line(P(f[1]), { c, w: 2.8 }); p.line(P(u), { c: "ink", w: 1.4, dash: [4, 3] }); }
      ends(p, right + 8, [{ y: y(F.hi[1][d.len - 1]), s: "Highs", c: "ink", bold: true }, { y: y(F.lo[1][d.len - 1]), s: "Lows", c: "ink", bold: true }]); key(p, 36, 12, [{ s: "8 days in 10", kind: "band", c: "soft", o: 0.35 }, { s: "Today’s usual", c: "ink", w: 1.4, dash: [4, 3] }, { s: W < 420 ? "One season" : "One possible season", c: "soft", w: 1 }]);
      for (let k = 0; k < d.len; k += 3) p.tip(x(k), 20, x(3) - x(0), H - 46, `${dateOf(d, k)}: high ${Math.round(F.hi[1][k])}° (${label(Math.round(F.hi[0][k]))} to ${label(Math.round(F.hi[2][k]))}), low ${label(Math.round(F.lo[1][k]))}° (${label(Math.round(F.lo[0][k]))} to ${label(Math.round(F.lo[2][k]))})`);
    }],
    ladder: [() => 210, (p, W, H, d) => {
      const x = scale(0, 1, 78, W - 40), h = (H - 22) / 7, say = v => (v < 0.015 ? "<2%" : v > 0.985 ? ">98%" : Math.round(v * 100) + "%"); for (const v of [0, 0.5, 1]) { p.line([[x(v), 0], [x(v), H - 20]], { c: "line" }); p.text(x(v), H - 4, v * 100 + "%", { a: "middle" }); }
      d.steps.forEach((s, i) => { const y = i * h + h / 2; p.text(70, y + 5, `${label(s.v)} °C`, { a: "end", c: "ink", bold: true, size: 14 }); p.line([[x(s.lo), y], [x(s.hi), y]], { c: d.cold ? "cool" : "hot", w: 7, o: 0.25 }); p.dot(x(s.q), y, 4.2, { c: "soft", hollow: true }); p.dot(x(s.p), y, 6, { c: d.cold ? "cool" : "hot", ring: "bg" }); p.text(W, y + 4.5, say(s.p), { a: "end", c: "ink" }); p.tip(0, y - h / 2, W, h, `${label(s.v)} °C or ${d.cold ? "colder" : "hotter"}: ${say(s.p)} this season (${say(s.lo)} to ${say(s.hi)}), ${say(s.q)} usually`); });
    }],
    weeks: [() => 210, (p, W, H, d) => {
      const hi = Math.max(...d.weeks) * 1.12, x = scale(0, 13, 0, W), y = scale(0, hi, H - 24, 18), even = 1 / 13; p.line([[0, H - 24], [W, H - 24]], { c: "line" });
      d.weeks.forEach((v, i) => { p.rect(x(i) + 1.5, y(v), x(1) - 3, H - 24 - y(v), { c: d.cold ? "cool" : "hot", o: i === d.wk ? 0 : 0.4, r: 3 }); if (i % 3 === 0 && i < 12) p.text(x(i) + 2, H - 7, dateOf(d, i * 7)); p.tip(x(i), 0, x(1), H - 24, `Week of ${dateOf(d, i * 7)}: ${Math.round(v * 100)}% of seasons`); });
      p.text(clamp(x(d.wk + 0.5), 16, W - 16), y(d.weeks[d.wk]) - 6, Math.round(d.weeks[d.wk] * 100) + "%", { a: "middle", c: "ink", bold: true }); p.line([[0, y(even)], [W, y(even)]], { c: "ink", w: 1.2, dash: [4, 3] }); const right = mean(d.weeks.slice(7)) < mean(d.weeks.slice(0, 6)); p.text(right ? W : 0, y(even) - 6, "If every week were equal", { a: right ? "end" : "start", c: "ink", halo: true });
    }],
    rain: [() => 210, (p, W, H, d) => {
      const R = d.R, n = d.len - 1, hi = Math.max(R.p90[n], ...R.some.map(s => s[n])) * 1.04, right = W - 78, x = scale(0, n, 46, right), y = scale(0, hi, H - 26, 10), P = v => v.map((t, k) => [x(k), y(t)]); yAxis(p, 40, right, y, ticks(0, hi, 4), v => v.toLocaleString("en-AU")); days(p, d, x, 10, H - 26);
      p.area(both(P(R.p10), P(R.p90)), { c: "teal", o: 0.16 }); p.area(both(P(R.p25), P(R.p75)), { c: "teal", o: 0.22 }); R.some.forEach(s => p.line(P(s), { c: "teal", w: 1.1 })); p.line(P(R.usual), { c: "ink", w: 1.5, dash: [4, 3] }); p.line(P(R.p50), { c: "teal", w: 3 });
      const mm = v => Math.round(v >= 100 ? v / 10 : v) * (v >= 100 ? 10 : 1); ends(p, right + 8, [{ y: y(R.p90[n]), s: `${mm(R.p90[n])} mm` }, { y: y(R.p50[n]), s: `${mm(R.p50[n])} mm`, c: "ink", bold: true }, { y: y(R.p10[n]), s: `${mm(R.p10[n])} mm` }], 16, 10, H - 26);
      for (let k = 0; k < d.len; k += 3) p.tip(x(k), 10, x(3) - x(0), H - 36, `By ${dateOf(d, k)}: middle ${mm(R.p50[k])} mm, 8 in 10 from ${mm(R.p10[k])} to ${mm(R.p90[k])} mm`);
    }],
    history: [() => 260, (p, W, H, d) => {
      const lo = Math.min(...d.pts.map(o => o.v), d.box[0]) - 0.15, hi = Math.max(...d.pts.map(o => o.v), d.box[2]) + 0.35, x = scale(d.first, d.year, 46, W - 46), y = scale(lo, hi, H - 24, 22), w = clamp((x(1) - x(0)) * 0.72, 1.6, 7); yAxis(p, 40, W, y, ticks(lo, hi, 5), v => plus(v) + "°", 0);
      for (const o of d.pts) { const a = y(Math.max(0, o.v)), b = y(Math.min(0, o.v)); p.rect(x(o.y) - w / 2, a, w, Math.max(0.8, b - a), { c: o.v >= 0 ? "hot" : "cool", o: 0.75 }); if (d.strong.includes(o.y)) p.dot(x(o.y), y(o.v), 4, { c: "ink", hollow: true }); p.tip(x(o.y) - (x(1) - x(0)) / 2, 22, x(1) - x(0), H - 46, `${o.y}: ${sign(o.v)} °C${d.strong.includes(o.y) ? ", after a strong El Niño" : ""}`); }
      const run = d.pts.filter(o => d.pts.filter(q => Math.abs(q.y - o.y) <= 5).length >= 7 && o.y - d.first >= 5 && d.year - 1 - o.y >= 5).map(o => [x(o.y), y(mean(d.pts.filter(q => Math.abs(q.y - o.y) <= 5).map(q => q.v)))]); if (run.length > 5) p.line(run, { c: "ink", w: 2.2 });
      const X = x(d.year); p.rect(X - 9, y(d.box[2]), 18, y(d.box[0]) - y(d.box[2]), { c: "ink", o: 0.16, r: 4 }); p.line([[X - 9, y(d.box[1])], [X + 9, y(d.box[1])]], { c: "ink", w: 3 }); p.text(X, y(d.box[2]) - 7, d.year, { a: "middle", c: "ink", bold: true, halo: true }); p.tip(X - 12, 22, 24, H - 46, `${d.year}: 8 in 10 seasons from ${sign(d.box[0])} to ${sign(d.box[2])} °C`);
      for (let t = Math.ceil(d.first / 10) * 10; t < d.year - 2; t += W < 460 ? 20 : 10) p.text(x(t), H - 6, t, { a: "middle" }); const T = d.top; if (T.v > 0 && X - x(T.y) > 40) p.text(x(T.y), y(T.v) - (d.strong.includes(T.y) ? 9 : 5), T.y, { a: "middle", c: "ink", halo: true }); key(p, 40, 12, [{ s: "11-year average", c: "ink", w: 2.2 }, { s: "After a strong El Niño", kind: "dot", c: "ink", hollow: true }]);
    }],
    ninos: [(W, d) => d.list.length * 21 + 26, (p, W, H, d) => {
      const rain = d.list.some(o => o.r !== null), h = (H - 24) / d.list.length, panel = (k, x0, x1, cols, say, name) => { const most = Math.min(k === "r" ? 1.5 : 1e9, Math.max(...d.list.map(o => Math.abs(o[k] || 0)))) || 1, mid = (x0 + x1) / 2, room = (x1 - x0) / 2 - 46; p.text(mid, 11, name, { a: "middle", bold: true, c: "ink" }); d.list.forEach((o, i) => { if (o[k] === null) return; const y = 20 + i * h, w = Math.min(1, Math.abs(o[k]) / most) * room, up = o[k] >= 0; p.rect(up ? mid : mid - w, y + 3, Math.max(1, w), h - 6, { c: cols[+up], o: 0.85, r: 2 }); p.text(up ? mid + w + 5 : mid - w - 5, y + h / 2 + 4.5, say(o[k]), { a: up ? "start" : "end" }); }); p.line([[mid, 20], [mid, H - 4]], { c: "soft" }); };
      d.list.forEach((o, i) => p.text(0, 20 + i * h + h / 2 + 4.5, o.y, { c: "ink" })); panel("t", 36, rain ? 36 + (W - 36) / 2 : W, ["cool", "hot"], v => sign(v) + "°", "Temperature"); if (rain) panel("r", 36 + (W - 36) / 2, W, ["gold", "teal"], v => sign(v * 100, 0) + "%", "Rain");
    }],
    track: [() => 200, (p, W, H, d) => {
      const all = d.list.flatMap(o => [o.f, o.a]), most = Math.max(...all.map(Math.abs)) * 1.15, x = i => 46 + (i + 0.5) * (W - 50) / d.list.length, y = scale(-most, most, H - 24, 22); yAxis(p, 38, W, y, ticks(-most, most, 4), v => plus(v) + "°", 0);
      d.list.forEach((o, i) => { const ok = o.f > 0 === o.a > 0; p.line([[x(i), y(o.f)], [x(i), y(o.a)]], { c: ok ? "teal" : "soft", w: 2, o: ok ? 0 : 0.7, dash: ok ? null : [2, 3] }); p.dot(x(i), y(o.a), 5.5, { c: o.a >= 0 ? "hot" : "cool", ring: "bg" }); p.dot(x(i), y(o.f), 5, { c: "ink", hollow: true }); p.text(x(i), H - 6, W < 300 ? "’" + String(o.y).slice(2) : o.y, { a: "middle" }); p.tip(x(i) - 16, 20, 32, H - 40, `${o.y}: forecast ${sign(o.f)} °C, happened ${sign(o.a)} °C`); });
      key(p, 38, 12, [{ s: "Forecast", kind: "dot", c: "ink", hollow: true }, { s: "Happened", kind: "dot", c: "hot" }]);
    }],
    maps: [(W, d) => { const n = W < 460 ? 1 : 2; return ((W - 28 - (n - 1) * 18) / n * 0.487 + 50) * d.maps.length / n + 18; }, (p, W, H, d, R) => {   // on a night-blue panel, like the cover
      const n = W < 460 ? 1 : 2, h = (H - 18) / (d.maps.length / n), col = (W - 28 - (n - 1) * 18) / n, w = Math.min(col, (h - 48) / 0.487), mh = w * YM / XM; p.rect(0, 0, W, H, { c: "#14121b", r: 10 });
      d.maps.forEach(([name, k, most, cols], i) => { const X = 14 + i % n * (col + 18) + (col - w) / 2, Y = 14 + Math.floor(i / n) * h, st = cols[0] === "gold" ? RAINY : GLOW, cv = worldMap(R, k, most, p.out ? Math.round(w * 2) : 1000, { stops: st, back: [20, 18, 27], coast: "rgba(255,255,255,.55)", pin: 1.1 });
        p.text(X, Y + 11, name, { c: "#ffffff", bold: true, size: 13.5 }); p.image(X, Y + 19, w, mh, cv); const kw = 24, m = 5, hex = c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join(""), y = Y + 26 + mh, x0 = X + w / 2 - kw * m / 2, say = { agree: ["all cooler", "all warmer"] }[k] || [minus(-most), "+" + most], c = "#c8c3ce";
        for (let j = 0; j < m; j++) p.rect(x0 + j * kw, y, kw - 1, 6, { c: hex(blend(st, (j / (m - 1)) * 2 - 1)) }); p.text(x0 - 6, y + 7, say[0], { a: "end", size: 12, c }); p.text(x0 + kw * m + 5, y + 7, say[1], { size: 12, c }); });
    }],
    /* Counts of days on one scale, 0 to the length of the season: usual (hollow), this season (solid) with its range, and what the last ten years really had (small dots). */
    counts: [(W, d) => d.list.length * 46 + 40, (p, W, H, d) => {
      const h = (H - 40) / d.list.length, x = scale(0, d.len, 6, W - 8), end = H - 20; const unit = d.unit || "days", num = v => v.toLocaleString("en-AU"); for (const v of (d.marks || [0, 15, 30, 45, 60, 75, 90]).filter(v => v <= d.len)) { p.line([[x(v), 22], [x(v), end]], { c: "line" }); p.text(x(v), H - 5, v === 0 ? `0 ${unit}` : num(v), { a: v ? (v === 90 ? "end" : "middle") : "start" }); }
      key(p, 0, 12, [{ s: "This season", kind: "dot", c: "hot" }, { s: "Usual", kind: "dot", c: "soft", hollow: true }].concat(d.list.some(o => o.past.length) ? [{ s: W < 420 ? "Real years" : "Each of the last ten real years", kind: "dot", c: "gold" }] : []));
      d.list.forEach((o, i) => { const y = 24 + i * h, c = o.cold ? "cool" : "hot", b = y + h * 0.62; p.text(0, y + h * 0.3, o.name, { c: "ink", bold: true, size: 13.5, halo: true }); p.text(W, y + h * 0.3, `${num(o.n)} (${num(o.a)}–${num(o.b)})`, { a: "end", c: "ink", size: 13.5, halo: true }); p.rect(x(o.a), b - 4, Math.max(3, x(o.b) - x(o.a)), 8, { c, o: 0.26, r: 4 }); for (const v of o.past) p.dot(x(clamp(v, 0, d.len)), b + 9, 2.4, { c: "gold", o: 0.8 }); p.dot(x(o.u), b, 5, { c: "soft", hollow: true }); p.dot(x(o.n), b, 6, { c, ring: "bg" });
        p.tip(0, y, W, h, `${o.name}: ${o.n} ${unit} this season, 8 seasons in 10 from ${o.a} to ${o.b}. Usually ${o.u}.${o.past.length ? ` The last ten years really had ${Math.round(Math.min(...o.past))} to ${Math.round(Math.max(...o.past))}.` : ""}`); });
    }],
    /* The next few weeks, one row each: usual (hollow), the forecast's middle (solid) and its range. Weeks too far ahead to call show only the usual range, in grey. */
    ahead: [(W, d) => d.list.length * 50 + 40, (p, W, H, d) => {
      const h = (H - 40) / d.list.length, all = d.list.flatMap(o => [o.a, o.b, o.u]), lo = d.hot ? Math.min(...all) - 0.5 : 0, hi = Math.max(...all) + (d.hot ? 0.5 : 1), x = scale(lo, hi, 8, W - 14), end = H - 20, c = d.hot ? "hot" : "teal", num = v => label(d.hot ? +v.toFixed(1) : Math.round(v)) + d.list[0].unit;
      for (const t of ticks(lo, hi, W < 420 ? 4 : 5)) { p.line([[x(t), 22], [x(t), end]], { c: "line" }); p.text(clamp(x(t), 8, W - 16), H - 5, label(t) + (d.hot ? "°" : ""), { a: "middle" }); }
      key(p, 0, 12, [{ s: "Forecast", kind: "dot", c }, { s: "Usual", kind: "dot", c: "soft", hollow: true }]);
      d.list.forEach((o, i) => { const y = 24 + i * h, b = y + h * 0.68; p.text(0, y + h * 0.32, o.name, { c: "ink", bold: true, size: 13.5, halo: true }); p.text(W, y + h * 0.32, o.say, { a: "end", c: o.blank ? "soft" : "ink", size: 13.5, halo: true }); p.rect(x(o.a), b - 4.5, Math.max(3, x(o.b) - x(o.a)), 9, { c: o.blank ? "soft" : c, o: o.blank ? 0.18 : 0.28, r: 4 }); p.dot(x(o.u), b, 5, { c: "soft", hollow: true }); if (!o.blank) p.dot(x(o.n), b, 6, { c, ring: "bg" });
        p.tip(0, y, W, h, `${o.name}: ${o.blank ? "too far ahead to call" : `about ${num(o.n)}`}, 8 in 10 from ${num(o.a)} to ${num(o.b)}. Usually ${num(o.u)}.`); });
    }],
    /* Single days: highs and lows with their ranges and the usual, over the chance of rain. */
    daily: [() => 320, (p, W, H, d) => {
      const n = d.list.length, x0 = 40, w = (W - x0) / n, X = i => x0 + (i + 0.5) * w, all = d.list.flatMap(o => o.r.slice(0, 8)), lo = Math.floor(Math.min(...all)) - 1, hi = Math.ceil(Math.max(...all)) + 2, y = scale(lo, hi, H - 116, 34), base = H - 42, wet = scale(0, 100, 0, 40), deg = v => minus(Math.round(v)) + "°", b = Math.min(12, w * 0.3);
      yAxis(p, x0 - 6, W, y, ticks(lo, hi, 5), v => label(v) + "°"); key(p, 0, 12, [{ s: "High", kind: "dot", c: "hot" }, { s: "Low", kind: "dot", c: "cool" }, { s: "Usual", c: "soft", w: 2 }, { s: W < 420 ? "Rain" : "Chance of rain", kind: "band", c: "teal", o: 0.7 }]); p.line([[x0 - 6, base], [W, base]], { c: "line" });
      d.list.forEach((o, i) => { const r = o.r, m = X(i); for (const [k, c] of [[0, "hot"], [4, "cool"]]) { p.rect(m - b / 2, y(r[k + 2]), b, y(r[k + 1]) - y(r[k + 2]), { c, o: 0.25, r: b / 2 }); p.line([[m - w * 0.36, y(r[k + 3])], [m + w * 0.36, y(r[k + 3])]], { c: "soft", w: 2, o: 0.7 }); p.dot(m, y(r[k]), 5, { c, ring: "bg" }); p.text(m, k ? y(r[5]) + 14 : y(r[2]) - 5, deg(r[k]), { a: "middle", c: "ink", bold: true, size: w < 38 ? 12 : 13.5, halo: true }); }
        p.rect(m - w * 0.3, base - wet(r[8]), w * 0.6, Math.max(1, wet(r[8])), { c: "teal", o: 0.7, r: 2 }); p.text(m, base - wet(r[8]) - 4, r[8] < 5 ? "<5%" : Math.round(r[8] / 5) * 5 + "%", { a: "middle", size: w < 38 ? 11 : 12.5, halo: true }); p.text(m, H - 23, o.day, { a: "middle", c: "ink", bold: true, size: w < 38 ? 11.5 : 13 }); p.text(m, H - 7, o.n, { a: "middle" });
        p.tip(m - w / 2, 20, w, H - 24, `${o.day} ${o.n}: high ${deg(r[0])} (${deg(r[1])} to ${deg(r[2])}), usually ${deg(r[3])}. Low ${deg(r[4])} (${deg(r[5])} to ${deg(r[6])}), usually ${deg(r[7])}. Chance of rain ${r[8]}%, usually ${r[9]}%`); });
    }],
    /* How often past forecasts picked the right side of usual, week by week. */
    trust: [() => 190, (p, W, H, d) => {
      const right = W - 62, x = scale(0, 3, 70, right - 24), y = scale(0.45, 0.9, H - 40, 22); yAxis(p, 38, right, y, [0.5, 0.6, 0.7, 0.8, 0.9], v => Math.round(v * 100) + "%", 0.5);
      for (const [v, c] of [[d.t, "hot"], [d.r, "teal"]]) { p.line(v.map((q, i) => [x(i), y(q)]), { c, w: 2.4 }); v.forEach((q, i) => p.dot(x(i), y(q), 5, { c, ring: "bg" })); }
      d.names.forEach((s, k) => { const X = x(k); p.text(X, H - 22, `Week ${k + 1}`, { a: "middle", c: "ink", bold: true }); if (W > 480) p.text(X, H - 6, s, { a: "middle" }); p.tip(X - 26, 20, 52, H - 60, `${s}: right side of usual ${Math.round(d.t[k] * 100)}% of the time for warmth, ${Math.round(d.r[k] * 100)}% for rain`); });
      ends(p, right - 10, [{ y: y(d.t[3]), s: "Warmth", c: "hot", bold: true }, { y: y(d.r[3]), s: "Rain", c: "teal", bold: true }], 15, 22, H - 34); p.text(44, y(0.5) + 14, "Coin toss");
    }],
    /* Hours of the day across, months down: how often each hour suits being outside. */
    clock: [() => 172, (p, W, H, d) => {
      const step = W < 560 ? 2 : 1, n = 24 / step, x0 = 40, w = (W - x0) / n, h = (H - 24) / d.rows.length, most = Math.max(...d.rows.flat()); d.rows.forEach((r, i) => { p.text(0, i * h + h / 2 + 4.5, d.months[i], { c: "ink", bold: true });
        for (let k = 0; k < n; k++) { const v = mean(r.slice(k * step, k * step + step)), t = Math.round(v * 100); p.rect(x0 + k * w + 1, i * h + 1, w - 2, h - 2, { c: "wash", r: 3 }); p.rect(x0 + k * w + 1, i * h + 1, w - 2, h - 2, { c: "teal", o: Math.max(0.02, v), r: 3 }); if (w > 19) p.text(x0 + (k + 0.5) * w, i * h + h / 2 + 4.5, t, { a: "middle", c: v > (p.dark ? 0.55 : 0.88) ? "bg" : "ink", size: w < 25 ? 11 : 12.5 }); p.tip(x0 + k * w, i * h, w, h, `${LONG[d.first + i]}, ${d.hour(k * step)} to ${d.hour(k * step + step)}: ${t}% of days`); } });
      for (let k = 0; k <= 24; k += W < 560 ? 6 : 3) p.text(x0 + k / step * w, H - 5, d.hour(k), { a: k === 0 ? "start" : k === 24 ? "end" : "middle" });
    }],
    /* Rain against what a green field would use, month by month. */
    water: [() => 210, (p, W, H, d) => {
      const hi = Math.max(...d.list.flatMap(o => [o.rain, o.thirst])) * 1.14, y = scale(0, hi, H - 24, 24), g = W / d.list.length, w = Math.min(46, g * 0.34); p.line([[0, H - 24], [W, H - 24]], { c: "line" }); key(p, 0, 12, [{ s: "Rain", kind: "band", c: "teal", o: 1 }, { s: "What a green field uses", kind: "band", c: "gold", o: 1 }]);
      d.list.forEach((o, i) => { const m = (i + 0.5) * g; [[o.rain, "teal", m - w - 1], [o.thirst, "gold", m + 1]].forEach(([v, c, X]) => { p.rect(X, y(v), w, Math.max(1, H - 24 - y(v)), { c, r: 3 }); p.text(X + w / 2, y(v) - 5, Math.round(v), { a: "middle", c: "ink", bold: true }); }); p.text(m, H - 7, LONG[o.m], { a: "middle" }); p.tip(i * g, 20, g, H - 44, `${LONG[o.m]}: ${Math.round(o.rain)} mm of rain on average, ${Math.round(o.thirst)} mm used`); });
    }],
    /* Where recent rain ranks on the place's own record, 0 for the driest and 100 for the wettest, over three stretches of time. */
    standing: [(W, d) => d.list.length * 46 + 30, (p, W, H, d) => {
      const h = (H - 30) / d.list.length, x = scale(0, 100, 0, W), Z = [[0, 5, "hot", 0.95], [5, 10, "hot", 0.6], [10, 30, "gold", 0.4], [30, 70, "line", 1], [70, 90, "teal", 0.35], [90, 100, "teal", 0.75]];
      d.list.forEach((o, i) => { const y = i * h, b = y + h * 0.66; p.text(0, y + h * 0.34, o.name, { c: "ink", bold: true, size: 13.5 }); p.text(W, y + h * 0.34, o.say, { a: "end", c: "ink", size: 13.5 }); for (const [a, z, c, op] of Z) p.rect(x(a) + 0.5, b - 5, x(z) - x(a) - 1, 10, { c, o: op === 1 ? 0 : op, r: 2 }); p.dot(clamp(x(o.v), 7, W - 7), b, 7.5, { c: "ink", ring: "bg" }); p.tip(0, y, W, h, `${o.name}: wetter than ${o.v}% of the same months on record`); });
      p.text(0, H - 8, "Driest on record"); p.text(x(50), H - 8, "Usual", { a: "middle" }); p.text(W, H - 8, "Wettest", { a: "end" });
    }],
    /* Twelve months of rain adding up: nine measured, three still to come, against past years and the drought line. */
    path: [() => 270, (p, W, H, d) => {
      const hi = Math.max(d.q90[11], d.ahead[2][2], d.sofar[8]) * 1.05, right = W - (W < 420 ? 74 : 112), x = scale(0, 11, 46, right), y = scale(0, hi, H - 26, 26), P = (v, k = 0) => v.map((t, i) => [x(i + k), y(t)]); yAxis(p, 40, right, y, ticks(0, hi, 4), v => v.toLocaleString("en-AU"));
      p.area(both(P(d.q90), P(d.q10)), { c: "soft", o: 0.16 }); p.line(P(d.q50), { c: "soft", w: 1.5, dash: [4, 3] }); const F = i => [d.sofar[8]].concat(d.ahead.map(q => q[i])); p.area(both(P(F(2), 8), P(F(0), 8)), { c: "teal", o: 0.28 }); p.line(P(F(1), 8), { c: "teal", w: 2.8 }); p.line(P(d.sofar), { c: "ink", w: 3 }); p.dot(x(8), y(d.sofar[8]), 5, { c: "ink", ring: "bg" });
      p.line([[x(8), y(d.low)], [x(11) + 6, y(d.low)]], { c: "hot", w: 2.2 }); ends(p, right + 10, [{ y: y(d.low), s: W < 420 ? "Drought" : `Drought line ${d.low}`, c: "hot", bold: true }, { y: y(d.ahead[2][1]), s: W < 420 ? "Middle" : `Middle ${d.ahead[2][1]}`, c: "ink", bold: true }, { y: y(d.q50[11]), s: "Usual" }], 16, 20, H - 26); d.months.forEach((m, i) => { if (W > 520 || i % 2 === 0 || i === 11 && false) p.text(x(i), H - 7, m, { a: "middle" }); });
      key(p, 40, 12, [{ s: "Measured", c: "ink", w: 3 }, { s: W < 420 ? "To come" : "Still to come", kind: "band", c: "teal", o: 0.4 }, { s: W < 420 ? "Past" : "8 past years in 10", kind: "band", c: "soft", o: 0.3 }]); d.months.forEach((m, i) => p.tip(x(i) - (x(1) - x(0)) / 2, 20, x(1) - x(0), H - 46, `By the end of ${m}: ${i < 9 ? Math.round(d.sofar[i]) + " mm so far" : `${d.ahead[i - 9][0]} to ${d.ahead[i - 9][2]} mm likely`}. Usually ${d.q50[i]} mm`));
    }],
    /* Every year's rain, with the drought years picked out. */
    yearly: [() => 200, (p, W, H, d) => {
      const pts = d.v.map((v, i) => ({ y: d.from + i, v })).filter(o => o.v !== null), hi = Math.max(...pts.map(o => o.v)) * 1.06, x = scale(d.from, d.from + d.v.length - 1, 50, W - 10), y = scale(0, hi, H - 24, 24), w = clamp((x(1) - x(0)) * 0.74, 1.5, 12); yAxis(p, 40, W, y, ticks(0, hi, 4), v => v.toLocaleString("en-AU"));
      for (const o of pts) { p.rect(x(o.y) - w / 2, y(o.v), w, H - 24 - y(o.v), { c: o.v < d.low ? "hot" : "teal", o: o.v < d.low ? 0 : 0.45, r: 1 }); p.tip(x(o.y) - (x(1) - x(0)) / 2, 20, x(1) - x(0), H - 44, `${o.y}: ${Math.round(o.v)} mm`); } p.line([[44, y(d.low)], [W, y(d.low)]], { c: "hot", w: 1.4, dash: [4, 3] }); const last = d.from + d.v.length - 1; for (let t = Math.ceil(d.from / 10) * 10; t < last - 3; t += W < 460 ? 20 : 10) p.text(x(t), H - 6, t, { a: "middle" }); p.text(W, H - 6, last, { a: "end", c: "ink", bold: true }); key(p, 40, 12, [{ s: "Drought year", kind: "band", c: "hot", o: 1 }, { s: "Other years", kind: "band", c: "teal", o: 0.45 }]);
    }],
    /* How often each hour suits a job. */
    hours: [() => 210, (p, W, H, d) => {
      const x = scale(0, 24, 0, W), hi = Math.max(0.1, ...d.v) * 1.15, y = scale(0, hi, H - 24, 14), top = d.v.indexOf(Math.max(...d.v)); p.line([[0, H - 24], [W, H - 24]], { c: "line" }); d.v.forEach((v, k) => { p.rect(x(k) + 1, y(v), x(1) - 2, H - 24 - y(v), { c: "teal", o: k === top ? 0 : 0.5, r: 2 }); p.tip(x(k), 0, x(1), H - 24, `${d.hour(k)} to ${d.hour(k + 1)}: ${Math.round(v * 100)}% of days`); });
      p.text(clamp(x(top + 0.5), 16, W - 16), y(d.v[top]) - 5, Math.round(d.v[top] * 100) + "%", { a: "middle", c: "ink", bold: true }); for (let k = 0; k <= 24; k += 6) p.text(x(k), H - 7, d.hour(k), { a: k === 0 ? "start" : k === 24 ? "end" : "middle" });
    }],
    budget: [(W, d) => d.list.length * 35, (p, W, H, d) => {
      const h = H / d.list.length, x = scale(0, d.list[0][1], 0, W - 62); d.list.forEach(([name, v, luck], i) => { const y = i * h; p.text(0, y + h * 0.4, name, { c: "ink", size: 13 }); p.rect(0, y + h * 0.55, Math.max(2, x(v)), h * 0.28, { c: luck ? "hot" : "cool", r: 3 }); p.text(Math.max(2, x(v)) + 7, y + h * 0.55 + h * 0.14 + 4.5, `± ${v < 0.05 ? "under 0.1" : v.toFixed(1)}°`, { bold: true, c: "ink" }); });
    }],
    honest: [() => 230, (p, W, H, d) => {
      const all = d.t.concat(d.r), x = scale(0.5, 1, 40, W - 10), y = scale(Math.min(0.3, ...all.map(b => b[1] - 0.05)), 1, H - 36, 20); yAxis(p, 34, W - 10, y, [0.25, 0.5, 0.75, 1].filter(v => y(v) <= H - 34), v => v * 100 + "%"); p.line([[x(0.5), y(0.5)], [x(1), y(1)]], { c: "ink", w: 1.4, dash: [4, 3] });
      for (const [list, c] of [[d.r, "cool"], [d.t, "hot"]]) { p.line(list.map(b => [x(b[0]), y(b[1])]), { c, w: 2 }); for (const b of list) { const r = clamp(3 + Math.log10(Math.max(b[2], 1)) * 1.1, 3.5, 7.5); p.dot(x(b[0]), y(b[1]), r, { c, ring: "bg" }); p.tip(x(b[0]) - 10, y(b[1]) - 10, 20, 20, `Said ${Math.round(b[0] * 100)}%, happened ${Math.round(b[1] * 100)}% of ${b[2].toLocaleString("en-AU")} times`); } }
      for (const v of [0.5, 0.6, 0.7, 0.8, 0.9, 1]) p.text(x(v), H - 20, v * 100 + "%", { a: v === 1 ? "end" : "middle" }); p.text((40 + W) / 2, H - 4, "Chance given", { a: "middle" }); key(p, 34, 11, [{ s: "Temperature", kind: "dot", c: "hot" }, { s: "Rain", kind: "dot", c: "cool" }, { s: "Perfect", c: "ink", w: 1.4, dash: [4, 3] }]);
    }]
  };
  /* The ribbon at the head of each page: one stripe for each season on the place's own record, blue for cool and red for warm, after Ed Hawkins's warming stripes. */
  const ribbon = R => { const v = R.stripes, m = v ? Math.max(...v.map(Math.abs)) * 0.8 : 1; return (v || Array.from({ length: 60 }, (_, i) => i / 29.5 - 1)).map(t => blend([[23, 62, 130], [73, 137, 214], [205, 224, 240], [250, 214, 196], [226, 78, 44], [122, 16, 14]], t / m).map(Math.round)); };
  /* Small line drawings for the cards, in a 24 by 24 box: lines, then dots [x, y, radius]. */
  const ring = (x, y, r, a = 0, b = 360) => Array.from({ length: 25 }, (_, i) => { const t = (a + (b - a) * i / 24) * Math.PI / 180; return [x + r * Math.cos(t), y + r * Math.sin(t)]; }), rays = (n, a, b, x = 12, y = 12) => Array.from({ length: n }, (_, i) => { const t = 2 * Math.PI * i / n - Math.PI / 2; return [[x + a * Math.cos(t), y + a * Math.sin(t)], [x + b * Math.cos(t), y + b * Math.sin(t)]]; });
  const ICON = { sun: [[ring(12, 12, 4.6), ...rays(8, 7.4, 10.6)]], school: [[[[1.5, 9], [12, 4], [22.5, 9], [12, 14], [1.5, 9]], [[6, 11.4], [6, 17], [9, 18.8], [12, 19.4], [15, 18.8], [18, 17], [18, 11.4]], [[22.5, 9], [22.5, 16]]]], ball: [[ring(12, 12, 9.5), [[12, 7.6], [16.2, 10.7], [14.6, 15.6], [9.4, 15.6], [7.8, 10.7], [12, 7.6]], [[12, 7.6], [12, 2.5]], [[16.2, 10.7], [21, 9]], [[14.6, 15.6], [17.6, 19.7]], [[9.4, 15.6], [6.4, 19.7]], [[7.8, 10.7], [3, 9]]]], party: [[[[3, 5.5], [21, 5.5], [21, 21], [3, 21], [3, 5.5]], [[3, 10], [21, 10]], [[8, 2.5], [8, 7]], [[16, 2.5], [16, 7]], [[8.3, 15.4], [11, 18], [15.8, 13]]]],
    crop: [[[[12, 22.5], [12, 6]], ...[7, 11.5, 16].flatMap(y => [[[12, y + 3.5], [7.8, y + 1.4], [7, y - 2.6], [11, y - 0.6], [12, y + 3.5]], [[12, y + 3.5], [16.2, y + 1.4], [17, y - 2.6], [13, y - 0.6], [12, y + 3.5]]]), [[12, 6], [10.4, 3.6], [12, 1], [13.6, 3.6], [12, 6]]]], cow: [[[[7.5, 7], [16.5, 7], [17, 13], [15.6, 20], [12, 21.8], [8.4, 20], [7, 13], [7.5, 7]], [[7.5, 8.6], [2.5, 7.6], [4, 11.4], [7.1, 11.6]], [[16.5, 8.6], [21.5, 7.6], [20, 11.4], [16.9, 11.6]], [[8.4, 7], [6, 4.6], [6.6, 2]], [[15.6, 7], [18, 4.6], [17.4, 2]], [[8.2, 16.6], [15.8, 16.6]]], [[10, 12, 0.8], [14, 12, 0.8], [10.6, 19, 0.7], [13.4, 19, 0.7]]], drop: [[[[12, 2], [7, 9.4], ...ring(12, 14.6, 6.6, 205, -25).map(q => q), [17, 9.4], [12, 2]]]], spray: [[[[2, 5], [22, 5]], ...[5, 12, 19].map(x => [[x, 5], [x, 9]])], [5, 12, 19].flatMap(x => [[x, 12.5, 0.9], [x - 1.8, 16.5, 0.9], [x + 1.8, 16.5, 0.9], [x, 20.5, 0.9]])], snow: [[...rays(6, 0, 10.5), ...rays(6, 6, 6).flatMap(([[x, y]]) => { const t = Math.atan2(y - 12, x - 12); return [-0.75, 0.75].map(e => [[x, y], [x + 3.4 * Math.cos(t + e), y + 3.4 * Math.sin(t + e)]]); })]] };
  const icon = (p, name) => { const [L, D = []] = ICON[name]; for (const l of L) p.line(l, { c: "hot", w: 1.5 }); for (const [x, y, r] of D) p.dot(x, y, r, { c: "hot" }); };
  const tall = (b, W) => DRAW[b.draw][0](W, b.data), split = s => s.split("**").map((t, i) => [t, i % 2 === 1]);

  // ---- on the page ----
  async function show(box, R, esc) {
    await loadCoast(); const dark = (c => c.length > 2 && +c[0] + +c[1] + +c[2] < 330)((getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [])), pencil = document.createElement("canvas").getContext("2d"), wide = (s, o = {}) => { pencil.font = `${o.bold ? 600 : 400} ${o.size || 12.5}px ${o.title ? "Archivo" : getComputedStyle(document.body).fontFamily}`; return pencil.measureText(s).width; };
    const W = Math.min(box.clientWidth || 340, 860), two = W >= 660, half = two ? (W - 32) / 2 : W; let n = 0;
    const svg = (b, w, what) => { const h = Math.round(tall(b, w)), p = svgPen(dark, wide); DRAW[b.draw][1](p, w, h, b.data, R); return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(what)}">${p.out.join("")}</svg>`; }, rich = t => split(t).map(([s, b]) => (b ? `<b>${esc(s)}</b>` : esc(s))).join("");
    const fig = (b, w) => `<figure>${`<figcaption><span>Figure ${++n}</span><b>${esc(b.title)}</b></figcaption>`}${svg(b, w, b.title + ". " + b.note)}<p class="note">${esc(b.note)}</p></figure>`;
    const block = { chances: b => b.list.map(c => svg({ draw: "chance", data: c }, W, `${c.a}, fair range ${c.band}`)).join("") + `<p class="note">${esc(b.note)}</p>`,
      stand: b => `<h3>${esc(b.title)}</h3><dl class="stand">${b.list.map(o => `<div><dt>${esc(o.big)}</dt><dd>${esc(o.text)}</dd></div>`).join("")}</dl>`,
      cards: b => `<div class="lives">${b.list.map(o => { const p = svgPen(dark, wide); icon(p, o.icon); return `<div><svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true">${p.out.join("")}</svg><div><h4>${esc(o.who)}</h4><strong>${esc(o.big)}</strong><p>${esc(o.text)}</p>${o.tip ? `<p class="note">${esc(o.tip)}</p>` : ""}</div></div>`; }).join("")}</div>`,
      tech: b => `<p class="hood">${rich(b.text)}</p>`, foot: b => `<p><b>${esc(b.text)}</b></p>`,
      table: b => `${b.title ? `<h3 style="margin-top:30px">${esc(b.title)}</h3>` : ""}<div class="wide"><table class="cmp seasontable${b.wide || b.cols ? " words" : ""}"><thead><tr>${b.head.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map((c, i) => (i ? `<td>${i === (b.strong ?? (b.wide ? 1 : 2)) ? `<b>${esc(c)}</b>` : esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join("")}</tr>`).join("")}</tbody></table></div>${b.note ? `<p class="note">${esc(b.note)}</p>` : ""}`,
      list: b => `<h3>${esc(b.title)}</h3><ul class="said">${b.items.map(o => `<li>${o.lead ? `<b>${o.url ? `<a href="${esc(o.url)}">${esc(o.lead)}</a>` : esc(o.lead)}.</b> ` : ""}${esc(o.text)}</li>`).join("")}</ul>${b.note ? `<p>${esc(b.note)}</p>` : ""}` };
    let out = `<section class="sky"><div id="skymap"></div><div class="skykey"><span>−3°</span><i></i><span>+3 °C</span></div><h1>The season ahead in ${esc(R.name)}</h1><p class="when">${esc(R.span)}</p><p class="lead">${esc(R.lead)}</p><p class="facts">${esc(R.facts)}. The map is the average of the forecast runs against the last eight years’.</p></section>${R.old ? `<p><b>${esc(R.old)}</b></p>` : ""}${R.borrowed ? `<p class="note">NOAA’s runs are taken from the nearest place on our list.</p>` : ""}`;
    for (const page of R.pages) {
      out += `<section class="leaf">${page.hero ? "" : `<div class="ribbon" aria-hidden="true">${ribbon(R).map(c => `<i style="background:rgb(${c})"></i>`).join("")}</div><p class="kick">${esc(page.kicker)}</p><h3 class="head">${esc(page.title)}</h3><p>${esc(page.intro)}</p>`}`;
      for (let i = 0; i < page.blocks.length; i++) { const b = page.blocks[i], c = page.blocks[i + 1]; if (b.kind !== "fig") out += block[b.kind](b); else if (b.half && c && c.half) { out += `<div class="pairs">${fig(b, half)}${fig(c, half)}</div>`; i++; } else out += fig(b, W); }
      out += "</section>";
    }
    box.innerHTML = out + `<div class="tipbox" hidden></div>`; const sky = worldMap(R, "t", 3, Math.min(1500, Math.round(W * 2)), { stops: GLOW, back: null, coast: "rgba(255,255,255,.6)" }); sky.setAttribute("role", "img"); sky.setAttribute("aria-label", `World map of forecast temperature, centred on ${R.name}`); box.querySelector("#skymap").append(sky);
    const tip = box.querySelector(".tipbox"), over = e => { const t = e.target.closest && e.target.closest("[data-tip]"); tip.hidden = !t; if (!t) return; tip.textContent = t.dataset.tip; const r = box.getBoundingClientRect(), q = t.getBoundingClientRect(), w = tip.offsetWidth; tip.style.left = clamp(q.left + q.width / 2 - r.left - w / 2, 0, Math.max(0, r.width - w)) + "px"; tip.style.top = Math.max(0, q.top - r.top - tip.offsetHeight - 6) + "px"; }; box.onpointermove = over; box.onpointerdown = over; box.onpointerleave = () => (tip.hidden = true);
  }

  // ---- as a PDF: A4, vector charts, real text, links that work ----
  let kit = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("The PDF maker did not load. Check the connection and try again.")); document.head.append(s); });
  const font = async f => { const r = await fetch(f); if (!r.ok) throw new Error("The PDF fonts did not load. Try again."); const b = new Uint8Array(await r.arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
  const loadKit = () => (kit ||= Promise.all([script("pdf/jspdf.umd.min.js"), font("pdf/report-regular.ttf"), font("pdf/report-semibold.ttf"), font("pdf/report-title.ttf")]).catch(e => { kit = null; throw e; }));
  async function pdf(R, address) {
    const [, plain, bold, title] = await loadKit(); await loadCoast(); const d = new root.jspdf.jsPDF({ unit: "mm", format: "a4", compress: true }), L = 18, W = 174, FULL = 660, U = W / FULL, GAP = 20, TOP = 18, END = 279, NIGHT = [20, 18, 27], C = Object.fromEntries(Object.entries(COLOUR).map(([k, v]) => [k, rgb(v[0])]));
    for (const [f, data, name, style] of [["r", plain, "S", "normal"], ["b", bold, "S", "bold"], ["t", title, "T", "normal"]]) { d.addFileToVFS(f + ".ttf", data); d.addFont(f + ".ttf", name, style); } d.setProperties({ title: `Season ahead: ${R.name}, ${R.span}`, author: "Weather maker", subject: "Season-ahead report" });
    let y = 0, dry = false, small = 1, n = 0; const high = pt => pt * 0.3528 * 1.3;
    /* Words, wrapped. o: size, c (colour), x, w, after, lead and url (bold, maybe linked, words to start with), title, bold. **Bold** parts are allowed. */
    const write = (text, o = {}) => {
      const s = (o.size || 9.5) * (o.title ? 1 : small), x = o.x ?? L, w = o.w || W, h = high(s) * (o.title ? 0.95 : 1), face = b => d.setFont(o.title ? "T" : "S", o.title ? "normal" : b ? "bold" : "normal"); d.setFontSize(s); face(false); const gap = d.getTextWidth(" "), words = (o.lead ? o.lead.split(" ").map((t, i, a) => [t + (i === a.length - 1 ? "." : ""), true, o.url]) : []).concat(split(text).flatMap(([t, b]) => t.split(" ").filter(Boolean).map(q => [q, b || o.bold]))), lines = [[]]; let a = 0;
      for (const [t, b, u] of words) { face(b); const q = d.getTextWidth(t); if (a + q > w && a) { lines.push([]); a = 0; } lines[lines.length - 1].push([t, b, u, a, q]); a += q + gap; }
      for (const line of lines) { y += h; if (!dry) for (const [t, b, u, a, q] of line) { face(b); d.setTextColor(...(u ? C.hot : o.c || C.ink)); d.text(t, x + a, y - h * 0.24); if (u) d.link(x + a, y - h, q, h, { url: u }); } } y += o.after ?? 1.5;
    };
    const fig = (b, x, w, grow, num) => { const u = w / (w < W ? (FULL - GAP) / 2 : FULL) , units = w / u, h = tall(b, units) * (["dials", "budget", "ninos", "ladder", "swarm", "counts", "standing", "ahead"].includes(b.draw) ? clamp(grow, 0.82, 1.1) : b.draw === "maps" ? clamp(grow, 0.86, 1.05) : grow); write(b.title, { x, w, size: 10.5, title: true, after: 0.8, }); if (!dry) DRAW[b.draw][1](pdfPen(d, x, y, u), units, h, b.data, R); y += h * u + 0.6; write(`**Figure ${num}.** ${b.note}`, { x, w, size: 8.2, c: C.soft, after: 0 }); };
    const block = {
      chances: (b, g) => { for (const c of b.list) { if (!dry) DRAW.chance[1](pdfPen(d, L, y, U), FULL, 74, c); y += 74 * U + 1.5; } write(b.note, { size: 9, c: C.soft, after: 3 * g }); },
      stand: (b, g) => { write(b.title, { size: 14, title: true, after: 1.5 }); for (const o of b.list) { if (!dry) { d.setDrawColor(...C.line); d.setLineWidth(0.25); d.line(L, y, L + W, y); } const y0 = y, row = 12.5 * g; let hold = 0; dryRun(() => { const a = y; write(o.text, { x: L + 50, w: W - 50, size: 10.5, after: 0 }); hold = y - a; y = a; }); d.setFont("T", "normal"); d.setFontSize(19); while (d.getTextWidth(o.big) > 46) d.setFontSize(d.getFontSize() - 0.5); if (!dry) { d.setTextColor(...C.hot); d.text(o.big, L, y + row * 0.68); } y += (row - hold) / 2; write(o.text, { x: L + 50, w: W - 50, size: 10.5, after: 0 }); y = y0 + row; } },
      cards: (b, g) => { const w = (W - 8) / 2; for (let i = 0; i < b.list.length; i += 2) { const y0 = y; let low = y; b.list.slice(i, i + 2).forEach((o, j) => { const x = L + j * (w + 8), q = { x: x + 11, w: w - 11 }; y = y0; if (!dry) icon(pdfPen(d, x, y + 1, 8 / 24), o.icon); write(o.who, { ...q, size: 8.5, bold: true, c: C.soft, after: 0 }); write(o.big, { ...q, size: 14, title: true, after: 0.6 }); write(o.text, { ...q, size: 9, after: 0.5 }); if (o.tip) write(o.tip, { ...q, size: 8.4, c: C.soft, after: 0 }); low = Math.max(low, y); }); y = low + 3 * g; } },
      tech: b => { const y0 = y; dryRun(() => { y += 2.4; write(b.text, { x: L + 5, w: W - 10, size: 9 }); y += 1; }); const h = y - y0; y = y0; if (!dry) { d.setFillColor(...C.wash); d.rect(L, y, W, h, "F"); d.setFillColor(...C.hot); d.rect(L, y, 1, h, "F"); } y += 2.4; write(b.text, { x: L + 5, w: W - 10, size: 9 }); y += 1; }, foot: b => write(b.text, { bold: true, size: 9 }),
      table: b => { const X = b.cols || (b.wide ? [0, 44, 76] : [0, 62, 96, 132]), row = (r, c, strong) => { const h = 5.4 * small; if (!dry) { d.setFontSize(9.5 * small); d.setTextColor(...c); r.forEach((t, i) => { d.setFont("S", i === strong ? "bold" : "normal"); d.text(t, L + X[i], y + h * 0.7); }); d.setDrawColor(...C.line); d.setLineWidth(0.2); d.line(L, y + h, L + W, y + h); } y += h; }; if (b.title) write(b.title, { size: 10.5, title: true, after: 0.8 }); row(b.head, C.soft, -1); for (const r of b.rows) row(r, C.ink, b.strong ?? (b.wide ? 1 : 2)); y += 1; if (b.note) write(b.note, { size: 8.2, c: C.soft }); },
      list: b => { write(b.title, { size: 11, title: true, after: 0.6 }); for (const o of b.items) { if (!dry) { d.setFillColor(...C.hot); d.circle(L + 1, y + high(9 * small) * 0.55, 0.55, "F"); } write(o.text, { x: L + 4, w: W - 4, size: 9, lead: o.lead, url: o.url, after: 0.5 }); } if (b.note) write(b.note, { size: 9, bold: true, after: 0 }); }
    };
    function dryRun(f) { const was = dry; dry = true; f(); dry = was; }
    const lay = (page, g) => { let k = n; if (!page.hero) { write(page.kicker, { size: 9, c: C.hot, bold: true, after: 0 }); write(page.title, { size: 21, title: true, after: 0.8 }); write(page.intro, { size: 10.5, c: C.soft, after: 2.5 }); }
      for (let i = 0; i < page.blocks.length; i++) { const b = page.blocks[i], c = page.blocks[i + 1]; if (b.kind !== "fig") block[b.kind](b, g); else if (b.half && c && c.half) { const w = (W - GAP * U) / 2, y0 = y; fig(b, L, w, g, ++k); const y1 = y; y = y0; fig(c, L + w + GAP * U, w, g, ++k); y = Math.max(y, y1); i++; } else fig(b, L, W, g, ++k); y += 3.2; } return k; };
    const hero = () => { const h = 128, mw = 184, mh = mw * YM / XM; d.setFillColor(...NIGHT); d.rect(0, 0, 210, h, "F"); d.addImage(worldMap(R, "t", 3, 1800, { stops: GLOW, back: NIGHT, coast: "rgba(255,255,255,.6)" }).toDataURL("image/jpeg", 0.92), "JPEG", (210 - mw) / 2, 6, mw, mh, undefined, "FAST");
      const x0 = 139; for (let i = 0; i < 40; i++) { d.setFillColor(...blend(GLOW, i / 39 * 2 - 1).map(Math.round)); d.rect(x0 + i * 0.75, 101, 0.85, 1.6, "F"); } d.setFont("S", "normal"); d.setFontSize(8); d.setTextColor(200, 195, 206); d.text("−3°", x0 - 1.5, 102.5, { align: "right" }); d.text("+3 °C", x0 + 31.5, 102.5); d.text("Season-ahead report", L, 102.5);
      let s = 28; d.setFont("T", "normal"); d.setFontSize(s); const t = `${R.name}`, sub = R.span; while (s > 13 && d.getTextWidth(t) > W) d.setFontSize(--s); d.setTextColor(255, 255, 255); d.text(t, L, 113); d.setFontSize(12); d.setTextColor(255, 190, 150); d.text(sub, L, 119.5); d.setFont("S", "normal"); d.setFontSize(8.5); d.setTextColor(200, 195, 206); d.text(`${R.facts}. Outlooks read ${R.issued}.`, L, 124.8); return h; };
    R.pages.forEach((page, i) => {
      if (i) d.addPage(); const start = page.hero ? hero() + 3 : TOP - 5, size = g => { let h = 0; dryRun(() => { y = start; if (page.hero) opening(); lay(page, g); h = y; }); return h; }, opening = () => { write(R.lead, { size: 13.5, title: true, after: 2 }); if (R.old) write(R.old, { bold: true }); if (R.borrowed) write("NOAA’s runs are taken from the nearest place on our list.", { size: 8.5, c: C.soft }); };
      let g = 0; for (small = 1; !g; small -= 0.03) { const least = small < 0.85 ? 0.45 : page.hero ? 0.8 : 0.56; if (size(least) > END && small > 0.85) continue; let a = least, b = page.hero ? 1.15 : 1.6; if (size(b) <= END) a = b; else for (let k = 0; k < 9; k++) { const c = (a + b) / 2; if (size(c) <= END) a = c; else b = c; } g = a; break; }
      if (!page.hero) { const v = ribbon(R), w = 210 / v.length; v.forEach((c, k) => { d.setFillColor(...c); d.rect(k * w, 0, w + 0.15, 7, "F"); }); }
      y = start; if (page.hero) opening(); n = lay(page, g); small = 1; root.Season.fit = (root.Season.fit || []).slice(-11).concat([[i + 1, +g.toFixed(2), Math.round(y)]]);
    });
    const N = d.getNumberOfPages(); for (let i = 1; i <= N; i++) { d.setPage(i); d.setFont("S", "normal"); d.setFontSize(8.5); d.setTextColor(...C.soft); d.textWithLink("Made with Weather maker, by Jay Stein, built with Claude", L, 288, { url: address }); d.text(`${R.name}, ${R.span}   ${i} of ${N}`, L + W, 288, { align: "right" }); }
    return d.output("blob");
  }
  Object.assign(root.Season, { show, pdf });
})(typeof self !== "undefined" ? self : globalThis);
