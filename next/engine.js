/* The weather model.
 *
 * A city is 8 temperature numbers for each month, 8 more for humidity, rain, wind and
 * sunshine, and 4 for the whole year. Everything else
 * comes from a library of day patterns shared by all cities. To simulate a month,
 * the engine takes the months elsewhere in the world whose numbers look most like
 * it, and borrows how their weather moves from day to day and hour to hour. Which months
 * those are is worked out beforehand (build/pack.js), so a page only loads what one place needs. The
 * borrowed patterns are in units of "how unusual", so they are rescaled to the
 * city's own averages and spread. Humidity, cloud, wind and rain are borrowed from the
 * same real day as the temperature, which is what makes them hang together.
 *
 * Works in a browser (window.Engine) and in Node (module.exports).
 */
(function (root) {
  "use strict";
  const LEN = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const MID = []; LEN.reduce((s, n) => (MID.push(s + n / 2), s + n), 0);
  const NEAR = 8;          // similar city-months to borrow from
  const NEIGHBOURS = 30;   // similar days to choose tomorrow from
  const COLS = 34;         // weather bytes per library day: 2 wetness ranks, then dew point, wind, cloud, rain (8 each)
  const RANK_WEIGHT = 4; // how much yesterday's wetness matters when choosing today
  const HEAVY = 1.25;      // how far the wettest days reach beyond an ordinary wet day, for a place with no number of its own (city.heavy, from build/rainpool.py)
  const EASE = [0, .02, .05, .1, .15, .2, .25, .3, .35, .4, .45, .5, .55, .6, .65, .7, .75, .8, .85, .9, .94, .97, .985, .995, .999]; // where the borrowed wind is measured
  const HARD = EASE.map(q => -Math.log(1 - q));
  const PUFF = 0.12;       // half-hourly wobble added to borrowed 3-hour winds
  const BUMP = Array.from({ length: 48 }, (_, h) => Math.max(0, Math.cos((h / 2 + 0.25 - 14.5) / 24 * 2 * Math.PI)));
  // Which days bring thunder: one shared rule (build/thunderfit.py) on top of each place's own 12 starting levels (city.storm).
  const STORM = [2.8237, 2.9776, 0.1136, 0.445, -0.1356, -0.5053, 0.0794], STORM_LENGTH = [1, 1, 1, 2, 2, 3, 4, 5, 6, 10];
  const STORM_RAIN = 6, STORM_GUST = 1.7, GUST = [0.415, 0.33];   // thunder's hold on the day's rain, and on gusts; a usual gust is 41.5% above the average wind, and its scatter
  const LIKE = [1.5, 0.7, 1, 0.7, 1], FLOW = 1.2, LOOSE = 0.35, MEAN_BUMP = BUMP.reduce((a, b) => a + b, 0) / 48;   // how much each clue, and following on from last night, count for wind direction
  const TURNS = 13;        // bytes in each remembered wind day: 8 directions, then how warm, change from yesterday, change to evening, wind, wetness
  const MONTHLY = ["max", "min", "sdmax", "sdmin", "skmax", "skmin", "lag", "drop"];

  const YEARLY = 1.1;   // how much to widen the drift that makes one year or season warmer than another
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
  /* The part of the library one place needs, from one small file per borrowed month.
   * files: {id: ArrayBuffer}, each holding 48 numbers for the usual day and 48 for its spread, then the days.
   */
  function gather(files, shape) {
    const DAY = 6 + 48 + COLS, HEAD = 96 * 4, count = b => (b.byteLength - HEAD) / DAY, n = Object.values(files).reduce((s, b) => s + count(b), 0);
    const state = new Int8Array(6 * n), z = new Int8Array(48 * n), w = new Uint8Array(COLS * n), byId = {}; let at = 0;
    for (const id in files) {
      const b = files[id], k = count(b), head = new Float32Array(b, 0, 96);
      state.set(new Int8Array(b, HEAD, 6 * k), 6 * at); z.set(new Int8Array(b, HEAD + 6 * k, 48 * k), 48 * at); w.set(new Uint8Array(b, HEAD + 54 * k, COLS * k), COLS * at);
      const cut = id.lastIndexOf("-"), first = at; byId[id] = { key: id.slice(0, cut), m: +id.slice(cut + 1) - 1, rows: Array.from({ length: k }, (_, i) => first + i), profile: head.slice(0, 48), scale: head.slice(48) }; at += k;
    }
    return { byId, state, z, w, shape };
  }

  function openLibrary(meta, buffer, numbers, weatherBuffer) {
    const n = meta.days, doy = new Int16Array(buffer, 0, n), state = new Int8Array(buffer, 2 * n, 6 * n), z = new Int8Array(buffer, 8 * n, 48 * n);
    const months = [];
    for (const c of meta.cities) {
      const rows = Array.from({ length: 12 }, () => []);
      for (let i = c.start; i < c.start + c.n; i++) rows[monthOf(doy[i])].push(i);
      for (let m = 0; m < 12; m++) if (rows[m].length > 60) months.push({ key: c.key, m, rows: rows[m], profile: c.profile[m], scale: c.scale[m], f: features(numbers[c.key], m) });
    }
    const size = months[0].f.length, sd = Array.from({ length: size }, (_, k) => { const v = months.map(x => x.f[k]), a = v.reduce((s, x) => s + x, 0) / v.length; return Math.sqrt(v.reduce((s, x) => s + (x - a) ** 2, 0) / v.length); });
    return { months, byId: Object.fromEntries(months.map(s => [s.key + "-" + (s.m + 1), s])), sd, state, z, w: weatherBuffer ? new Uint8Array(weatherBuffer) : null };
  }
  const WEIGHT = [1, 1, 1, 1.5, 1, 1.5, 1.5, 1.2, 0.7, 0.5];
  function features(c, m) {
    return [Math.log(c.sdmax[m]), Math.log(c.sdmin[m]), Math.log(Math.max(c.max[m] - c.min[m], 1)), c.skmax[m], c.skmin[m], c.lag[m], c.drop[m], daylight(c.lat, MID[m]), c.peak, (c.max[m] + c.min[m]) / 2];
  }

  // The city-months most like this one, and how much to lean on each.
  function search(lib, c, m, exclude) {
    const f = features(c, m), out = typeof exclude === "function" ? exclude : s => s.key === exclude;
    const near = lib.months.filter(s => !out(s))
      .map(s => ({ s, d: s.f.reduce((t, v, k) => t + (WEIGHT[k] * (v - f[k]) / lib.sd[k]) ** 2, 0) }))
      .sort((a, b) => a.d - b.d).slice(0, NEAR);
    const floor = near[0].d + 0.5, w = near.map(x => 1 / (x.d + floor)), total = w.reduce((a, b) => a + b, 0);
    return { near, w, total };
  }
  const given = (lib, list) => ({ near: list.map(([id]) => ({ s: lib.byId[id] })), w: list.map(x => x[1]), total: list.reduce((t, x) => t + x[1], 0) });

  // Pick source months and work out this month's shape, spread and memory.
  function plan(lib, c, m, exclude) {
    const { near, w, total } = c.near ? given(lib, c.near[m]) : search(lib, c, m, exclude);
    const profile = new Float64Array(48), scale = new Float64Array(48);
    near.forEach((x, i) => { for (let h = 0; h < 48; h++) { profile[h] += w[i] / total * x.s.profile[h]; scale[h] += w[i] / total * x.s.scale[h]; } });
    if (lib.shape && c.shape) for (let h = 0; h < 48; h++) profile[h] = lib.shape.mean[h] + lib.shape.basis.reduce((t, b, k) => t + (c.shape[m][k] || 0) * b[h], 0);   // the place's own usual day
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
   * trim: what an earlier practice run of the same city found, to skip it.
   */
  function prepare(lib, city, exclude, trim, practice = 40) {
    const plans = []; for (let m = 0; m < 12; m++) plans.push(plan(lib, city, m, exclude));
    const ready = { lib, city, plans, trimMax: new Array(12).fill(0), trimMin: new Array(12).fill(0) };
    // how many half-hours the borrowed days' warmest point must move to meet the city's own (peak is in sun time)
    const day = Array.from({ length: 48 }, (_, h) => plans.reduce((q, p) => q + p.mean[h], 0) / 12), top = day.indexOf(Math.max(...day)), [l, c, r] = [day[top - 1], day[top], day[top + 1]];
    ready.late = lib.shape && city.shape ? 0 : city.peak ? Math.max(-4, Math.min(4, 2 * city.peak - (top + 0.5 * (l - r) / (l - 2 * c + r)))) : 0;
    if (trim) { ready.trimMax = trim.max; ready.trimMin = trim.min; ready.wet = trim.wet; ready.loud = trim.loud; return ready; }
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
    if (lib.w && city.rain) ready.wet = practiseWeather(lib, city, got.rows);
    return ready;
  }

  const gamma = x => { let p = 1; while (x < 7) p *= x++; return Math.sqrt(2 * Math.PI / x) * Math.pow(x / Math.E * Math.sqrt(x * Math.sinh(1 / x)), x) / p; };
  // Borrowed 3-hour winds, joined up through the day, with a wobble that lasts an hour or two.
  function windy(W, rows, seed) {
    const u = random(seed), n = rows.length * 8, v = q => W[rows[q >> 3] * COLS + 10 + (q & 7)] / 50, out = new Float32Array(rows.length * 48); let puff = 0;
    for (let i = 0; i < out.length; i++) {
      const x = Math.max(0, Math.min(n - 1.001, (i - 2.5) / 6)), k = Math.floor(x), e = x - k; puff = 0.7 * puff + 0.714 * u.normal();
      out[i] = v(k) * (1 - e) + v(k + 1) * e + PUFF * puff;
    }
    return out;
  }

  // From the practice days: how the borrowed wetness ranks are spread, the drift of dew point and
  // wind, and the power that turns reported cloud into the city's own share of sunshine.
  function practiseWeather(lib, city, rows) {
    const out = { rank: [], dew: [], wind: [], power: [] }, by = Array.from({ length: 12 }, () => []), air = windy(lib.w, rows, 31), puffs = Array.from({ length: 12 }, () => []);
    rows.forEach((r, t) => { const m = new Date(Date.UTC(2001, 0, 1) + t * 864e5).getUTCMonth(); by[m].push(r * COLS); for (let h = 1; h < 48; h += 3) puffs[m].push(air[t * 48 + h]); });
    by.forEach((list, m) => {
      const ranks = list.map(r => lib.w[r]).sort((a, b) => a - b), at = q => ranks[Math.min(ranks.length - 1, Math.floor(q * ranks.length))];
      out.rank.push(Array.from({ length: 41 }, (_, i) => at(i / 40)));
      let dew = 0; for (const r of list) for (let b = 2; b < 10; b++) dew += (lib.w[r + b] << 24 >> 24) / 25;
      const p = puffs[m].sort((a, b) => a - b);
      out.dew.push(+(dew / list.length / 8).toFixed(3)); out.wind.push(EASE.map(q => +p[Math.floor(q * p.length)].toFixed(3)));
      const half = daylight(city.lat, MID[m]) / 2, share = Array.from({ length: 8 }, (_, b) => Math.max(0, Math.min(12 + half, b * 3 + 3) - Math.max(12 - half, b * 3))), all = share.reduce((a, b) => a + b, 0) * list.length;
      let lo = 0.05, hi = 20;
      for (let k = 0; k < 30; k++) {
        const g = Math.sqrt(lo * hi); let sun = 0;
        for (const r of list) for (let b = 0; b < 8; b++) if (share[b]) sun += share[b] * (1 - Math.pow(Math.min(1, lib.w[r + 18 + b] / 250), g));
        if (100 * sun < city.sun[m] * all) lo = g; else hi = g;
      }
      out.power.push(+Math.sqrt(lo * hi).toFixed(3));
    });
    return out;
  }

  // Bring the warmest point of every day forward (or back) by some half-hours. The nights stay put, so days keep their highs and lows.
  function move(v, late) {
    const w = Array.from({ length: 48 }, (_, h) => (h > 12 && h < 44 ? Math.sin(Math.PI * (h - 12) / 32) ** 2 : 0)), day = new Float32Array(48);
    for (let t = 0; t < v.length; t += 48) {
      for (let h = 0; h < 48; h++) { const x = Math.min(47, h - late * w[h]), k = Math.min(46, Math.floor(x)); day[h] = v[t + k] * (1 - x + k) + v[t + k + 1] * (x - k); }
      v.set(day, t);
    }
  }

  /* How far whole days stray from usual, brought to the place's own spread (trim.loud, from build/fine.js). Only the part that lasts
   * a day or more is stretched or shrunk, so a sudden change keeps its size. */
  function louder(odd, out, base, spread, spread0, loud, when) {
    const n = odd.length; let sum = 0, count = 0;
    for (let k = 0; k < Math.min(24, n); k++) { sum += odd[k]; count++; }
    for (let k = 0; k < n; k++) {
      if (k + 24 < n) { sum += odd[k + 24]; count++; } if (k - 25 >= 0) { sum -= odd[k - 25]; count--; }
      const h = k % 48, [i, j, f] = when[(k - h) / 48], l = (loud[h][i] * (1 - f) + loud[h][j] * f) * sum / count;
      out[k] += (spread[h][i] * (1 - f) + spread[h][j] * f) * l; base[k] += (spread0[h][i] * (1 - f) + spread0[h][j] * f) * l;
    }
  }

  /* Rare heat and cold. Fifteen years of reports say little about a once-in-20-years day, so its size is learned from
   * long daily records (build/tails.py). Beyond the mark that 1 day in 20 passes, each day's excess is stretched or shrunk:
   * tail.hot = [mark, usual yearly extreme, once-in-20-years extreme (both as this model makes them, above the mark), and the factor at each].
   * tail.cold is the same, upside down. */
  function bend(out, base, tail) {
    for (const [s, T] of [[1, tail.hot], [-1, tail.cold]]) {
      if (!T) continue; const [u, a, b, fa, fb] = T;
      for (let t = 0; t < base.length; t += 48) {
        let e = 0; for (let h = t; h < t + 48; h++) e = Math.max(e, s * base[h] - u);
        if (!e) continue; const f = e < a ? 1 + (fa - 1) * e / a : fa + (fb - fa) * Math.min(1, (e - a) / (b - a));
        for (let h = t; h < t + 48; h++) { const x = s * base[h] - u; if (x > 0) { base[h] += s * x * (f - 1); out[h] += s * x * (f - 1); } }
      }
    }
  }

  // How suddenly each library day cools and warms at its sharpest, in 90 minutes, and how warm its afternoon is (both in units of "how unusual").
  function sharpness(lib) {
    const n = lib.z.length / 48, out = new Float32Array(n); lib.after = new Float32Array(n); lib.leap = new Float32Array(n);
    for (let r = 0; r < n; r++) { let top = 0, a = 0, up = 0; for (let h = 12; h < 45; h++) { const d = lib.z[48 * r + h] - lib.z[48 * r + h + 3]; if (d > top) top = d; } for (let h = 3; h < 45; h++) up = Math.max(up, lib.z[48 * r + h] - lib.z[48 * r + h - 3]); lib.leap[r] = Math.min(3, up / 20); for (let h = 24; h < 34; h++) a += lib.z[48 * r + h]; out[r] = Math.min(3, top / 20); lib.after[r] = a / 200; }
    return out;
  }

  /* Simulate whole calendar years from a prepared city.
   * options: {year, years, seed,
   *   warmMax, warmMin      12 each, deg C added to days and nights
   *   spreadMax, spreadMin  12 each, multiply how far days and nights stray from usual
   *   rain, wetDays         12 each, multiply the rain total and the number of wet days
   *   burst                 for each month, how to stretch big rain days against small ones (from changes())
   *   lean                  above 0, borrow more often from wet days; below 0, from dry ones
   *   sun, wind             multiply the clearness of the sky and the wind speed
   *   climates              a list of such changes: gives only each day's high, low and rain in each, quickly (see extremes())
   *   storm                 above 0, more thunder; below 0, less (each 1 is roughly twice as many storm days)
   *   humid                 shift of relative humidity (about 25 points per 1 at middling humidity)}
   * Returns {days, rows, values (deg C), and if the library has weather: humidity (%), rain (mm in the
   * half hour), wind (m/s), gust (m/s), direction (degrees the wind comes from), thunder (0 or 1), solar (W/m2), cloud (0 to 1)}: Float32Arrays of 48 per day.
   * Local standard time, no daylight saving. The same seed gives the same weather whatever the
   * warming, so years can be compared.
   */
  function simulate(ready, options) {
    const { lib, city, plans } = ready, o = Object.assign({ year: 2025, years: 1, seed: 1, lean: 0, sun: 1, wind: 1, humid: 0 }, options), u = random(o.seed * 7919 + 13);
    const one = new Array(12).fill(1), zero = new Array(12).fill(0), warmMax = o.warmMax || zero, warmMin = o.warmMin || zero, swellMax = o.spreadMax || one, swellMin = o.spreadMin || one;
    const mean = [], spread = [], mean0 = [], spread0 = [], loud = [];      // with and without the changes asked for
    for (let h = 0; h < 48; h++) {
      const top = plans.map((p, m) => Math.max(0, Math.min(1, (p.mean[h] - city.min[m]) / (city.max[m] - city.min[m]))));
      const usual = plans.map((p, m) => p.mean[h] + ready.trimMin[m] + top[m] * (ready.trimMax[m] - ready.trimMin[m]));
      mean0.push(knots(usual)); mean.push(knots(usual.map((v, m) => v + warmMin[m] + top[m] * (warmMax[m] - warmMin[m]))));
      const [loudMax, loudMin] = ready.loud || [one, one]; loud.push(plans.map((_, m) => loudMin[m] + top[m] * (loudMax[m] - loudMin[m]) - 1));
      spread0.push(plans.map(p => p.spread[h])); spread.push(plans.map((p, m) => p.spread[h] * (swellMin[m] + top[m] * (swellMax[m] - swellMin[m]))));
    }
    const kept = o.climates && { z: new Float32Array(0), slow: null };
    const start = Date.UTC(o.year, 0, 1), days = Math.round((Date.UTC(o.year + o.years, 0, 1) - start) / 864e5), warm = 20, total = days + warm + 2;
    const out = new Float32Array(total * 48), base = new Float32Array(total * 48), chosenRow = new Int32Array(total), odd = ready.loud && new Float32Array(total * 48), when = []; let wetness = 0.5;
    if (kept) { kept.z = new Float32Array(total * 48); kept.slow = new Float32Array(total); }
    const rho = Math.exp(-1 / 180), lagAvg = city.lag.reduce((a, b) => a + b, 0) / 12;
    const v = city.sdmax.reduce((s, x, m) => s + ((x + city.sdmin[m]) / 2.4) ** 2, 0) / 12 * (1 + lagAvg) / (1 - lagAvg) / 365;
    // Measured without the boost, seasons and years varied about 6% too little at 58 cities. One worldwide factor closes most of that.
    const slowSd = Math.sqrt(Math.max(0, (city.yearsd * YEARLY) ** 2 - v) / 0.564); let slow = slowSd * u.normal();
    const mood = [new Float32Array(total), new Float32Array(total)];   // each day's average and its change from night to evening, in units of "how unusual"
    let s = new Float64Array(6), hist = [0, 0, 0, 0, 0, 0, 0];
    const best = new Float64Array(NEIGHBOURS), who = new Int32Array(NEIGHBOURS), slot = new Int32Array(NEIGHBOURS), odds = new Float64Array(NEIGHBOURS), pred = new Float64Array(48), day = new Float64Array(48);
    for (let t = 0; t < total; t++) {
      const date = new Date(start + (t - warm - 1) * 864e5), doy = Math.round((date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 864e5) + 1;
      const [i, j, f] = blend(doy), p = plans[u() < f ? j : i]; when.push([i, j, f]);     // near a month's edge, draw from either month
      // nearest days
      let count = 0;
      if (!p.states) { p.states = new Float64Array(6 * p.rows.length); p.rows.forEach((r, q) => { for (let k = 0; k < 6; k++) p.states[6 * q + k] = lib.state[6 * r + k] / 20; }); }
      const at = p.states, [s0, s1, s2, s3, s4, s5] = s;
      for (let q = 0, r = 0; q < p.rows.length; q++, r += 6) {
        const e0 = at[r] - s0, e1 = at[r + 1] - s1, e2 = at[r + 2] - s2; let d = e0 * e0 + e1 * e1 + e2 * e2;
        if (count === NEIGHBOURS && d >= best[count - 1]) continue;      // already too far
        const e3 = at[r + 3] - s3, e4 = at[r + 4] - s4, e5 = at[r + 5] - s5; d = d + e3 * e3 + e4 * e4 + e5 * e5;
        if (lib.w) { const e = lib.w[p.rows[q] * COLS + 1] / 255 - wetness; d += RANK_WEIGHT * e * e; }
        if (count === NEIGHBOURS && d >= best[count - 1]) continue;
        let k = count < NEIGHBOURS ? count++ : count - 1;
        while (k > 0 && best[k - 1] > d) { best[k] = best[k - 1]; who[k] = who[k - 1]; slot[k] = slot[k - 1]; k--; }
        best[k] = d; who[k] = p.rows[q]; slot[k] = q;
      }
      for (let h = 0; h < 48; h++) { let a = p.B[0][h]; for (let k = 0; k < 6; k++) a += p.B[k + 1][h] * s[k]; pred[h] = a; }
      let share = 0; const sud = city.sudden && city.sudden.map((_, q) => city.sudden[q][i] * (1 - f) + city.sudden[q][j] * f);
      if (sud) { if (!lib.sharp) lib.sharp = sharpness(lib); if (!p.noon) p.noon = p.B.map(b => { let a = 0; for (let h = 24; h < 34; h++) a += b[h] / 10; return a; }); }
      const noon = v => p.noon.reduce((a, b, k) => a + (k ? b * v(k - 1) : b), 0), ahead = sud ? noon(k => s[k]) - s[2] : 0;
      for (let q = 0; q < count; q++) { odds[q] = p.rw[slot[q]] / (q + 3) * (o.lean ? Math.exp(o.lean * (lib.w[who[q] * COLS] / 255 - 0.5)) : 1);
        if (sud) { const r = who[q], plunge = -(ahead + lib.after[r] - noon(k => lib.state[6 * r + k] / 20)); odds[q] *= Math.exp(sud[0] * lib.sharp[r] + sud[1] * Math.min(3, Math.max(0, plunge - 0.8)) + (sud[2] || 0) * lib.leap[r]); }
        share += odds[q]; }
      let least = Infinity, chosen = null;
      for (let tries = 0; tries < 12 && least > 0; tries++) {
        // nearer days are likelier, and so are days from the closer-matching months
        let pickAt = u() * share, r = who[0];
        for (let q = 0; q < count; q++) { pickAt -= odds[q]; if (pickAt <= 0) { r = who[q]; break; } }
        let over = 0;
        for (let h = 0; h < 48; h++) {
          let a = p.B[0][h]; for (let k = 0; k < 6; k++) a += p.B[k + 1][h] * lib.state[6 * r + k] / 20;
          day[h] = pred[h] + lib.z[48 * r + h] / 20 - a;
          over = Math.max(over, day[h] - p.hi, p.lo - day[h]);
        }
        if (over < least) { least = Math.max(0, over); chosen = Float64Array.from(day); chosenRow[t] = r; }
      }
      slow = rho * slow + slowSd * Math.sqrt(1 - rho * rho) * u.normal();
      if (kept) { kept.z.set(chosen, t * 48); kept.slow[t] = slow; }
      let e = 0, a = 0, n = 0, all = 0;
      for (let h = 0; h < 48; h++) {
        const x = chosen[h]; all += x; if (h >= 36) e += x; if (h >= 24 && h < 34) a += x; if (h < 12) n += x;
        if (odd) odd[t * 48 + h] = x;
        out[t * 48 + h] = mean[h][i] * (1 - f) + mean[h][j] * f + (spread[h][i] * (1 - f) + spread[h][j] * f) * x + slow;
        base[t * 48 + h] = mean0[h][i] * (1 - f) + mean0[h][j] * f + (spread0[h][i] * (1 - f) + spread0[h][j] * f) * x + slow;
      }
      if (lib.w) wetness = lib.w[chosenRow[t] * COLS] / 255;
      hist.push(all / 48); hist.shift(); mood[0][t] = all / 48; mood[1][t] = e / 12 - n / 12;
      s = Float64Array.of(chosen[47], e / 12, a / 10, n / 12, hist[5], hist.reduce((x, y) => x + y, 0) / 7);
    }
    if (kept) return extremes(ready, o, { ...kept, base, odd, when, mean0, spread0, loud, rows: chosenRow, start, total, warm, days });
    if (odd) louder(odd, out, base, spread, spread0, loud, when);
    if (city.tail) bend(out, base, city.tail);
    if (Math.abs(ready.late) > 0.2) { move(out, ready.late); move(base, ready.late); }
    const shift = Math.round((city.noon - 12) * 2), from = (warm + 1) * 48 - shift;    // sun time to clock time
    const cut = v => v.slice(from, from + days * 48), result = { values: cut(out), days, rows: chosenRow.slice(warm + 1, warm + 1 + days) };
    if (ready.wet) { const w = weather(ready, o, start - (warm + 1) * 864e5, chosenRow, out, base, mood); for (const k in w) result[k] = cut(w[k]); if (city.min.some(v => v < 6)) result.snow = snowpack(result); }
    return result;
  }

  /* Snow lying on the ground, cm, worked out from the finished weather. Rain turns to snow around a wet-bulb temperature of 1 deg C,
   * fresh snow is fluffier when it is cold, the pack settles towards 300 kg/m3, and 3 mm of water melts a day for each degree above freezing.
   * The year is run twice, so that January starts with the snow left by December. */
  function snowpack(r) {
    const n = r.values.length, depth = new Float32Array(n), settle = Math.exp(-0.01); let water = 0, deep = 0;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
      const t = r.values[i], mm = r.rain[i];
      if (mm > 0 && t < 9) { const s = mm / (1 + Math.exp((wetBulb(t, Math.max(5, r.humidity[i])) - 1) / 0.35)); if (s > 0.002) { water += s; deep += 100 * s / Math.max(50, Math.min(170, 67.92 + 51.25 * Math.exp(Math.min(t, 0) / 2.59))); } }
      if (water > 0) { const dense = 100 * water / deep; water -= Math.max(0, t) * 3 / 48; if (water < 0.01) water = deep = 0; else deep = 100 * water / (dense < 300 ? 300 - (300 - dense) * settle : dense); }
      depth[i] = deep;
    }
    return depth;
  }

  /* Rain on a wet day, mm: place is how wet the day ranks (0 to 1), p the share of days that are wet, usual the average wet day, B how the climate stretches big days (from changes()). */
  function rainOn(place, p, usual, heavy, B) {
    const least = Math.min(1, usual / 2), odd = -Math.log(1 - Math.min(0.99995, (place - 1 + p) / p));
    return (least + (usual - least) * Math.pow(odd, heavy) / gamma(1 + heavy)) * (B ? B[0] + (B[1] - B[0]) * Math.min(1, odd / B[2]) : 1);
  }

  /* The same run of days in several climates at once, for "How freak was that?". Which days are borrowed does not depend on the climate, so the slow part is done once.
   * o.climates holds what changes() returns for each. Gives each day's high, low and rain in each climate, and the month and year of each day. */
  function extremes(ready, o, k) {
    const { lib, city, plans, wet } = ready, one = new Array(12).fill(1), late = Math.round((city.noon - 12) * 2), from = (k.warm + 1) * 48 - late, u = random(o.seed * 104729 + 7), luck = Float32Array.from({ length: k.total }, () => u()), dice = Float32Array.from({ length: k.total }, () => u());
    const when = Array.from({ length: k.days }, (_, d) => new Date(k.start + d * 864e5));
    return { days: k.days, month: Uint8Array.from(when, d => d.getUTCMonth()), year: Uint16Array.from(when, d => d.getUTCFullYear() - o.year), climates: o.climates.map(c => {
      const mean = [], spread = [], out = new Float32Array(k.total * 48), base = k.base.slice(), warmMax = c.warmMax, warmMin = c.warmMin;
      for (let h = 0; h < 48; h++) {
        const top = plans.map((p, m) => Math.max(0, Math.min(1, (p.mean[h] - city.min[m]) / (city.max[m] - city.min[m]))));
        mean.push(knots(plans.map((p, m) => p.mean[h] + ready.trimMin[m] + top[m] * (ready.trimMax[m] - ready.trimMin[m]) + warmMin[m] + top[m] * (warmMax[m] - warmMin[m]))));
        spread.push(plans.map((p, m) => p.spread[h] * (c.spreadMin[m] + top[m] * (c.spreadMax[m] - c.spreadMin[m]))));
      }
      for (let t = 0; t < k.total; t++) { const [i, j, f] = k.when[t]; for (let h = 0, q = t * 48; h < 48; h++, q++) out[q] = mean[h][i] * (1 - f) + mean[h][j] * f + (spread[h][i] * (1 - f) + spread[h][j] * f) * k.z[q] + k.slow[t]; }
      if (k.odd) louder(k.odd, out, base, spread, k.spread0, k.loud, k.when);
      if (city.tail) bend(out, base, city.tail);
      const hi = new Float32Array(k.days), lo = new Float32Array(k.days), rain = new Float32Array(k.days), heavy = city.heavy || HEAVY;
      for (let d = 0; d < k.days; d++) {
        let a = -999, b = 999; for (let q = from + d * 48, z = q + 48; q < z; q++) { const v = out[q]; if (v > a) a = v; if (v < b) b = v; } hi[d] = a; lo[d] = b;
        if (!wet) continue; const t = d + k.warm + 1, m = new Date(k.start + d * 864e5).getUTCMonth(), p = Math.min(0.97, city.wet[m] * (c.wetDays || one)[m] / LEN[m]), knot = wet.rank[m], r = Math.max(knot[0], lib.w[k.rows[t] * COLS] + dice[t] - 0.5);   // rain as in weather()
        let n = 0; while (n < 39 && knot[n + 1] < r) n++; const place = n === 39 ? 0.975 + 0.025 * Math.min(0.9996, luck[t]) : Math.min(0.99999, Math.max(0, (n + Math.min(1, (r - knot[n]) / Math.max(1, knot[n + 1] - knot[n]))) / 40));
        if (p > 0 && place > 1 - p) rain[d] = rainOn(place, p, city.rain[m] * (c.rain || one)[m] / (p * LEN[m]), heavy, c.burst && c.burst[m]);
      }
      return { hi, lo, rain };
    }) };
  }

  // Humidity, rain, wind and sun from the days that were chosen for their temperature.
  function weather(ready, o, start, rows, temp, base, mood) {
    const { lib, city, wet } = ready, W = lib.w, total = rows.length, n = total * 48, u = random(o.seed * 104729 + 7), one = new Array(12).fill(1);
    const dewZ = new Float32Array(total * 8), air = windy(W, rows, o.seed * 15485863 + 11), cloudB = new Float32Array(total * 8);
    const thunder = new Float32Array(n), dice = random(o.seed * 32452843 + 3);
    const humidity = new Float32Array(n), rain = new Float32Array(n), wind = new Float32Array(n), solar = new Float32Array(n), cloud = new Float32Array(n);
    const dewMean = knots(city.dew), low = knots(city.windlow), high = knots(city.windhigh), rainBy = o.rain || one, wetBy = o.wetDays || one, heavy = city.heavy || HEAVY, bit = new Float64Array(48);
    for (let t = 0; t < total; t++) for (let b = 0; b < 8; b++) {
      const r = rows[t] * COLS + 2 + b; dewZ[t * 8 + b] = (W[r] << 24 >> 24) / 25; cloudB[t * 8 + b] = Math.min(1, W[r + 16] / 250);
    }
    for (let t = 0; t < total; t++) {
      const date = new Date(start + t * 864e5), m = date.getUTCMonth(), doy = Math.round((date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 864e5) + 1, [i, j, f] = blend(doy), mix = v => v[i] * (1 - f) + v[j] * f;
      const dm = mix(dewMean) - mix(wet.dew) * mix(city.sddew), ds = mix(city.sddew), wl = Math.max(0, mix(low)) * o.wind, wh = Math.max(0, mix(high)) * o.wind, shape = 1 / city.windk[m], unit = 1 / gamma(1 + shape), step = wet.wind[m], g = mix(wet.power) * o.sun;
      const dec = -0.4091 * Math.cos(2 * Math.PI * (doy + 10) / 365.25), la = city.lat * Math.PI / 180, A = Math.sin(la) * Math.sin(dec), B = Math.cos(la) * Math.cos(dec);
      for (let h = 0; h < 48; h++) {
        const q = t * 48 + h, x = Math.max(0, Math.min(total * 8 - 1.001, t * 8 + (h - 2.5) / 6)), k = Math.floor(x), e = x - k, at = v => v[k] * (1 - e) + v[k + 1] * e;
        const c = cloud[q] = Math.pow(at(cloudB), g);
        // speeds follow a Weibull curve with the city's own shape: how unusual the borrowed wind is says where on the curve we are
        const y = air[q]; let a = 0; while (a < EASE.length - 2 && step[a + 1] < y) a++;
        const odd = Math.max(0, HARD[a] + (y - step[a]) / Math.max(0.01, step[a + 1] - step[a]) * (HARD[a + 1] - HARD[a]));
        wind[q] = Math.pow(Math.min(odd, 11), shape) * unit * (wl + (wh - wl) * BUMP[h]);
        // relative humidity comes from the unwarmed day and is kept as the air warms
        const dew = Math.min(dm + at(dewZ) * ds, base[q]); let rh = Math.exp(17.625 * dew / (243.04 + dew) - 17.625 * base[q] / (243.04 + base[q]));
        if (o.humid) { rh = Math.max(0.005, Math.min(0.995, rh)); rh = 1 / (1 + (1 - rh) / rh * Math.exp(-o.humid)); }
        humidity[q] = 100 * Math.min(1, rh);
        const z = A + B * Math.cos((h + 0.5 - 24) / 24 * Math.PI);
        solar[q] = z > 0.01 ? 1098 * z * Math.exp(-0.057 / z) * (0.33 + 0.67 * (1 - c)) : 0;
      }
      const storm = city.storm ? stormy(t, m, doy) : null;
      // rain falls when the borrowed day ranks among the city's wettest share of days
      const days = city.wet[m] * wetBy[m], p = Math.min(0.97, days / LEN[m]), knot = wet.rank[m], r = Math.max(knot[0], W[rows[t] * COLS] + u() - 0.5); let a = 0; while (a < 39 && knot[a + 1] < r) a++;
const luck = u(), place = a === 39 ? 0.975 + 0.025 * Math.min(0.9996, luck) : Math.min(0.99999, Math.max(0, (a + Math.min(1, (r - knot[a]) / Math.max(1, knot[a + 1] + (a === 39 ? 0.5 : 0) - knot[a]))) / 40));
      if (p > 0 && place > 1 - p) {
        const mm = rainOn(place, p, city.rain[m] * rainBy[m] / (p * LEN[m]), heavy, o.burst && o.burst[m]);
        let sum = 0, any = 0; for (let b = 0; b < 8; b++) any += W[rows[t] * COLS + 26 + b];
        for (let h = 0; h < 48; h++) { const b = h / 6 | 0, w = any ? (W[rows[t] * COLS + 26 + b] / 80) ** 2 : cloudB[t * 8 + b] ** 6; bit[h] = w * u() ** 5 * (storm && storm[h] ? STORM_RAIN : 1); sum += bit[h]; }
        for (let h = 0; h < 48; h++) rain[t * 48 + h] = sum ? mm * bit[h] / sum : mm / 48;
      }
    }
    const out = { humidity, rain, wind, solar, cloud };
    if (city.storm) out.thunder = thunder;
    if (city.gust) out.gust = gusts(wind, thunder, city.gust, random(o.seed * 49979687 + 5));
    if (city.peaks) {
      stretch(wind, city.peaks.wind, o.wind, true);
      if (out.gust) { stretch(out.gust, city.peaks.gust, o.wind, false); for (let q = 0; q < n; q++) out.gust[q] = Math.max(out.gust[q], wind[q] * 1.05); }
    }
    if (ready.turns) out.direction = directions(ready.turns, city, rows, W, wind, mood, start, random(o.seed * 67867967 + 9));
    return out;

    // Does this day thunder, and in which half hours? Mostly when the rain falls, and at the place's usual time of day.
    function stormy(t, m, doy) {
      const rank = W[rows[t] * COLS] / 255; let dew = 0, blow = 0; for (let b = 0; b < 8; b++) { dew += dewZ[t * 8 + b] / 8; blow += W[rows[t] * COLS + 10 + b] / 400; }
      const clue = [rank, rank ** 4, dew, mood[0][t], mood[1][t], Math.log(Math.max(0.1, blow)), dew * rank], [i, j, f] = blend(doy), like = clue.reduce((a, c, k) => a + c * STORM[k], 0), level = city.storm[i] * (1 - f) + city.storm[j] * f + (o.storm || 0) + like, hit = dice() < 1 / (1 + Math.exp(-level)), a = dice(), b = dice(); if (o.tally) o.tally[m].push(like); if (!hit) return null;
      const share = Array.from({ length: 8 }, (_, k) => (city.stormhour ? city.stormhour[k] : 0.125) * (0.02 + (W[rows[t] * COLS + 26 + k] / 80) ** 2)); let at = a * share.reduce((x, y) => x + y, 0), k = 0; while (k < 7 && at > share[k]) at -= share[k++];
      const long = STORM_LENGTH[Math.floor(b * 10)], from = Math.max(0, Math.min(47, Math.round(k * 6 + 6 * at / share[k] - long / 2))), on = new Uint8Array(48);
      for (let h = from; h < Math.min(48, from + long); h++) { on[h] = 1; const q = t * 48 + h; thunder[q] = 1; if (cloud[q] < 0.8) { solar[q] *= (0.33 + 0.67 * 0.2) / (0.33 + 0.67 * (1 - cloud[q])); cloud[q] = 0.8; } }
      return on;
    }
  }

  /* Each place's own strong days (build/peaks.py). levels are the day's strongest wind (or gust) that half, 9 in 10, 98% and all but one day a year
   * stay under in this model; factors say how much stronger or weaker the records are at each. The day's peak moves by the factor and lighter hours
   * less. With even, they move the other way a little, so the day's average wind stays the same. */
  function stretch(v, [levels, factors], scale, even) {
    for (let t = 0; t < v.length; t += 48) {
      let top = 0, sum = 0, cube = 0; for (let h = t; h < t + 48; h++) { if (v[h] > top) top = v[h]; }
      if (top < 0.1) continue; for (let h = t; h < t + 48; h++) { const x = v[h] / top; sum += x; cube += x * x * x; }
      const p = top / Math.max(0.05, scale); let k = 0; while (k < levels.length - 2 && p > levels[k + 1]) k++;
      const e = Math.max(0, Math.min(1, (p - levels[k]) / Math.max(0.1, levels[k + 1] - levels[k]))), f = factors[k] * (1 - e) + factors[k + 1] * e, c = even ? cube / sum : 0, a = Math.max(-0.7, Math.min(c > 0.05 ? 0.7 / c : 9, (f - 1) / Math.max(0.1, 1 - c)));
      for (let h = t; h < t + 48; h++) { const x = v[h] / top; v[h] *= 1 + a * (even ? x * x - c : x); }
    }
  }

  /* The strongest gust in each half hour, m/s. The step from average wind to gust grows with the wind; g is the place's own factor (build/gustfit.py). */
  function gusts(wind, thunder, g, u) {
    const out = new Float32Array(wind.length); let puff = 0;
    for (let i = 0; i < out.length; i++) { puff = 0.6 * puff + 0.8 * u.normal(); const v = wind[i], burst = thunder[i] ? STORM_GUST * Math.exp(0.35 * u.normal()) : 1; out[i] = v + g * GUST[0] * Math.max(v, thunder[i] ? 3 : 0) * Math.exp(GUST[1] * puff) * burst; }
    return out;
  }

  /* Where the wind blows from, in degrees. Directions cannot be borrowed from another coast, so each place remembers some of its own real days
   * (build/windbank.py). Each simulated day takes the directions of a remembered day of that month that was alike: as warm, as windy, as wet, with the same change from yesterday. */
  /* How far to turn a direction so that, over the years, each season and time of day has the place's own mix of directions.
   * bend: 4 seasons x 8 three-hour blocks x 36 directions, signed bytes of 360/256 degrees. Steps in between are blended. */
  const BENDS = 4 * 8 * 36;
  function bent(bend, season, half, v) {
    const s = Math.floor(season), fs = season - s, x = (half - 2.5) / 6, b = Math.floor(x), fb = x - b, p = v / 10, i = Math.floor(p) % 36, f = p - Math.floor(p); let turn = 0;
    for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++) { const r = ((s + a) % 4 * 8 + (b + c + 8) % 8) * 36; turn += (a ? fs : 1 - fs) * (c ? fb : 1 - fb) * ((bend[r + i] << 24 >> 24) * (1 - f) + (bend[r + (i + 1) % 36] << 24 >> 24) * f); }
    return turn * 360 / 256;
  }
  function directions(bank, city, rows, W, wind, mood, start, u) {
    // The file may end with a map of small corrections (see turnmap.js). It is there when the length is not a whole number of days.
    const total = rows.length, tail = bank.length % (12 * TURNS) ? BENDS : 0, bend = tail && bank.subarray(bank.length - tail), K = (bank.length - tail) / 12 / TURNS, at = new Float32Array(total * 8), out = new Float32Array(total * 48), low = city.windlow, high = city.windhigh, TAU = 2 * Math.PI; let before = null, sway = 0, season = 0;
    const d = new Float64Array(K);
    for (let t = 0; t < total; t++) {
      const date = new Date(start + t * 864e5), doy = Math.round((date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 864e5) + 1, [i, j, f] = blend(doy), m = u() < f ? j : i;
      let blow = 0; for (let h = 0; h < 48; h++) blow += wind[t * 48 + h] / 48;
      const usual = Math.max(0.3, low[m] + (high[m] - low[m]) * MEAN_BUMP), clue = [mood[0][t], mood[0][t] - (t ? mood[0][t - 1] : 0), mood[1][t], Math.log(Math.max(0.2, blow) / usual), W[rows[t] * COLS] / 255]; let all = 0;
      for (let k = 0; k < K; k++) {
        const r = (m * K + k) * TURNS; let e = 0; for (let c = 0; c < 5; c++) e += LIKE[c] * (((bank[r + 8 + c] << 24 >> 24) / 32 - clue[c]) ** 2);
        if (before !== null) e += FLOW * (1 - Math.cos(bank[r] / 256 * TAU - before)); all += d[k] = Math.exp(-e / LOOSE);
      }
      let pick = u() * all, k = 0; while (k < K - 1 && pick > d[k]) pick -= d[k++];
      const r = (m * K + k) * TURNS; for (let b = 0; b < 8; b++) at[t * 8 + b] = bank[r + b] / 256 * TAU; before = at[t * 8 + 7];
    }
    for (let q = 0; q < out.length; q++) {
      const x = Math.max(0, Math.min(total * 8 - 1.001, (q - 2.5) / 6)), k = Math.floor(x), e = x - k; let turn = at[k + 1] - at[k]; turn -= TAU * Math.round(turn / TAU);
      sway = 0.75 * sway + 0.3 * u.normal(); const v = (at[k] + turn * e) * 360 / TAU + sway * Math.max(7, 28 - 5 * wind[q]); out[q] = ((v % 360) + 360) % 360;
      if (bend) { const day = q / 48 | 0; if (q % 48 === 0) season = (((new Date(start + day * 864e5) - Date.UTC(new Date(start + day * 864e5).getUTCFullYear(), 0, 1)) / 864e5 - 15) / 91.3 + 4) % 4; out[q] = (out[q] + bent(bend, season, q % 48, out[q]) + 360) % 360; }
    }
    return out;
  }

  // Wet-bulb temperature (deg C) from temperature and relative humidity: Stull, 2011.
  function wetBulb(t, rh) {
    return t * Math.atan(0.151977 * Math.sqrt(rh + 8.313659)) + Math.atan(t + rh) - Math.atan(rh - 1.676331) + 0.00391838 * Math.pow(rh, 1.5) * Math.atan(0.023101 * rh) - 4.686035;
  }

  // What the air feels like in the shade (deg C) from temperature, humidity (%) and wind (m/s): Steadman's apparent temperature, as the Bureau of Meteorology uses it.
  function feels(t, rh, wind) { return t + 0.33 * rh / 100 * 6.105 * Math.exp(17.27 * t / (237.7 + t)) - 0.7 * wind - 4; }

  /* Turn a projection and the what-if dials into options for simulate().
   * place: a city's entry in cities.json. g: world warming since the city's records, deg C.
   * dial: {warm, months (twelve numbers, deg C, added to each month), wet (twelve shares of rain, added to what the cycles do), rain, swings, seasons, sun, wind, humid}; missing dials change nothing.
   * cycles: {nino, iod, nao}, each in units of its usual size in its strongest season: one number, or twelve, January to December.
   */
  function changes(place, numbers, g, dial = {}, cycles = {}) {
    const d = Object.assign({ warm: 0, rain: 1, swings: 1, seasons: 1, sun: 1, wind: 1, humid: 0 }, dial), avg = v => v.reduce((a, b) => a + b, 0) / 12;
    const heat = (w, usual) => { const a = avg(usual); return w.map((v, m) => v * g + d.warm + (d.months ? d.months[m] : 0) + (d.seasons - 1) * (usual[m] - a)); };
    const swell = v => v.map(x => Math.max(0.5, Math.min(1.6, Math.exp(x * g))) * d.swings), wetter = place.rain.month.map(x => Math.max(0.3, Math.min(2.5, Math.exp(x * g))));
    const cycle = (q, m) => Object.keys(cycles).reduce((s, k) => s + (place.cycles ? (Array.isArray(cycles[k]) ? cycles[k][m] : cycles[k]) * place.cycles[k][q][m] : 0), 0);
    wetter.forEach((v, m) => (wetter[m] = v * Math.max(0.15, Math.min(3, 1 + cycle("rain", m) + (d.wet ? d.wet[m] : 0)))));
    // Extreme daily rain grows about 7% for each degree the world warms (IPCC AR6), whatever the yearly total does. So big rain days are scaled up and small ones down, keeping the month's total.
    const rare = Math.log(Math.max(20, numbers.wet.reduce((a, b) => a + b, 0))), power = numbers.heavy || HEAVY; let part = 0, whole = 0;
    for (let e = 0.05; e < 30; e += 0.1) { const v = Math.pow(e, power) * Math.exp(-e); whole += v; part += v * Math.min(1, e / rare); }
    const share = part / whole, burst = wetter.map(w => { const big = Math.pow(1.07, g) / Math.sqrt(w); return g ? [Math.max(0.3, (1 - big * share) / (1 - share)), big, rare] : [1, 1, rare]; });   // factor for drizzle, factor for the wettest day of the year, and how rare that day is
    return {
      burst, warmMax: heat(place.warm.max, numbers.max).map((v, m) => v + cycle("max", m)), warmMin: heat(place.warm.min, numbers.min).map((v, m) => v + cycle("min", m)), spreadMax: swell(place.spread.max), spreadMin: swell(place.spread.min),
      rain: wetter.map(v => v * d.rain), wetDays: wetter.map(Math.sqrt), lean: 1.6 * Math.log(d.rain), sun: d.sun, wind: d.wind, humid: d.humid, storm: d.storm || 0
    };
  }

  /* Koppen-Geiger climate type from 12 monthly mean temperatures (deg C) and rain totals (mm). */
  function climateType(t, p, lat) {
    const sum = v => v.reduce((a, b) => a + b, 0), P = sum(p), T = sum(t) / 12, summer = [3, 4, 5, 6, 7, 8].map(m => (lat >= 0 ? m : (m + 6) % 12)), winter = summer.map(m => (m + 6) % 12);
    const ps = summer.map(m => p[m]), pw = winter.map(m => p[m]), need = 20 * T + (sum(ps) >= 0.7 * P ? 280 : sum(pw) >= 0.7 * P ? 0 : 140), cold = Math.min(...t), hot = Math.max(...t);
    if (P < need) return (P < need / 2 ? "BW" : "BS") + (T >= 18 ? "h" : "k");
    if (cold >= 18) { const dry = Math.min(...p); return dry >= 60 ? "Af" : dry >= 100 - P / 25 ? "Am" : "Aw"; }
    if (hot < 10) return hot > 0 ? "ET" : "EF";
    const rains = sum(ps) < sum(pw) && Math.min(...ps) < 40 && Math.min(...ps) < Math.max(...pw) / 3 ? "s" : sum(ps) > sum(pw) && Math.min(...pw) < Math.max(...ps) / 10 ? "w" : "f";
    return (cold > 0 ? "C" : "D") + rains + (hot >= 22 ? "a" : t.filter(v => v >= 10).length >= 4 ? "b" : cold < -38 ? "d" : "c");
  }

  const api = { MONTHLY, NEAR, openLibrary, gather, search, snowpack, prepare, simulate, random, daylight, blend, knots, BUMP, wetBulb, feels, changes, climateType, bent };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Engine = api;
})(typeof self !== "undefined" ? self : this);
