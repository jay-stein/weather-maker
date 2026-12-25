"""Learns how to turn the European forecast at any spot in Australia into a daily high, low and chance of rain, and a first week, knowing only the place's monthly numbers. days_spot.py showed that this beats borrowing from places around it.
usage: spot_fit.py SITE PLACES.npz CLIMATE.npz OBS.npz FIT.npz OUT.json [NODES]   PLACES and CLIMATE come from days_grid.py join, OBS from weeks_past.py, FIT is build/weeks/fit.npz.
Every score is for places AND years left out of the fitting. A departure is the forecast less what the same model usually says there; g is the real weather's departure from the monthly number in shares of the place's day-to-day spread."""
import sys, os, json, warnings, numpy as np
warnings.filterwarnings("ignore"); S = sys.argv[1]; P, CL, OB, FT = (np.load(f) for f in sys.argv[2:6]); t, F, O, K = P["t"], P["f"], OB["x"], [str(k) for k in OB["k"]]; la, lo = OB["lat"], OB["lon"]; n, N = len(t), len(K); A = np.datetime64("2006-01-01"); d0 = (t - A).astype(int); year = t.astype("datetime64[Y]").astype(int); YR = np.unique(year)
step = int(sys.argv[7]) if len(sys.argv) > 7 else 1; area = np.where(la > -23.5, 0, 1); part = np.arange(N) % 5; DAYS = np.array([31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31])
def load(k): p = f"{S}/data/city/{k}.json"; return json.load(open(p if os.path.exists(p) else f"{S}/data/air/{k}.json"))["numbers"]
num = [load(k) for k in K]; M = {q: np.array([v[q] for v in num], float) for q in ("max", "min", "sdmax", "sdmin", "wet", "rain")}; M["often"] = np.clip(M["wet"] / DAYS, 0.005, 0.95); M["daily"] = M["rain"] / DAYS
mon = (A + np.arange(O.shape[2])).astype("datetime64[M]").astype(int) % 12; TRUE = np.array([[np.nanmean(O[s, v][mon == m]) for m in range(12)] for v in (0, 1) for s in range(N)]).reshape(2, N, 12)
def month(V, day): d = A + day; m = d.astype("datetime64[M]"); i = m.astype(int) % 12; f = ((d - m).astype(int) + 0.5) / 30.4 - 0.5; j = np.where(f < 0, (i - 1) % 12, (i + 1) % 12); w = abs(f); return ((1 - w) * V[:, i] + w * V[:, j]).T
def waves(day): d = A + day; x = 2 * np.pi * ((d - d.astype("datetime64[Y]")).astype(int) + 0.5) / 365.25; return np.stack([np.ones(len(x)), np.cos(x), np.sin(x), np.cos(2 * x), np.sin(2 * x)], 1)
C = CL["c"][:, :, :, ::step, ::step] / 100.0; i, j = (-9 - la) * 4 / step, (lo - 111) * 4 / step; i0, j0 = i.astype(int), j.astype(int); u, v_ = i - i0, j - j0; j1 = np.minimum(j0 + 1, C.shape[4] - 1); c = (1 - u) * (1 - v_) * C[..., i0, j0] + (1 - u) * v_ * C[..., i0, j1] + u * (1 - v_) * C[..., i0 + 1, j0] + u * v_ * C[..., i0 + 1, j1]   # day, wave, variable, place
DEP = np.stack([np.stack([F[:, q, a] - waves(d0 + a) @ c[a, :, k] for a in range(15)]) for k, q in enumerate((0, 1, 3))])   # variable, day, start, place
logit = lambda p, e: np.log(np.clip(p, e, 1 - e) / (1 - np.clip(p, e, 1 - e))); lsq = lambda X, y: np.linalg.lstsq(X, y, rcond=None)[0]
def left(g, X):   # predictions for places and years left out, and the fit to everything
    ok = np.isfinite(g); out = np.full(g.shape, np.nan)
    for q in YR:
        for p in range(5): k = ok & (year != q)[:, None] & (part != p); B = lsq(X[k], g[k]); w = np.ix_(year == q, part == p); out[w] = X[w] @ B
    return out, lsq(X[ok], g[ok])
