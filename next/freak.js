/* "How freak was that?": the most extreme day (or run of days) of each simulated year, in several climates, and how often an event is beaten.
 * Used by worker.js and app.js, and by the tests in build/ (freak_sim.js, freak_score.py). */
(function (root) {
  "use strict";
  /* World warming since 1850-1900 before the page's own table starts in 2000, smoothed, deg C (IPCC AR6, figure SPM.1). */
  const EARLY = [[1950, 0.2], [1960, 0.22], [1970, 0.27], [1980, 0.4], [1990, 0.55], [2000, 0.7], [2010, 0.94], [2020, 1.2], [2025, 1.335]];
  const worldAt = y => { let k = 0; while (k < EARLY.length - 2 && y > EARLY[k + 1][0]) k++; const [a, p] = EARLY[k], [b, q] = EARLY[k + 1]; return p + (q - p) * Math.max(0, Math.min(1, (y - a) / (b - a))); };
  const avg = (f, a, b) => { let s = 0; for (let y = a; y <= b; y++) s += f(y); return s / (b - a + 1); };

  /* How much warmer or cooler a stretch of past years was than the years the place's profile comes from: here (from the Berkeley Earth record) and in the world. */
  function past(place, a, b) {
    const S = place.since, at = y => S[Math.max(0, Math.min(S.length - 1, y - 1950))] / 100, [p, q] = place.period, world = avg(worldAt, a, b) - avg(worldAt, p, q);
    return { here: S && S.length ? avg(at, a, b) - avg(at, p, q) : world * place.warm.mean, world };
  }
  /* Changes for the engine: heat and cold follow the warming here, rain follows the world's. */
  function climate(Engine, place, numbers, w) {
    const heat = Engine.changes(place, numbers, w.here / place.warm.mean), rain = Engine.changes(place, numbers, w.world);
    return Object.assign(heat, { rain: rain.rain, wetDays: rain.wetDays, burst: rain.burst });
  }

  /* Each kind of event as one number a year, the year's most extreme. A run of n hot days counts as hot as its coolest day. */
  const RUNS = [1, 2, 3, 4, 5, 7];
  function yearly(d, year, years) {
    const out = {}, n = d.hi.length;
    for (const r of RUNS) {
      const hot = out["hot" + r] = new Float32Array(years).fill(-999), cold = out["cold" + r] = new Float32Array(years).fill(999), wet = out["wet" + r] = new Float32Array(years);
      let sum = 0;
      for (let t = 0; t < n; t++) {
        sum += d.rain[t]; if (t >= r) sum -= d.rain[t - r]; if (t < r - 1) continue; let a = 999, b = -999; for (let q = t - r + 1; q <= t; q++) { if (d.hi[q] < a) a = d.hi[q]; if (d.lo[q] > b) b = d.lo[q]; }
        const y = year[t]; if (a > hot[y]) hot[y] = a; if (b < cold[y]) cold[y] = b; if (sum > wet[y]) wet[y] = sum;
      }
    }
    return out;
  }
  /* ---- the odds ----
   * Yearly extremes follow a generalised extreme value curve (Jenkinson, 1955). place.freak holds, for each kind of event and length of run, the average and the spread (second L-moment, Hosking 1990)
   * of the year's most extreme, in the climate of the place's profile years. The shapes are worldwide. All of it comes from build/freak_bake.py, and the tests from build/freak_test.py. */
  const SHAPE = { hot: [0.163, 0.174, 0.178, 0.179, 0.184, 0.186], cold: [0.183, 0.191, 0.195, 0.193, 0.201, 0.205], wet: [-0.124, -0.115, -0.102, -0.092, -0.085, -0.075] }, RATE = 0.055;   // rain: 5.5% for each degree of world warming, as measured
  const gamma = x => { const c = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; x -= 1; let a = 0.99999999999980993; c.forEach((v, i) => { a += v / (x + i + 1); }); const t = x + 7.5; return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a; };
  /* The chance that a year's most extreme beats x. m: average, s: spread, k: shape. */
  function beats(x, m, s, k) {
    if (Math.abs(k) < 1e-4) k = 1e-4; const a = s * k / ((1 - Math.pow(2, -k)) * gamma(1 + k)), from = m - a * (1 - gamma(1 + k)) / k, y = 1 - k * (x - from) / a;
    return y <= 0 ? (k > 0 ? 0 : 1) : 1 - Math.exp(-Math.pow(y, 1 / k));
  }
  /* How far a climate moves the year's most extreme from the profile years, deg C (or for rain, as a factor). w: {here, world} from past(), or for years ahead {here, world, from, to}: warming to date, then the engine's changes now and then. */
  function shift(place, numbers, kind, run, w, slope = 1) {
    const F = place.freak; if (kind === "wet") return Math.exp(RATE * slope * w.world);
    let d = F.b[kind === "hot" ? 0 : 1] * slope * w.here;
    if (w.to) {   // ahead, the climate models take over: how much the hottest (or coldest) month warms, and how its spread of days changes
      const hot = kind === "hot", v = hot ? numbers.max : numbers.min, m = v.indexOf(hot ? Math.max(...v) : Math.min(...v)), W = hot ? "warmMax" : "warmMin", S = hot ? "spreadMax" : "spreadMin", far = F[kind][RUNS.indexOf(run)][0] - v[m];
      d += slope * (w.to[W][m] - w.from[W][m] + (w.to[S][m] - w.from[S][m]) * far);
    }
    return d;
  }
  /* The odds of an event in a year, with a range that allows for a short record, an uncertain curve and uncertain warming: {p, lo, hi}. */
  function odds(place, numbers, kind, run, x, w) {
    const F = place.freak, i = RUNS.indexOf(run), [m, s] = F[kind][i], k = SHAPE[kind][i], sign = kind === "cold" ? -1 : 1, n = F.n[kind === "wet" ? 1 : 0], wet = kind === "wet";
    const at = (dm, ds, dk, slope) => { const g = shift(place, numbers, kind, run, w, slope), mid = (wet ? m * g : m + g) * sign + dm * s * (wet ? g : 1); return beats(x * sign, mid, s * ds * (wet ? g : 1), k + dk); };
    let seed = 12345; const u = () => (seed = (seed * 16807) % 2147483647) / 2147483647, z = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
    const away = n ? 1.8 / Math.sqrt(n) : 1, loose = n ? 0.8 / Math.sqrt(n) : 0.2, all = Array.from({ length: 400 }, () => at(z() * away, Math.exp(z() * loose), z() * 0.05, Math.max(0, 1 + 0.25 * z()))).sort((a, b) => a - b);
    return { p: at(0, 1, 0, 1), lo: all[20], hi: all[380] };
  }
  const api = { odds, beats, shift, RATE, SHAPE, RUNS, worldAt, past, climate, yearly };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Freak = api;
})(typeof self !== "undefined" ? self : this);
