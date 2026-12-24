"""How dry each place already is, and how often a chance of drought like ours comes true. usage: python3 drought_build.py DATA_FROM_drought_get YEAR MONTH [check]
YEAR MONTH is the last month before the season (December 2026 for January to March 2027). Writes data/drought/N.json, 64 places a file in the order of data/season/meta.json, and the test into data/season/meta.json.
Rain comes from the first of these that fits: a rain gauge within 40 km with 25 full years and readings to the last 45 days (GHCN-Daily, from data/past), CHIRPS in Africa, or GPCP.
Months a source has not reached yet are its usual rain times ERA5's share of usual for the same days. Days nobody has measured yet are filled with usual rain.
Drought means the lowest tenth of 12-month totals on the place's own record: the Bureau of Meteorology's "serious deficiency". The lowest twentieth is "severe"."""
import sys, os, json, gzip, datetime as D, numpy as np
from concurrent.futures import ProcessPoolExecutor as P
IN, Y1, M1 = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); CHECK = "check" in sys.argv
SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data"); J = lambda f: json.load(open(f"{SITE}/{f}")); PAST = J("past.json"); meta = J("season/meta.json"); KEYS = meta["keys"]
Y0 = 1950; N = (Y1 - Y0) * 12 + M1; at = lambda y, m: (y - Y0) * 12 + m - 1; ld = lambda y, m: (D.date(y + m // 12, m % 12 + 1, 1) - D.date(y, m, 1)).days
E = dict(np.load(IN + "/era.npz")); EK = {k: i for i, k in enumerate(E["keys"])}; EM = [tuple(int(x) for x in m) for m in E["months"]]; SETS = {}
for n in ("chirps", "gpcp"): z = np.load(f"{IN}/{n}.npz"); SETS[n] = ({k: i for i, k in enumerate(z["keys"])}, [at(*m) for m in z["months"]], z["v"])
LONG = "January February March April May June July August September October November December".split()

def gauge(i):   # monthly totals, and the days of the last month that were read
    b = gzip.open(f"{SITE}/past/{i}.gz").read(); d0, n, p = np.frombuffer(b, "<i4", 3); B = np.frombuffer(b, "u1", offset=12); m = (B[:n] & 2) > 0; a = B[n * 5:]; r = (a[:n].astype(int) + 256 * a[n:2 * n].astype(int)) / 10
    out, seen = np.full(N, np.nan), 0; base = D.date(1970, 1, 1)
    for t in range(N):
        y, q = Y0 + t // 12, t % 12 + 1; s = (D.date(y, q, 1) - base).days - d0; e = s + ld(y, q); s, e = max(0, s), min(n, e)
        if e <= s: continue
        k = m[s:e].sum()
        if t == N - 1: seen = int(np.where(m[s:e])[0][-1]) + 1 if k else 0; out[t] = r[s:e][m[s:e]].sum() * seen / max(k, 1) if k >= 0.7 * seen and seen else np.nan
        elif k >= 0.8 * ld(y, q): out[t] = r[s:e][m[s:e]].mean() * ld(y, q)
    return out, seen
def near(k, sat):   # satellite cells can take in wet mountains beside a dry town (Lima), so their usual year must resemble the place's own
    f = f"{SITE}/city/{k}.json"; own = sum(json.load(open(f if os.path.exists(f) else f"{SITE}/air/{k}.json"))["numbers"]["rain"]); return 0.6 < sat / max(own, 1) < 1.67 or max(own, sat) < 100
def series(k):
    """monthly rain to the last month, its source, and the date the measuring stops"""
    e = EK.get(k); best = None
    for i, km in PAST["places"].get(k, []):
        if km > 40 or i.startswith("G-"): continue
        v, seen = gauge(i); last = np.where(np.isfinite(v))[0]
        if len(last) and last[-1] >= N - 2 and np.isfinite(v[-13:-1]).sum() >= 11 and np.isfinite(v).sum() >= 300 and (not best or km < best[3]): best = (v, "gauge", seen, km, PAST["stations"][i][0].replace(" Amo", ""))
    if not best:
        if e is None: return None
        for n, name in (("chirps", "CHIRPS"), ("gpcp", "GPCP")):
            K, T, V = SETS[n]; v = np.full(N, np.nan); w = np.array([t < N for t in T]); v[np.array(T)[w]] = V[w, K[k]]
            if np.isfinite(v).sum() >= 300 and near(k, 12 * np.nanmean(v[at(1991, 1):])): best = (v, n, 0, 0, name); break
    if not best: return None
    v, src, seen, km, name = best; v = v.copy(); cal = np.arange(N) % 12; usual = np.array([np.nanmean(v[(cal == m) & (np.arange(N) >= at(1991, 1))]) if np.isfinite(v[(cal == m) & (np.arange(N) >= at(1991, 1))]).any() else np.nan for m in range(12)]); stop = D.date(Y1, M1, seen) if seen else None
    if not np.isfinite(usual).all(): return None
    for t in range(N - 6, N):
        y, m = Y0 + t // 12, t % 12 + 1; L = ld(y, m)
        if t == N - 1 and seen and np.isfinite(v[t]): v[t] += usual[m - 1] * (L - seen) / L; continue
        if np.isfinite(v[t]): continue
        if (y, m) in EM and e is not None: j = EM.index((y, m)); d = float(E["days"][j]); share = min(4.0, float(E["rain"][j, e]) / max(float(E["usual"][j, e]), 1.0)) if E["usual"][j, e] >= 3 else 1.0; v[t] = usual[m - 1] * (share * d / L + (L - d) / L); stop = D.date(y, m, int(d))
        else: v[t] = usual[m - 1]
    return v, src, km, name, (stop or D.date(Y1, M1, 1)).isoformat(), usual
def window(v, n, end):   # totals of n months ending at end, end - 12, ...: {year of the end: total}. One month in twelve may be missing
    out = {}; cal = np.arange(len(v)) % 12
    for t in range(end, n - 2, -12):
        w = v[t - n + 1:t + 1]
        if np.isfinite(w).sum() >= n - n // 12: u = np.where(np.isfinite(w), w, np.array([np.nanmean(v[cal == c]) for c in (np.arange(t - n + 1, t + 1) % 12)]) if not np.isfinite(w).all() else 0); out[Y0 + t // 12] = float(u.sum())
    return out
rank = lambda w, y: (sum(b < w[y] for q, b in w.items() if q != y) + 0.5 * sum(b == w[y] for q, b in w.items() if q != y)) / max(1, len(w) - 1)

def place(k):
    s = series(k)
    if s is None: return None
    v, src, km, name, stop, usual = s; v[N - 9:] = np.where(np.isfinite(v[N - 9:]), v[N - 9:], usual[np.arange(N - 9, N) % 12]); end = N - 1; W = {n: window(v, n, end) for n in (3, 12, 36)}
    if Y1 not in W[12] or len(W[12]) < 25: return None
    o = {"src": src, "name": name.replace("Regional Airport", "Airport"), "km": round(km), "to": stop, "year": round(float(usual.sum())), "rank": [round(100 * rank(W[n], Y1)) if Y1 in W[n] and len(W[n]) >= 25 else None for n in (3, 12, 36)]}
    # the 12 months that end with the season: nine are known
    ext = np.concatenate([v, np.full(3, np.nan)]); F = window(v, 12, end + 3 - 12); past = np.array(list(F.values())); full = [(t, v[t - 11:t + 1]) for t in range(end - 9, 10, -12) if np.isfinite(v[t - 11:t + 1]).all()]; cum = np.array([np.cumsum(w) for _, w in full])
    if len(cum) < 20: return None
    q = lambda p: [round(float(x)) for x in np.quantile(cum, p, axis=0)]; o.update(sofar=[round(float(x), 1) for x in np.cumsum(v[end - 8:end + 1])], q10=q(0.1), q50=q(0.5), q90=q(0.9), low=[round(float(np.quantile(past, 0.1)), 1), round(float(np.quantile(past, 0.05)), 1), round(float(np.quantile(past, 0.3)), 1)], season=round(float(usual[[(M1 + i) % 12 for i in range(3)]].sum()), 1))
    o["years"] = [min(W[12]), [round(W[12][y]) if y in W[12] else None for y in range(min(W[12]), Y1 + 1)]]
    if CHECK:   # for each year since 1991: nine months known, the last three drawn from other years
        c, T = [], {y: v[at(y, (M1 + 2) % 12 + 1) - 11:at(y, (M1 + 2) % 12 + 1) + 1] for y in range(Y0 + 1, Y1 + 1) if at(y, (M1 + 2) % 12 + 1) < N}; T = {y: w for y, w in T.items() if len(w) == 12 and np.isfinite(w).all()}
        for y in T:
            if y < 1991: continue
            others = [T[z] for z in T if z != y]
            if len(others) < 25: continue
            low = np.quantile([w.sum() for w in others], 0.1); p = np.mean([T[y][:9].sum() + w[9:].sum() < low for w in others]); c.append((y, float(p), bool(T[y].sum() < low)))
        o["check"] = c
    return o
if __name__ == "__main__":
    with P(4) as x: R = dict(zip(KEYS, x.map(place, KEYS, chunksize=30)))
    ok = {k: o for k, o in R.items() if o}; print(len(ok), "of", len(KEYS), {s: sum(o["src"] == s for o in ok.values()) for s in ("gauge", "chirps", "gpcp")}); r = np.array([o["rank"][1] for o in ok.values()]); print("share in drought now %.1f%%, severe %.1f%%" % (100 * (r < 10).mean(), 100 * (r < 5).mean()))
    if CHECK:
        A = [(k, *c) for k, o in ok.items() for c in o.pop("check")]; p = np.array([a[2] for a in A]); h = np.array([a[3] for a in A]); yr = np.array([a[1] for a in A]); rows = []
        for a, b in ((0, .02), (.02, .1), (.1, .25), (.25, .5), (.5, .75), (.75, .95), (.95, 1.01)): w = (p >= a) & (p < b); rows.append([round(float(p[w].mean()), 3), round(float(h[w].mean()), 3), int(w.sum())]); print("said %.0f%%, happened %.0f%%, %d times" % (100 * p[w].mean(), 100 * h[w].mean(), w.sum()))
        base = h.mean(); skill = 1 - ((p - h) ** 2).mean() / ((base - h) ** 2).mean(); rng = np.random.default_rng(1); ys = np.unique(yr); b = [1 - ((p - h)[s] ** 2).mean() / ((h[s] - base) ** 2).mean() for s in (np.concatenate([np.where(yr == q)[0] for q in rng.choice(ys, len(ys))]) for _ in range(300))]; print("base rate %.1f%%, skill %.2f (%.2f to %.2f), hit rate when said 50%% or more %.0f%%" % (100 * base, skill, *np.quantile(b, [.1, .9]), 100 * h[p >= .5].mean()))
        meta["test"]["drought"] = {"bins": rows, "skill": round(float(skill), 2), "years": [int(ys[0]), int(ys[-1])], "places": len({a[0] for a in A})}
        # how well the wide-area source agrees with a gauge: difference in the 12-month rank
        g = [k for k, o in ok.items() if o["src"] == "gauge" and k in SETS["gpcp"][0]]; d = []
        for k in g[::6]:
            v = np.full(N, np.nan); K, T, V = SETS["gpcp"]; w = np.array([t < N for t in T]); v[np.array(T)[w]] = V[w, K[k]]; a, b = window(v, 12, N - 13), dict(zip(range(ok[k]["years"][0], Y1 + 1), ok[k]["years"][1])); both = [y for y in a if b.get(y) is not None]
            if len(both) >= 25: a, b = {y: a[y] for y in both}, {y: b[y] for y in both}; d += [abs(rank(a, y) - rank(b, y)) for y in both]
        print("GPCP against gauges, typical gap in rank %.0f points" % (100 * np.median(d))); meta["test"]["drought"]["gap"] = round(float(100 * np.median(d)))
    os.makedirs(SITE + "/drought", exist_ok=True)
    for f in range(0, len(KEYS), meta.get("per", 64)): json.dump([R[k] for k in KEYS[f:f + 64]], open(f"{SITE}/drought/{f // 64}.json", "w"), separators=(",", ":"), allow_nan=False)
    json.dump(meta, open(SITE + "/season/meta.json", "w"), separators=(",", ":"))
    for k in "perth sydney melbourne darwin capetown nairobi london singapore cairo denver losangeles".split(): o = R.get(k); print(k, o and (o["src"], o["name"], o["km"], o["to"], "year", o["year"], "rank 3/12/36", o["rank"], "so far", o["sofar"][-1], "drought line", o["low"], "season", o["season"]))
