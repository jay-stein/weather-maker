"""How well do the daily and first-week forecasts carry over to a place that is not on the list? Each listed place in turn is treated as if it had been typed in: its forecast is made only from its neighbours', moved by the difference between
their monthly averages, as weeks.js does. usage: days_near.py SITE PAST.npz OBS.npz   Forecasts are from years left out of the fitting."""
import sys, os, json, warnings, numpy as np
warnings.filterwarnings("ignore"); S = sys.argv[1]; P, OB = np.load(sys.argv[2]), np.load(sys.argv[3]); t, F, O, K = P["t"], P["f"], OB["x"], [str(k) for k in OB["k"]]; la, lo = OB["lat"], OB["lon"]; n, N = len(t), len(K)
A = np.datetime64("2006-01-01"); d0 = (t - A).astype(int); year = t.astype("datetime64[Y]").astype(int)
def load(k):
    p = f"{S}/data/city/{k}.json"; j = json.load(open(p if os.path.exists(p) else f"{S}/data/air/{k}.json")); return j.get("numbers", j)
num = [load(k) for k in K]; M = {q: np.array([v[q] for v in num], float) for q in ("max", "min", "sdmax", "sdmin", "rain")}
def month(V, day):   # monthly numbers, sliding between the middles of months
    d = (A + day).astype("datetime64[D]"); m = d.astype("datetime64[M]"); i = m.astype(int) % 12; f = ((d - m).astype(int) + 0.5) / 30.4 - 0.5; j = np.where(f < 0, (i - 1) % 12, (i + 1) % 12); w = abs(f); return ((1 - w) * V[:, i] + w * V[:, j]).T
r = np.pi / 180; X = np.stack([np.cos(la * r) * np.cos(lo * r), np.cos(la * r) * np.sin(lo * r), np.sin(la * r)], 1); KM = 6371 * np.arccos(np.clip(X @ X.T, -1, 1)); np.fill_diagonal(KM, 1e9); near = KM.min(1)
W = np.zeros((N, N))
for s in range(N): o = np.argsort(KM[s])[:3]; o = o[KM[s][o] <= max(1.6 * near[s], 60)]; W[s, o] = 1 / np.maximum(KM[s][o], 10) ** 2; W[s] /= W[s].sum()
bins = [(0, 60), (60, 120), (120, 250), (250, 400), (400, 2000)]; print("places in each band", [int(((near >= a) & (near < b)).sum()) for a, b in bins])
B = np.array([[np.nanmean(O[s, v][((A + np.arange(O.shape[2])).astype("datetime64[M]").astype(int) % 12) == m]) for m in range(12)] for v in (0, 1) for s in range(N)]).reshape(2, N, 12)
def week1(a=2):   # does the first week land on the right side of usual, and how far out is it?
    dd = [np.clip(d0 + a + g, 0, O.shape[2] - 1) for g in range(7)]; keep = d0 + a + 6 < O.shape[2]
    for v, (name, mean, sd) in enumerate((("high", "max", "sdmax"), ("low", "min", "sdmin"))):
        y = np.where(keep[:, None], np.mean([O[:, v][:, x].T for x in dd], 0), np.nan); u = np.mean([month(B[v], x) for x in dd], 0); m, z = month(M[mean], dd[3]), month(M[sd], dd[3]); x = F[:, v, a:a + 7].mean(1); p = np.full(y.shape, np.nan)
        for q in np.unique(year):
            te = year == q
            for s in range(N): k = ~te & np.isfinite(y[:, s]); D = np.stack([np.ones(n), x[:, s], u[:, s]], 1); p[te, s] = D[te] @ np.linalg.lstsq(D[k], y[k, s], rcond=None)[0]
        g = m + z * (((p - m) / z) @ W.T); ok = np.isfinite(y)
        print("week 1", name, " | ".join(f"{b0}-{b1} km: right side own {np.mean(((p > u) == (y > u))[:, w][ok[:, w]]):.0%}, neighbours {np.mean(((g > m) == (y > u))[:, w][ok[:, w]]):.0%}, spread x{np.nanstd((y - g)[:, w]) / np.nanstd((y - p)[:, w]):.2f}" for b0, b1 in bins if (w := (near >= b0) & (near < b1)).any()))
week1()
near2 = [(0, 120), (120, 400)]; table = {"spread": [[[], []], [[], []]], "miss": [[], []], "held": [[[], []], [[], []]]}   # by lead day: how much wider each range must be, and the typical miss of the high (these go into weeks.js)
for a in range(1, 11):
    day = d0 + a; keep = day < O.shape[2]; at = np.clip(day, 0, O.shape[2] - 1)
    for v, (name, mean, sd) in enumerate((("high", "max", "sdmax"), ("low", "min", "sdmin"))):
        y = np.where(keep[:, None], O[:, v][:, at].T, np.nan); u = month(B[v], day); p = np.full(y.shape, np.nan)
        for q in np.unique(year):
            te = year == q
            for s in range(N): k = ~te & np.isfinite(y[:, s]); D = np.stack([np.ones(n), F[:, v, a, s], u[:, s]], 1); p[te, s] = D[te] @ np.linalg.lstsq(D[k], y[k, s], rcond=None)[0]
        m, z = month(M[mean], day), month(M[sd], day); dep = p - m; half = np.nanstd(y - p, 0) * 1.2816; first = p[:, KM.argmin(1)]; moved = m + z * ((dep / z) @ W.T); f = lambda g, w: np.nanmean(abs(y - g)[:, w])
        said = z * ((half / z) @ W.T)   # the neighbours' own range, moved the same way
        for b, (x, e) in enumerate(near2):
            w = (near >= x) & (near < e); r = (abs(y - moved) / said)[:, w]; wide = np.nanquantile(r, 0.8); table["spread"][v][b].append(round(float(max(1, wide)), 2)); table["held"][v][b].append(round(float(np.nanmean(r <= 1)), 2))
            if v == 0: table["miss"][b].append(round(float(f(moved, w)), 2))
            print(a, name, f"{x}-{e} km: own forecast {f(p, w):.2f}, copying the nearest {f(first, w):.2f}, moved {f(moved, w):.2f}, monthly average {f(m, w):.2f}")
    wet = np.where(keep[:, None] & np.isfinite(O[:, 2][:, at].T), O[:, 2][:, at].T >= 1, np.nan); q = F[:, 2, a]; g = q @ W.T
    for x, e in near2: w = (near >= x) & (near < e); print(a, "rain", f"{x}-{e} km, squared miss: own {np.nanmean((wet - q)[:, w] ** 2):.3f}, neighbours {np.nanmean((wet - g)[:, w] ** 2):.3f}, usual {np.nanvar(wet[:, w]):.3f}")
print(json.dumps(table))
