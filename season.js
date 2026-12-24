/* The season-ahead report: what the next three months may bring at one place, where that comes from, and its limits.
 * worker.js simulates the season in three climates (1991 to 2020, today, and the season ahead). This file turns the result into one report, and draws that report twice: on the page and as a PDF.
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

  /* m: the worker's answer. lean: how far each month of the year leans, deg C and share of rain. */
  function report(city, name, m, official, lean, today) {
    const [past, usual, next] = m.climates.map(widen), months = official.months, span = `${LONG[months[0]]} to ${LONG[months[months.length - 1]]} ${official.year}`, temp = c => c.hi.map((v, i) => (v + c.lo[i]) / 2), root3 = v => v.map(Math.cbrt);
    const tropic = Math.abs(city.lat) <= 23.5, warm = chance(temp(past), temp(next)), extra = chance(temp(usual), temp(next)), dryTime = mean(usual.rain) < 15, wet = dryTime ? null : chance(root3(past.rain), root3(next.rain));
    const lead = warm >= 0.575 ? `${name} is ${warm >= 0.775 ? "very likely" : "more likely than not"} to have a warmer season than its 1991–2020 average.` : warm <= 0.425 ? `${name} is more likely than not to have a cooler season than its 1991–2020 average.` : `${name} has roughly even chances of a warmer or cooler season than its 1991–2020 average.`;
    const rainy = dryTime ? "Rain is rare there at this time of year, so there is no rain outlook." : wet >= 0.575 ? "Rain leans wetter than usual." : wet <= 0.425 ? "Rain leans drier than usual." : "Rain could go either way.";
    const nowGap = near(extra * 100), why = Math.abs(nowGap - near(warm * 100)) >= 10 && warm > extra ? `${extra < 0.5 || warm < 0.575 ? "Long-term warming lifts that chance." : extra < 0.5 + (warm - 0.5) / 2 ? "Most of that is long-term warming." : "Part of that is long-term warming."} Against the climate of the last few years, the chance of a warmer season is ${odds(extra)}.` : "";

    // the table: what people notice, so extremes and counts before averages
    const rows = [], row = (label, k, unit, show = whole) => { const u = show(at(usual[k], 0.5)), n = show(at(next[k], 0.5)), a = show(at(next[k], 0.1)), b = show(at(next[k], 0.9)); rows.push({ label, usual: u + unit, next: n + unit, range: a === b ? n + unit : `${a} to ${b}${unit}` }); };
    row("Hottest day", "top", " °C");
    const mark = ["h40", "h35", "h30", "h25"].find(k => mean(usual[k]) >= 4) || (mean(usual.h25) >= 0.5 ? "h25" : null); if (mark) row(`Days at ${mark.slice(1)} °C or more`, mark, "");
    row("Coldest night", "low", " °C"); if (mean(usual.frost) >= 1) row("Nights at or below 0 °C", "frost", ""); else if (mean(usual.warm) >= 4) row("Nights that stay above 20 °C", "warm", "");
    row(mean(usual.frost) >= 5 ? "Rain and melted snow" : "Rain", "rain", " mm", v => whole(v >= 100 ? Math.round(v / 10) * 10 : v)); row("Wettest day", "soak", " mm");
    row("Average daily high", "hi", " °C", v => minus(v.toFixed(1))); row("Average nightly low", "lo", " °C", v => minus(v.toFixed(1)));

    const words = (t, r) => { const a = Math.abs(t) < 0.15 ? "No clear lean in temperature" : `About ${Math.abs(t).toFixed(1)} °C ${t > 0 ? "warmer" : "cooler"} than recent years`, b = Math.abs(r) < 0.05 ? "no clear lean in rain" : `about ${Math.round(Math.abs(r) * 100)}% ${r > 0 ? "more" : "less"} rain`; return `${a}, ${b}.`; };
    const later = [[3, 4, 5], [6, 7, 8]].map(q => { const total = q.reduce((s, k) => s + city.numbers.rain[k], 0); return { when: `${LONG[q[0]]} to ${LONG[q[2]]}`, say: words(mean(q.map(k => lean.temp[k])), total < 15 ? 0 : q.reduce((s, k) => s + lean.rain[k] * city.numbers.rain[k], 0) / total) }; });

    const here = official.here.filter(o => covers(o, city)), side = p => (p >= 0.575 ? 1 : p <= 0.425 ? -1 : 0), t = side(warm), r = wet === null ? null : side(wet), said = k => { const s = here.map(o => o[k]).filter(Boolean); return s.length ? s[0] : 0; }, ow = said("warm") || (city.country === "Antarctica" || city.country === "United States" ? 0 : 1), or = said("wet");
    const compare = []; if (ow) compare.push(t === ow ? "This page leans the same way on temperature." : t === -ow ? "This page leans the other way on temperature, so be extra careful with it." : "This page sees no clear lean in temperature."); if (or && r !== null) compare.push(r === or ? "It leans the same way on rain." : r === -or ? "It leans the other way on rain, so treat the rain as undecided." : "It sees no clear lean in rain."); 
    const age = Math.floor((today - Date.parse(official.read)) / 864e5), issued = new Date(official.read).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

    return {
      name, span, issued, old: age > 40 ? `This report uses outlooks read ${age} days ago. Newer ones will be better.` : "", lead: `${lead} ${rainy}`, why, tropic,
      chances: [{ a: "Warmer", b: "Cooler", p: warm }].concat(wet === null ? [] : [{ a: "Wetter", b: "Drier", p: wet, rain: true }]),
      rows, rowsNote: "“Usual” is today’s climate. “This season” is the middle of 120 made-up seasons that lean the way the outlooks do, and 8 in 10 of them fall inside the range.",
      later, official: here.concat(official.world), compare: compare.join(" "),
      from: [
        { t: "Regional forecasts", s: `40 runs of NOAA’s CFSv2 model, started ${official.runs}, compared with its December forecasts of the eight years before.`, u: "https://registry.opendata.aws/noaa-cfs/" },
        { t: "Past El Niños", s: "What El Niño years since 1959 did to temperature and rain here, scaled to the El Niño NOAA expects. Rain relies on this alone.", u: "https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso/roni/probabilities/" },
        { t: "Long-term warming", s: "The Met Office’s 2027 forecast for the world, turned into local warming with climate models (IPCC, CMIP6).", u: "https://www.metoffice.gov.uk/about-us/news-and-media/media-centre/weather-and-climate-news/2026/2027-heading-for-a-global-temperature-record" },
        { t: "Local weather", s: "The usual pattern comes from half-hourly airport reports (NOAA) and rain gauges. The page then makes 120 possible seasons from it.", u: "https://www.ncei.noaa.gov/products/land-based-station/integrated-surface-database" }
      ],
      limits: [
        "It shifts the odds. It can’t say what any day, week or storm will bring, and an unlikely season still happens.",
        tropic ? "We tested the temperature chances on 2019 to 2026. Near the equator, January to March chances of 60% to 70% came true about 7 times in 10." : "We tested the temperature chances on 2019 to 2026. This far from the equator, January to March forecasts showed almost no skill. We halve the lean for that reason, and most of what is left is long-term warming.",
        "Rain is harder. Over 2019 to 2026 the few strong rain leans did come true more often than not, but that is a short test with only one strong El Niño in it.",
        "This El Niño is among the strongest on record, so past ones may be a poor guide.",
        "One seasonal model is used. Forecast centres blend many, so trust them first where they disagree with this page.",
        "Temperatures follow airport reports. Official highs average about 0.5 °C more in summer, and cities can be warmer at night.",
        "Cyclones, floods, fires and air quality are not covered."
      ],
      foot: "This is an independent project, not an official forecast. For warnings and decisions about safety, use your national weather service."
    };
  }

  // ---- on the page ----
  function html(R, esc) {
    const link = (u, t) => `<a href="${esc(u)}">${esc(t)}</a>`, bar = c => { const p = near(c.p * 100), [u, v] = pair(c.p); return `<div class="chance${c.rain ? " rain" : ""}"><div><b>${c.a} ${u}</b><b>${c.b} ${v}</b></div><i role="img" aria-label="${c.a} ${u}, ${c.b.toLowerCase()} ${v}"><u style="width:${p}%"></u></i></div>`; };
    return `${R.old ? `<p><b>${esc(R.old)}</b></p>` : ""}<p class="big">${esc(R.lead)}</p><h3>Chances against the 1991–2020 average</h3>${R.chances.map(bar).join("")}${R.why ? `<p>${esc(R.why)}</p>` : ""}
<h3 class="gap">What the season could look like</h3><table class="cmp seasontable"><thead><tr><th></th><th>Usual</th><th>This season</th><th>8 in 10 range</th></tr></thead><tbody>${R.rows.map(r => `<tr><th scope="row">${esc(r.label)}</th><td>${r.usual}</td><td><b>${r.next}</b></td><td>${r.range}</td></tr>`).join("")}</tbody></table><p class="note">${esc(R.rowsNote)}</p>
<h3 class="gap">Further ahead</h3>${R.later.map(l => `<p><b>${l.when}:</b> ${esc(l.say)}</p>`).join("")}<p class="note">The further ahead, the weaker the guide.</p>
<h3 class="gap">What the official forecasters say</h3><ul class="said">${R.official.map(o => `<li><b>${link(o.url, o.who)}</b>, ${esc(o.date)}. ${esc(o.say)}</li>`).join("")}</ul>${R.compare ? `<p>${esc(R.compare)}</p>` : ""}
<h3 class="gap">Where this comes from</h3><ul class="said">${R.from.map(f => `<li><b>${link(f.u, f.t)}.</b> ${esc(f.s)}</li>`).join("")}</ul>
<h3 class="gap">Limitations</h3><ul class="said">${R.limits.map(l => `<li>${esc(l)}</li>`).join("")}</ul><p><b>${esc(R.foot)}</b></p>`;
  }

  // ---- as a PDF: A4, real text, links that work ----
  let kit = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("The PDF maker did not load. Check the connection and try again.")); document.head.append(s); });
  const font = async f => { const r = await fetch(f); if (!r.ok) throw new Error("The PDF fonts did not load. Try again."); const b = new Uint8Array(await r.arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
  const loadKit = () => (kit ||= Promise.all([script("pdf/jspdf.umd.min.js"), font("pdf/report-regular.ttf"), font("pdf/report-semibold.ttf")]).catch(e => { kit = null; throw e; }));
  async function pdf(R, address) {
    const [, plain, bold] = await loadKit(), d = new root.jspdf.jsPDF({ unit: "mm", format: "a4", compress: true }), L = 18, W = 174, INK = [28, 26, 31], SOFT = [96, 91, 102], HOT = [194, 51, 28], COOL = [45, 98, 184], RULE = [222, 218, 224];
    d.addFileToVFS("r.ttf", plain); d.addFont("r.ttf", "S", "normal"); d.addFileToVFS("b.ttf", bold); d.addFont("b.ttf", "S", "bold"); d.setProperties({ title: `Season ahead: ${R.name}, ${R.span}`, author: "Weather maker", subject: "Season-ahead report" });
    let y = 20; const high = pt => pt * 0.3528 * 1.32, need = h => { if (y + h > 276) { d.addPage(); y = 20; } };
    const write = (text, o = {}) => {   // o: size, bold, colour, x, width, after, lead (bold words the text starts with), url
      const s = o.size || 10, x = o.x ?? L, w = o.width || W, h = high(s); d.setFontSize(s); d.setTextColor(...(o.colour || INK));
      const parts = (o.lead ? o.lead.split(" ").map(t => [t, "bold", o.url]) : []).concat(text.split(" ").map(t => [t, o.bold ? "bold" : "normal"])), lines = [[]]; let at = 0;
      const wide = (t, b) => { d.setFont("S", b); return d.getTextWidth(t); }, gap = wide(" ", "normal");
      for (const [t, b, u] of parts) { const n = wide(t, b); if (at + n > w && at) { lines.push([]); at = 0; } lines[lines.length - 1].push([t, b, u, at, n]); at += n + gap; }
      for (const line of lines) { need(h); y += h; for (const [t, b, u, a, n] of line) { d.setFont("S", b); d.setTextColor(...(u ? HOT : o.colour || INK)); d.text(t, x + a, y - h * 0.24); if (u) d.link(x + a, y - h, n, h, { url: u }); } }
      y += o.after ?? 1.5;
    };
    const head = t => { need(24); y += 3.5; write(t, { size: 13, bold: true, after: 1 }); }, dot = (text, o) => { need(high(10) * 2); d.setFillColor(...HOT); d.circle(L + 1, y + high(10) * 0.58, 0.6, "F"); write(text, Object.assign({ x: L + 4.5, width: W - 4.5, after: 1 }, o)); };
    write("Season-ahead report", { size: 10, colour: SOFT, after: 0 }); write(`${R.name}, ${R.span}`, { size: 21, bold: true, after: 0.5 }); write(`From outlooks read on ${R.issued}. Not an official forecast.`, { colour: SOFT, after: 3 });
    if (R.old) write(R.old, { bold: true }); write(R.lead, { size: 13, after: 2 });
    head("Chances against the 1991–2020 average");
    for (const c of R.chances) { const p = near(c.p * 100), [u, v] = pair(c.p); need(13); d.setFont("S", "bold"); d.setFontSize(10); d.setTextColor(...INK); d.text(`${c.a} ${u}`, L, y + 4); d.text(`${c.b} ${v}`, L + W, y + 4, { align: "right" }); d.setFillColor(...RULE); d.rect(L, y + 5.5, W, 3.2, "F"); d.setFillColor(...(c.rain ? COOL : HOT)); d.rect(L, y + 5.5, W * p / 100, 3.2, "F"); y += 12; }
    if (R.why) write(R.why);
    head("What the season could look like"); need(8 + R.rows.length * 6.2); const X = [L, L + 72, L + 104, L + 140], cells = (v, b, c) => { v.forEach((t, i) => { d.setFont("S", b[i] ? "bold" : "normal"); d.setFontSize(10); d.setTextColor(...c); d.text(t, X[i], y + 4.3); }); y += 6.2; d.setDrawColor(...RULE); d.setLineWidth(0.2); d.line(L, y, L + W, y); };
    cells(["", "Usual", "This season", "8 in 10 range"], [0, 0, 0, 0], SOFT); for (const r of R.rows) cells([r.label, r.usual, r.next, r.range], [0, 0, 1, 0], INK); y += 1.5; write(R.rowsNote, { size: 9, colour: SOFT });
    head("Further ahead"); for (const l of R.later) write(l.say, { lead: l.when + ":" }); write("The further ahead, the weaker the guide.", { size: 9, colour: SOFT });
    head("What the official forecasters say"); for (const o of R.official) dot(`${o.date}. ${o.say}`, { lead: o.who + ",", url: o.url }); if (R.compare) write(R.compare);
    head("Where this comes from"); for (const f of R.from) dot(f.s, { lead: f.t + ".", url: f.u });
    head("Limitations"); for (const l of R.limits) dot(l); y += 1; write(R.foot, { bold: true }); 
    const n = d.getNumberOfPages(); for (let i = 1; i <= n; i++) { d.setPage(i); d.setFont("S", "normal"); d.setFontSize(8.5); d.setTextColor(...SOFT); d.textWithLink("Made with Weather maker, by Jay Stein, built with Claude", L, 287, { url: address }); d.text(`${i} of ${n}`, L + W, 287, { align: "right" }); }
    return d.output("blob");
  }

  root.Season = { report, html, pdf, chance };
  if (typeof module !== "undefined") module.exports = root.Season;
})(typeof self !== "undefined" ? self : globalThis);
