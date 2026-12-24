/* What a season's weather means for daily life: heat stress, school days, sport, crops, livestock, spraying, water and snow.
 * Each count uses a published threshold (listed in MODEL.md). worker.js runs it on made-up seasons, half hour by half hour, and build/life_check.js runs the same code on real airport reports.
 * Works in a browser (root.Life) and in Node (module.exports). */
(function (root) {
  "use strict";
  /* Heat index in deg C: how hot humid air feels in the shade (US National Weather Service, Rothfusz 1990, with its adjustments). */
  function heatIndex(c, rh) {
    const t = c * 1.8 + 32, plain = 0.5 * (t + 61 + (t - 68) * 1.2 + rh * 0.094); let h = (plain + t) / 2;
    if (h >= 80) {
      h = -42.379 + 2.04901523 * t + 10.14333127 * rh - 0.22475541 * t * rh - 0.00683783 * t * t - 0.05481717 * rh * rh + 0.00122874 * t * t * rh + 0.00085282 * t * rh * rh - 0.00000199 * t * t * rh * rh;
      if (rh < 13 && t >= 80 && t <= 112) h -= (13 - rh) / 4 * Math.sqrt((17 - Math.abs(t - 95)) / 17); else if (rh > 85 && t >= 80 && t <= 87) h += (rh - 85) / 10 * ((87 - t) / 5);
    }
    return (h - 32) / 1.8;
  }
  const wetBulb = (t, rh) => t * Math.atan(0.151977 * Math.sqrt(rh + 8.313659)) + Math.atan(t + rh) - Math.atan(rh - 1.676331) + 0.00391838 * Math.pow(rh, 1.5) * Math.atan(0.023101 * rh) - 4.686035;   // Stull 2011
  const steam = t => 0.6108 * Math.exp(17.27 * t / (t + 237.3)), dewPoint = (t, rh) => { const g = Math.log(Math.max(rh, 1) / 100) + 17.625 * t / (243.04 + t); return 243.04 * g / (17.625 - g); };
  const cowIndex = (t, rh) => t + 0.36 * dewPoint(t, rh) + 41.2;   // temperature-humidity index for dairy cows
  /* Water a well-watered grass field would use in a day, mm: the FAO's Penman-Monteith method (FAO 56), at sea-level pressure. sun in W/m2 averaged over 24 hours, wind in m/s at 10 m, damp: the air's vapour pressure, kPa. */
  function thirst(hi, lo, sun, wind, damp, lat, doy) {
    const p = lat * Math.PI / 180, d = 0.409 * Math.sin(2 * Math.PI * doy / 365 - 1.39), w = Math.acos(Math.max(-1, Math.min(1, -Math.tan(p) * Math.tan(d)))), Ra = 37.586 * (1 + 0.033 * Math.cos(2 * Math.PI * doy / 365)) * (w * Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.sin(w));
    const t = (hi + lo) / 2, Rs = sun * 0.0864, clear = Math.max(0.25, Math.min(1, Rs / Math.max(0.1, 0.75 * Ra))), sky = 4.903e-9 * ((hi + 273.16) ** 4 + (lo + 273.16) ** 4) / 2 * (0.34 - 0.14 * Math.sqrt(damp)) * (1.35 * clear - 0.35), Rn = 0.77 * Rs - sky, u = wind * 0.748, slope = 4098 * steam(t) / (t + 237.3) ** 2, es = (steam(hi) + steam(lo)) / 2;
    return Math.max(0, (0.408 * slope * Rn + 0.0665 * 900 / (t + 273) * u * Math.max(0, es - damp)) / (slope + 0.0665 * (1 + 0.34 * u)));
  }
  const DAYS = ["heat", "danger", "d30", "d35", "d40", "warm20", "warm25", "school", "wetlunch", "icy", "frost2", "frost0", "cow72", "cow78", "cow82", "soak10", "wet", "sprayday", "aircon", "white"], SUMS = ["hotwork", "spray", "snow0", "snow500", "snow1000", "snow1500", "chill", "et", "rain", "dryrun", "cool", "warmth"], HEIGHTS = [0, 500, 1000, 1500];
  /* r: what Engine.simulate() gives, whole calendar years from q.year. q: { lat, year, months, mild }. mild: the feels-like range people find comfortable. Counts every season on its own.
   * Hours are local standard time. A reading of NaN (real records have gaps) leaves that half hour out of every count. */
  function measure(r, q) {
    const N = r.years || Math.round(r.days / 365.25), out = Object.fromEntries(DAYS.concat(SUMS).map(k => [k, new Array(N).fill(0)])), M = q.months.length, clock = { ok: new Float64Array(24 * M), hot: new Float64Array(24 * M), cold: new Float64Array(24 * M), wet: new Float64Array(24 * M), thaw: new Float64Array(24 * M), risk: new Float64Array(24 * M), n: new Float64Array(24 * M) }, hours = new Float64Array(24), days = new Array(M).fill(0), event = Array.from({ length: M }, () => ({ dry: 0, hot: 0, cold: 0, wind: 0, n: 0 })), run = new Array(N).fill(0), month = Array.from({ length: M }, () => ({ rain: 0, thirst: 0, n: N })); let seen = 0;
    for (let d = 0; d < r.days; d++) {
      const date = new Date(Date.UTC(q.year, 0, 1 + d)), k = q.months.indexOf(date.getUTCMonth()); if (k < 0) continue; const y = date.getUTCFullYear() - q.year; if (y >= N) break;
      let hi = -99, lo = 99, mm = 0, sun = 0, wind = 0, damp = 0, good = 0, top = -99, cow = -99, best = 0, streak = 0, n = 0, school = -99, lunch = 0, party = 0, blow = 0, feel = 0, feels = 0; const at = d * 48; days[k]++; seen++;
      for (let h = 0; h < 48; h++) {
        const i = at + h, t = r.values[i], rh = Math.max(2, r.humidity[i]), v = r.wind[i], p = r.rain[i]; if (!(t > -90) || !(rh >= 0) || !(v >= 0)) continue; n++; if (t > hi) hi = t; if (t < lo) lo = t; mm += p; sun += r.solar[i]; wind += v; damp += rh / 100 * steam(t);
        const H = t > 18 ? heatIndex(t, rh) : t, hour = h >> 1, cell = k * 24 + hour, feelsLike = t + 0.33 * rh / 100 * 10 * steam(t) - 0.7 * v - 4, tw = t < 30 || rh > 5 ? wetBulb(t, Math.max(5, rh)) : t - 15, gap = t - tw;
        if (H > top) top = H; const c = cowIndex(t, rh); if (c > cow) cow = c; if (hour >= 6 && hour < 18 && H >= 32.2) out.hotwork[y] += 0.5; if (hour >= 9 && hour < 15 && t > school) school = t; if (hour >= 11 && hour < 14) lunch += p; if (hour >= 10 && hour < 18) { party += p; if (v > blow) blow = v; if (H > feel) feel = H; feels += feelsLike / 16; }
        clock.n[cell]++; if (p < 0.1 && t > 0) clock.thaw[cell]++; if (H >= 32.2) clock.risk[cell]++; if (p >= 0.1) clock.wet[cell]++; else if (H >= 32.2 || feelsLike > q.mild[1]) clock.hot[cell]++; else if (feelsLike < q.mild[0]) clock.cold[cell]++; else clock.ok[cell]++;
        const fit = r.solar[i] > 5 && v * 3.6 >= 3 && v * 3.6 <= 20 && gap >= 2 && gap <= 8 && p < 0.05 && !(r.rain[i + 1] >= 0.1) && !(r.rain[i + 2] >= 0.1) && !(r.rain[i + 3] >= 0.1) && !(r.rain[i + 4] >= 0.1); if (fit) { good += 0.5; streak++; hours[hour] += 0.5; if (streak > best) best = streak; } else streak = 0;
        HEIGHTS.forEach((up, j) => { const a = t - 0.0065 * up; if (a < 6 && (j ? wetBulb(a, Math.max(5, rh)) : tw) <= -2) out["snow" + up][y] += 0.5; }); if (t >= 0 && t <= 7.2) out.chill[y] += 0.5;
      }
      if (n < 40) { seen--; days[k]--; continue; } const E = event[k]; E.n++; if (party < 1) E.dry++; if (feel >= 32.2) E.hot++; if (feels < 10) E.cold++; if (blow * 3.6 >= 40) E.wind++;
      const mark = (key, yes) => { if (yes) out[key][y]++; }; mark("heat", top >= 32.2); mark("danger", top >= 39.4); mark("d30", hi >= 30); mark("d35", hi >= 35); mark("d40", hi >= 40); mark("warm20", lo >= 20); mark("warm25", lo >= 25); if (date.getUTCDay() % 6) { mark("school", school >= 32.2); mark("wetlunch", lunch >= 0.5); mark("icy", r.values[at + 16] <= 0); }
      mark("frost2", lo <= 2); mark("frost0", lo <= 0); mark("cow72", cow >= 72); mark("cow78", cow >= 78); mark("cow82", cow >= 82); mark("soak10", mm >= 10); mark("wet", mm >= 1); mark("sprayday", best >= 6); mark("aircon", (hi + lo) / 2 >= 24); mark("white", r.snow && r.snow[at + 16] >= 2.5);
      out.spray[y] += good; out.rain[y] += mm; out.cool[y] += Math.max(0, (hi + lo) / 2 - 24); out.warmth[y] += Math.max(0, 18 - (hi + lo) / 2); const used = thirst(hi, lo, sun / n, wind / n, damp / n, q.lat, Math.round((date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 864e5) + 1); out.et[y] += used; month[k].rain += mm; month[k].thirst += used;
      run[y] = mm < 1 ? run[y] + 1 : 0; if (run[y] > out.dryrun[y]) out.dryrun[y] = run[y];
    }
    return { seasons: out, clock: Object.fromEntries(Object.entries(clock).map(([k, v]) => [k, Array.from(v)])), hours: Array.from(hours, v => v / Math.max(1, seen)), event, month, seen };
  }
  /* Puts batches of seasons together. */
  function join(L) {
    const [a, ...more] = L; for (const b of more) { for (const k in a.seasons) a.seasons[k] = a.seasons[k].concat(b.seasons[k]); for (const k in a.clock) a.clock[k] = a.clock[k].map((v, i) => v + b.clock[k][i]); a.hours = a.hours.map((v, i) => (v * a.seen + b.hours[i] * b.seen) / (a.seen + b.seen)); for (const w of ["event", "month"]) a[w].forEach((e, i) => { for (const k in e) e[k] += b[w][i][k]; }); a.seen += b.seen; } return a;
  }
  const api = { measure, join, heatIndex, wetBulb, cowIndex, thirst, HEIGHTS };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Life = api;
})(typeof self !== "undefined" ? self : this);