one = lambda x: np.stack([np.ones_like(x), x], -1); r2 = lambda x, k=3: round(float(x), k); obs = lambda v, day: np.where((day < O.shape[2])[:, None], O[:, v][:, np.clip(day, 0, O.shape[2] - 1)].T, np.nan)
off = [r2(np.mean(TRUE[v] - M[q])) for v, q in enumerate(("max", "min"))]; out = dict(starts=n, first=str(t[0]), last=str(t[-1]), off=off, step=step, day=[], rain=[], week=[], right=[]); print("official highs and lows less the page's numbers", off)
for a in range(1, 11):
    row = []
    for v, (q, s) in enumerate((("max", "sdmax"), ("min", "sdmin"))):
        m, z, y = month(M[q], d0 + a), month(M[s], d0 + a), obs(v, d0 + a); X = one(DEP[v, a] / z); g = (y - m) / z; p, B = left(g, X); e = (g - p) * z; sd = np.nanstd(g - p); mt = month(TRUE[v], d0 + a); gt = (y - mt) / z; pt, Bt = left(gt, X); et = (gt - pt) * z
        row.append([r2(B[0]), r2(B[1]), r2(sd), r2(np.nanmean(abs(e)), 2), r2(np.nanmean(abs(et)), 2), r2(Bt[0])]); print(a, q, "miss", row[-1][3], "with official averages", row[-1][4], "held", r2(np.nanmean(abs(g - p) <= 1.2816 * sd), 2), "by area", [r2(np.nanmean(abs(e[:, area == k])), 2) for k in (0, 1)], "monthly", r2(np.nanmean(abs(y - mt)), 2))
    out["day"].append(row); y = obs(2, d0 + a); y = np.where(np.isfinite(y), (y >= 1) * 1.0, np.nan); b = month(M["often"], d0 + a); X = np.stack([np.ones_like(y), logit(F[:, 2, a], 0.02), logit(b, 0.01)], -1); g = np.full(y.shape, np.nan)
    def curve(k):
        c_ = np.zeros(3)
        for _ in range(8): h = 1 / (1 + np.exp(-X[k] @ c_)); c_ += np.linalg.solve((X[k] * (h * (1 - h))[:, None]).T @ X[k], X[k].T @ (y[k] - h))
        return c_
    for q in YR:
        for p in range(5): w = np.ix_(year == q, part == p); g[w] = 1 / (1 + np.exp(-X[w] @ curve(np.isfinite(y) & (year != q)[:, None] & (part != p))))
    out["rain"].append([r2(x) for x in curve(np.isfinite(y))]); print(a, "rain squared miss", r2(np.nanmean((y - g) ** 2)), "usual", r2(np.nanmean((y - b) ** 2)), "said and came", [(r2(np.nanmean(g[k]), 2), r2(np.nanmean(y[k]), 2)) for l, h in ((0, .1), (.1, .3), (.3, .5), (.5, .7), (.7, 1.01)) for k in [(g >= l) & (g < h) & np.isfinite(y)]], flush=True)
# A week's rain, as a square root: the usual (middle) and the spread, from the monthly rain and wet days alone.
nodes = FT["nodes"]; at = lambda q: month(M[q], nodes + 5 + 730); shape = lambda R, W: np.stack([np.ones_like(R), np.sqrt(R * 7), np.sqrt(W * 7), W * 7], -1); X = shape(at("daily"), at("often")); b0, s0 = (FT[k][0, 2].astype(float) for k in ("b0", "s0")); out["usualrain"] = [[r2(x) for x in lsq(X.reshape(-1, 4), y.ravel())] for y in (b0, s0)]
out["sd"] = [[r2(np.median(FT["s0"][8, v][:, area == k] / at(q)[:, area == k])) for k in (0, 1)] for v, q in enumerate(("sdmax", "sdmin"))]   # a week's spread as a share of a day's
total = lambda v, a: sum(np.nan_to_num(obs(v, d0 + a + g)) for g in range(7)); full = lambda v, a: sum(np.isfinite(obs(v, d0 + a + g)) * 1 for g in range(7))
for a in range(1, 9):
    row, rr = [], []
    for v, (q, s) in enumerate((("max", "sdmax"), ("min", "sdmin"), ("rain", ""))):
        x = DEP[v, a:a + 7].mean(0); mid = d0 + a + 3
        if v < 2: y = np.where(full(v, a) >= 6, total(v, a) / np.maximum(full(v, a), 1), np.nan); m, z = month(M[q], mid), month(M[s], mid); use = np.mean([month(TRUE[v], mid)], 0)
        else: y = np.sqrt(np.where(full(2, a) == 7, total(2, a), np.nan)); X = shape(month(M["daily"], mid), month(M["often"], mid)); m, z = np.maximum(X @ out["usualrain"][0], 0), np.maximum(X @ out["usualrain"][1], 0.2); use = m
        g = (y - m) / z; ok = np.isfinite(g) & ((v < 2) | (m > 1)); g = np.where(ok, g, np.nan); p, B = left(g, one(x / z)); sd = np.nanstd(g - p); o = off[v] if v < 2 else 0; hit = ((m + z * p) > m + o) == (y > use); row.append([r2(B[0]), r2(B[1]), r2(sd)]); rr.append([r2(hit[ok & (area == k)].mean()) for k in (0, 1)]); print("week from day", a, q, "right side", rr[-1], "held", r2(np.mean(abs(g - p)[ok] <= 1.2816 * sd), 2))
    out["week"].append(row); out["right"].append(rr)
out["usual"] = r2(np.nanmean([np.nanmean(abs(obs(0, d0 + a) - month(TRUE[0], d0 + a))) for a in range(1, 11)]), 2); json.dump(out, open(sys.argv[6], "w"), separators=(",", ":"))
