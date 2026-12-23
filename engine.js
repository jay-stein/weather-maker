/* The 100-number temperature model.
 *
 * A city is 8 numbers for each month plus 4 for the whole year. Everything else
 * comes from a library of day patterns shared by all cities. To simulate a month,
 * the engine finds the months elsewhere in the world whose numbers look most like
 * it, and borrows how their weather moves from day to day and hour to hour. The
 * borrowed patterns are in units of "how unusual", so they are rescaled to the
 * city's own averages and spread.
 *
 * Works in a browser (window.Engine) and in Node (module.exports).
 */
(function (root) {
  "use strict";
  const LEN = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const MID = []; LEN.reduce((s, n) => (MID.push(s + n / 2), s + n), 0);
  const NEAR = 8;          // similar city-months to borrow from
  const NEIGHBOURS = 30;   // similar days to choose tomorrow from
  const MONTHLY = ["max", "min", "sdmax", "sdmin", "skmax", "skmin", "lag", "drop"];

  // ---- random numbers with a seed ----
  function random(seed) {
    let a = seed >>> 0;
    const u = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    u.normal = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
    return u;
  }

  // ---- monthly values to daily values ----
  function blend(day) {     // the two mid-months around a day of the year, and the share of the second
    const d = day - 0.5; let hi = MID.findIndex(m => m > d); if (hi < 0) hi = 12;
    const a = hi ? MID[hi - 1] : MID[11] - 365.25, b = hi < 12 ? MID[hi] : MID[0] + 365.25;
    return [(hi + 11) % 12, hi % 12, (d - a) / (b - a)];
  }
  const monthOf = day => { let s = 0; for (let m = 0; m < 12; m++) { s += LEN[m]; if (day - 0.5 <= s) return m; } return 11; };
  const KEEP = (() => {     // makes the interpolated days average back to the monthly values
    const A = Array.from({ length: 12 }, () => new Float64Array(24)), n = new Float64Array(12);
    for (let d = 1; d <= 365; d++) { const m = monthOf(d), [i, j, f] = blend(d); A[m][i] += 1 - f; A[m][j] += f; n[m]++; }
    A.forEach((r, m) => { for (let i = 0; i < 12; i++) r[i] /= n[m]; r[12 + m] = 1; });
    for (let c = 0; c < 12; c++) { const p = A[c][c]; A[c].forEach((_, k) => (A[c][k] /= p)); for (let r = 0; r < 12; r++) if (r !== c) { const f = A[r][c]; for (let k = 0; k < 24; k++) A[r][k] -= f * A[c][k]; } }
    return A.map(r => Array.from(r.slice(12)));
  })();
  const knots = v => KEEP.map(r => r.reduce((s, w, i) => s + w * v[i], 0));

  function daylight(lat, day) {
    const dec = -0.4091 * Math.cos(2 * Math.PI * (day + 10) / 365.25), c = -Math.tan(lat * Math.PI / 180) * Math.tan(dec);
    return 24 / Math.PI * Math.acos(Math.max(-1, Math.min(1, c)));
  }

  // ---- the shared library ----
  function openLibrary(meta, buffer, numbers) {
    const n = meta.days, doy = new Int16Array(buffer, 0, n), state = new Int8Array(buffer, 2 * n, 6 * n), z = new Int8Array(buffer, 8 * n, 48 * n);
    const months = [];
    for (const c of meta.cities) {
      const rows = Array.from({ length: 12 }, () => []);
      for (let i = c.start; i < c.start + c.n; i++) rows[monthOf(doy[i])].push(i);
      for (let m = 0; m < 12; m++) if (rows[m].length > 60) months.push({ key: c.key, m, rows: rows[m], profile: c.profile[m], scale: c.scale[m], f: features(numbers[c.key], m) });
    }
    const size = months[0].f.length, sd = Array.from({ length: size }, (_, k) => { const v = months.map(x => x.f[k]), a = v.reduce((s, x) => s + x, 0) / v.length; return Math.sqrt(v.reduce((s, x) => s + (x - a) ** 2, 0) / v.length); });
    return { months, sd, state, z };
  }
  const WEIGHT = [1, 1, 1, 1.5, 1, 1.5, 1.5, 1.2, 0.7, 0.5];
  function features(c, m) {
    return [Math.log(c.sdmax[m]), Math.log(c.sdmin[m]), Math.log(Math.max(c.max[m] - c.min[m], 1)), c.skmax[m], c.skmin[m], c.lag[m], c.drop[m], daylight(c.lat, MID[m]), c.peak, (c.max[m] + c.min[m]) / 2];
  }

  // Pick source months and work out this month's shape, spread and memory.
  function plan(lib, c, m, exclude) {
    const f = features(c, m);
    const near = lib.months.filter(s => s.key !== exclude)
      .map(s => ({ s, d: s.f.reduce((t, v, k) => t + (WEIGHT[k] * (v - f[k]) / lib.sd[k]) ** 2, 0) }))
      .sort((a, b) => a.d - b.d).slice(0, NEAR);
    const floor = near[0].d + 0.5, w = near.map(x => 1 / (x.d + floor)), total = w.reduce((a, b) => a + b, 0);
    const profile = new Float64Array(48), scale = new Float64Array(48);
    near.forEach((x, i) => { for (let h = 0; h < 48; h++) { profile[h] += w[i] / total * x.s.profile[h]; scale[h] += w[i] / total * x.s.scale[h]; } });
    const mean = profile.map(p => c.min[m] + p * (c.max[m] - c.min[m]));
    const spread = profile.map((p, h) => { const t = Math.max(0, Math.min(1, p)); return (t * c.sdmax[m] + (1 - t) * c.sdmin[m]) * scale[h]; });
    const rows = [], rw = []; near.forEach((x, i) => x.s.rows.forEach(r => { rows.push(r); rw.push(w[i] / total); }));
    return { near: near.map((x, i) => ({ key: x.s.key, month: x.s.m, share: w[i] / total })), mean, spread, rows: Int32Array.from(rows), rw: Float64Array.from(rw), ...memory(lib, rows, rw) };
  }

  // Weighted regression of each half hour on the state of the days before.
  function memory(lib, rows, rw) {
    const P = 7, X = Array.from({ length: P }, () => new Float64Array(P + 48)), x = new Float64Array(P + 48);
    let lo = 9, hi = -9;
    rows.forEach((r, i) => {
      x[0] = 1; for (let k = 0; k < 6; k++) x[1 + k] = lib.state[6 * r + k] / 20;
      for (let h = 0; h < 48; h++) { const v = lib.z[48 * r + h] / 20; x[P + h] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
      for (let a = 0; a < P; a++) { const s = rw[i] * x[a], R = X[a]; for (let b = 0; b < P + 48; b++) R[b] += s * x[b]; }
    });
    for (let a = 1; a < P; a++) X[a][a] += 0.05;
    for (let c = 0; c < P; c++) { const p = X[c][c]; for (let k = 0; k < P + 48; k++) X[c][k] /= p; for (let r = 0; r < P; r++) if (r !== c) { const f = X[r][c]; for (let k = 0; k < P + 48; k++) X[r][k] -= f * X[c][k]; } }
    return { B: X.map(r => r.slice(P)), lo: lo - 0.3, hi: hi + 0.3 };
  }

  /* Get a city ready: choose where to borrow from, then make a 40-year practice run and
   * correct any drift of the average maximum and minimum away from the city's numbers.
   * city: {max, min, sdmax, sdmin, skmax, skmin, lag, drop (12 each), lat, peak, yearsd, noon}
   * exclude: a library city not to borrow from (a city never borrows its own days).
   * trim: {max, min} saved from an earlier practice run of the same city, to skip it.
   */
  function prepare(lib, city, exclude, trim, practice = 40) {
    const plans = []; for (let m = 0; m < 12; m++) plans.push(plan(lib, city, m, exclude));
    const ready = { lib, city, plans, trimMax: new Array(12).fill(0), trimMin: new Array(12).fill(0) };
    if (trim) { ready.trimMax = trim.max; ready.trimMin = trim.min; return ready; }
    const got = simulate(Object.assign({}, ready, { city: Object.assign({}, city, { yearsd: 0 }) }), { year: 2001, years: practice, seed: 99 });
    const sum = [0, 1].map(() => new Float64Array(12)), n = new Float64Array(12);
    for (let t = 0; t < got.days; t++) {
      let hi = -Infinity, lo = Infinity; for (let h = t * 48; h < t * 48 + 48; h++) { const v = got.values[h]; if (v > hi) hi = v; if (v < lo) lo = v; }
      const m = new Date(Date.UTC(2001, 0, 1) + t * 864e5).getUTCMonth(); sum[0][m] += hi; sum[1][m] += lo; n[m]++;
    }
    // keep only the smooth yearly part of the error; the rest is chance
    const smooth = (total, want) => {
      const e = Array.from(total, (v, m) => want[m] - v / n[m]), out = new Array(12).fill(e.reduce((a, b) => a + b, 0) / 12);
      for (const k of [1, 2]) for (const g of [Math.cos, Math.sin]) { const b = e.reduce((a, v, m) => a + v * g(2 * Math.PI * k * m / 12), 0) / 6; out.forEach((_, m) => (out[m] += b * g(2 * Math.PI * k * m / 12))); }
      return out;
    };
    ready.trimMax = smooth(sum[0], city.max); ready.trimMin = smooth(sum[1], city.min);
    return ready;
  }

  /* Simulate whole calendar years from a prepared city.
   * options: {year, years, seed, warmMax, warmMin (12 each, deg C added to days / nights)}
   * Returns {values: Float32Array of 48 per day, days}. Local standard time, no daylight saving.
   * The same seed gives the same weather whatever the warming, so years can be compared.
   */
  function simulate(ready, options) {
    const { lib, city, plans } = ready, o = Object.assign({ year: 2025, years: 1, seed: 1 }, options), u = random(o.seed * 7919 + 13);
    // warming moves the averages only: patterns are chosen from the city's own numbers
    const addMax = ready.trimMax.map((v, m) => v + (o.warmMax ? o.warmMax[m] : 0)), addMin = ready.trimMin.map((v, m) => v + (o.warmMin ? o.warmMin[m] : 0));
    const mean = [], spread = [];
    for (let h = 0; h < 48; h++) {
      mean.push(knots(plans.map((p, m) => p.mean[h] + addMin[m] + Math.max(0, Math.min(1, (p.mean[h] - city.min[m]) / (city.max[m] - city.min[m]))) * (addMax[m] - addMin[m]))));
      spread.push(plans.map(p => p.spread[h]));
    }
    const start = Date.UTC(o.year, 0, 1), days = Math.round((Date.UTC(o.year + o.years, 0, 1) - start) / 864e5), warm = 20, total = days + warm + 2;
    const out = new Float32Array(total * 48);
    const rho = Math.exp(-1 / 180), lagAvg = city.lag.reduce((a, b) => a + b, 0) / 12;
    const v = city.sdmax.reduce((s, x, m) => s + ((x + city.sdmin[m]) / 2.4) ** 2, 0) / 12 * (1 + lagAvg) / (1 - lagAvg) / 365;
    const slowSd = Math.sqrt(Math.max(0, city.yearsd ** 2 - v) / 0.564); let slow = slowSd * u.normal();
    let s = new Float64Array(6), hist = [0, 0, 0, 0, 0, 0, 0];
    const best = new Float64Array(NEIGHBOURS), who = new Int32Array(NEIGHBOURS), slot = new Int32Array(NEIGHBOURS), pred = new Float64Array(48), day = new Float64Array(48);
    for (let t = 0; t < total; t++) {
      const date = new Date(start + (t - warm - 1) * 864e5), doy = Math.round((date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 864e5) + 1;
      const [i, j, f] = blend(doy), p = plans[u() < f ? j : i];     // near a month's edge, draw from either month
      // nearest days
      let count = 0;
      for (let q = 0; q < p.rows.length; q++) {
        const r = 6 * p.rows[q]; let d = 0;
        for (let k = 0; k < 6; k++) { const e = lib.state[r + k] / 20 - s[k]; d += e * e; }
        if (count === NEIGHBOURS && d >= best[count - 1]) continue;
        let k = count < NEIGHBOURS ? count++ : count - 1;
        while (k > 0 && best[k - 1] > d) { best[k] = best[k - 1]; who[k] = who[k - 1]; slot[k] = slot[k - 1]; k--; }
        best[k] = d; who[k] = p.rows[q]; slot[k] = q;
      }
      for (let h = 0; h < 48; h++) { let a = p.B[0][h]; for (let k = 0; k < 6; k++) a += p.B[k + 1][h] * s[k]; pred[h] = a; }
      let share = 0; for (let q = 0; q < count; q++) share += p.rw[slot[q]] / (q + 3);
      let least = Infinity, chosen = null;
      for (let tries = 0; tries < 12 && least > 0; tries++) {
        // nearer days are likelier, and so are days from the closer-matching months
        let pickAt = u() * share, r = who[0];
        for (let q = 0; q < count; q++) { pickAt -= p.rw[slot[q]] / (q + 3); if (pickAt <= 0) { r = who[q]; break; } }
        let over = 0;
        for (let h = 0; h < 48; h++) {
          let a = p.B[0][h]; for (let k = 0; k < 6; k++) a += p.B[k + 1][h] * lib.state[6 * r + k] / 20;
          day[h] = pred[h] + lib.z[48 * r + h] / 20 - a;
          over = Math.max(over, day[h] - p.hi, p.lo - day[h]);
        }
        if (over < least) { least = Math.max(0, over); chosen = Float64Array.from(day); }
      }
      slow = rho * slow + slowSd * Math.sqrt(1 - rho * rho) * u.normal();
      let e = 0, a = 0, n = 0, all = 0;
      for (let h = 0; h < 48; h++) {
        const x = chosen[h]; all += x; if (h >= 36) e += x; if (h >= 24 && h < 34) a += x; if (h < 12) n += x;
        out[t * 48 + h] = mean[h][i] * (1 - f) + mean[h][j] * f + (spread[h][i] * (1 - f) + spread[h][j] * f) * x + slow;
      }
      hist.push(all / 48); hist.shift();
      s = Float64Array.of(chosen[47], e / 12, a / 10, n / 12, hist[5], hist.reduce((x, y) => x + y, 0) / 7);
    }
    const shift = Math.round((city.noon - 12) * 2), from = (warm + 1) * 48 - shift;    // sun time to clock time
    return { values: out.slice(from, from + days * 48), days };
  }

  const api = { MONTHLY, openLibrary, prepare, simulate, random, daylight };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Engine = api;
})(typeof self !== "undefined" ? self : this);
