/* "Real or made up?": two weeks that really happened beside two weeks the model made, for the same place and dates. Which is which?
 * Both are shown the same way, so the drawing gives nothing away: whole degrees, rain of 1 mm or more in whole millimetres, and the same usual warmth. */
function makeGame(o) {
  "use strict";
  const { $, esc, at, num, date, say, heat } = o, DAYS = 14, BACK = 20, LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  let P = null, made = null, round = null, used = [], score = { right: 0, of: 0, run: 0 };
  const minus = v => String(v).replace("-", "−"), mean = v => v.reduce((a, b) => a + b, 0) / v.length, pick = n => Math.floor(Math.random() * n);

  /* Days of the year, 0 to 364, with 29 February counted as the 28th. */
  const ORD = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334], ord = d => ORD[d.getUTCMonth()] + Math.min(d.getUTCDate(), d.getUTCMonth() === 1 ? 28 : 31) - 1;
  /* The usual high and low around a day of the year, in the records and in the made-up years. */
  function usual(list, day) { const v = list.filter(r => { const g = Math.abs(r.o - day); return Math.min(g, 365 - g) <= 20; }); return v.length < 60 ? null : [mean(v.map(r => r.hi)), mean(v.map(r => r.lo))]; }
  /* Every day of the last twenty years on record, and every made-up day. */
  function gather() {
    const y1 = date(P.last).getUTCFullYear(), real = new Map(), a = num(y1 - BACK, 0, 1);
    for (let t = a; t <= P.last; t++) { const r = at(t); if (r) real.set(t, { t, o: ord(date(t)), hi: r.hi, lo: r.lo, rain: r.rain, s: r.s }); }
    const zero = Date.UTC(made.year, 0, 1) / 864e5, fake = Array.from(made.hi, (hi, i) => ({ t: zero + i, o: ord(date(zero + i)), hi, lo: made.lo[i], rain: made.rain[i] }));
    P.real = real; P.list = [...real.values()]; P.fake = fake; P.starts = [...real.keys()].filter(t => { const s = real.get(t).s; let gone = 0; for (let i = 0; i < DAYS; i++) { const r = real.get(t + i); if (!r || r.s !== s) gone++; } return gone <= 2; });   // one station throughout, with up to two days missing
  }
  /* A day missing from the records is left out of both charts. */
  function deal() {
    for (let go = 0; go < 60; go++) {
      const t = P.starts[pick(P.starts.length)]; if (go < 40 && used.some(u => Math.abs(u - t) < 60)) continue;
      const s = P.real.get(t).s, A = Array.from({ length: DAYS }, (_, i) => { const r = P.real.get(t + i); return r && r.s === s ? r : null; }), mid = (A[0].o + 7) % 365, there = usual(P.list, mid), here = usual(P.fake, mid), S = P.fake.map((r, i) => i).filter(i => P.fake[i].o === A[0].o && i + DAYS <= P.fake.length); if (!there || !here || !S.length) continue;
      const k = S[pick(S.length)], B = P.fake.slice(k, k + DAYS), wet = A.every(r => !r || r.rain !== null), shape = (v, up) => v.map((r, i) => { if (!A[i]) return null; const lo = Math.round(r.lo + up[1]); return { hi: Math.max(lo, Math.round(r.hi + up[0])), lo, rain: wet ? Math.round(r.rain) >= 1 ? Math.round(r.rain) : 0 : null }; });
      used = used.concat(t).slice(-12); return { t, wet, real: shape(A, [0, 0]), fake: shape(B, [there[0] - here[0], there[1] - here[1]]), side: pick(2), guess: null };
    }
    return null;
  }

  // ---- drawing ----
  function chart(v, other, wet, name) {
    const all = v.concat(other).filter(Boolean), few = k => v.map(r => (r ? minus(r[k]) : "no reading")).join(", "), top = Math.max(...all.map(r => r.hi)), low = Math.min(...all.map(r => r.lo)), most = Math.max(10, ...all.map(r => r.rain || 0)), H = wet ? 232 : 176, Y = t => 24 + (top - t) / Math.max(4, top - low) * 128, w = 320 / DAYS;
    const bars = v.map((r, i) => { if (!r) return `<text class="lo" x="${(i * w + w / 2).toFixed(1)}" y="92">?</text>`; const x = i * w + w / 2, y = Y(r.hi), h = Math.max(3, Y(r.lo) - y); return `<rect x="${(x - 6.5).toFixed(1)}" y="${y.toFixed(1)}" width="13" height="${h.toFixed(1)}" rx="3" fill="${heat(r.hi)}"/><text x="${x.toFixed(1)}" y="${(y - 5).toFixed(1)}">${minus(r.hi)}</text><text class="lo" x="${x.toFixed(1)}" y="${(y + h + 13).toFixed(1)}">${minus(r.lo)}</text>`; }).join("");
    const rain = wet ? `<line x1="0" x2="320" y1="214" y2="214" stroke="var(--line)"/>` + v.map((r, i) => { const x = i * w + w / 2, h = r.rain ? 3 + 24 * Math.min(1, r.rain / most) : 0; return r && r.rain ? `<rect x="${(x - 6.5).toFixed(1)}" y="${(214 - h).toFixed(1)}" width="13" height="${h.toFixed(1)}" fill="var(--cool)"/><text class="mm" x="${x.toFixed(1)}" y="228">${r.rain}</text>` : ""; }).join("") : "";
    return `<svg viewBox="0 0 320 ${H}" role="img" aria-label="${name}. Highs in °C: ${few("hi")}. Lows: ${few("lo")}.${wet ? ` Rain in mm: ${few("rain")}.` : ""}">${bars}${rain}</svg>`;
  }
  const span = t => { const a = date(t), b = date(t + DAYS - 1); return a.getUTCMonth() === b.getUTCMonth() ? `${a.getUTCDate()} to ${b.getUTCDate()} ${LONG[b.getUTCMonth()]}` : `${a.getUTCDate()} ${LONG[a.getUTCMonth()]} to ${b.getUTCDate()} ${LONG[b.getUTCMonth()]}`; };
  function tally() {
    const { right, of, run } = score; if (!of) return "";
    const share = right / of; return `<b>${right} right out of ${of}.</b> ${of < 8 ? (run > 2 ? `That’s ${run} in a row.` : "") : share >= 0.75 ? "You have a real eye for weather." : share >= 0.6 ? "Better than a coin toss." : share > 0.4 ? "A coin toss would do about as well, which means the made-up weather is hard to tell apart." : "The made-up weather is fooling you."}`;
  }
  function draw() {
    const R = round, sides = R.side ? [R.fake, R.real] : [R.real, R.fake], done = R.guess !== null; $("gmhead").textContent = `${P.name}, ${span(R.t)}`;
    $("gmnote").textContent = `Each bar runs from the day’s low to its high, °C.${R.wet ? " Blue is rain, mm." : ""}${R.real.includes(null) ? " A question mark is a day with no reading, left out of both." : ""}`;
    $("gmduel").innerHTML = sides.map((v, i) => { const real = i === R.side, n = "AB"[i]; return `<div class="card${done ? (real ? " real" : " fake") : ""}"><h3>${n}${done ? (real ? `: real, ${date(R.t + DAYS - 1).getUTCFullYear()}` : ": made up") : ""}</h3>${chart(v, sides[1 - i], R.wet, "Weather " + n)}${done ? (real ? `<button data-see="1">See those days</button>` : "") : `<button class="main" data-pick="${i}">${n} really happened</button>`}</div>`; }).join("");
    $("gmsay").innerHTML = done ? `<b>${R.guess === R.side ? "Yes, you got it." : "No, that one was made up."}</b> ${"AB"[R.side]} is what was measured from ${say(R.t)}.` : ""; $("gmscore").innerHTML = tally(); $("gmend").hidden = !done;
  }
  function next() { round = deal(); const ok = !!round; $("gmplay").hidden = !ok; $("gmwait").hidden = ok; if (!ok) { $("gmwait").textContent = `There aren’t enough recent daily records at ${P.name} for this game. Try a bigger town.`; return; } draw(); }
  function begin() { if (!P || !made || made.key !== P.key) return; gather(); used = []; if (P.starts.length < 100) { round = null; P.starts = []; $("gmplay").hidden = true; $("gmwait").hidden = false; $("gmwait").textContent = `There aren’t enough recent daily records at ${P.name} for this game. Try a bigger town.`; return; } next(); }

  /* place: what past.js loaded. */
  function open(place) { if (P && P.key === place.key && (round || !made)) return; P = { key: place.key, name: place.name, last: place.last }; round = null; if (made && made.key === P.key) { begin(); return; } made = null; $("gmplay").hidden = true; $("gmwait").hidden = false; $("gmwait").textContent = "Making up some weather…"; o.ask(); }
  function hear(m) { made = m; begin(); }
  $("gmduel").onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.see) { o.visit(round.t + 7); return; } if (round.guess !== null) return; round.guess = +b.dataset.pick; const ok = round.guess === round.side; score = { right: score.right + ok, of: score.of + 1, run: ok ? score.run + 1 : 0 }; draw(); $("gmhead").scrollIntoView({ block: "start" }); $("gmnext").focus({ preventScroll: true }); };
  $("gmnext").onclick = () => { next(); $("gmhead").scrollIntoView({ block: "start" }); const b = $("gmduel").querySelector("button"); if (b) b.focus({ preventScroll: true }); };
  return { open, hear, test: { deal, place: () => P, round: () => round } };
}
