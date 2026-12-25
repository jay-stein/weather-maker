"""Is the European forecast read at the exact spot better, for a place with no weather station on the list, than borrowing from the listed places around it (days_near.py)? Each of the 62 places in turn is treated as if a visitor had typed it in: only its
monthly numbers are known. The spot's own forecast is taken as a departure from what the same model usually says there at that time of year and that many days ahead, so its fixed errors (a hill or coast it cannot see) drop out. How much of the departure to
believe is learned from the OTHER places, in other years. usage: days_spot.py SITE PAST.npz OBS.npz"""
import sys, os, json, warnings, numpy as np
warnings.filterwarnings("ignore"); S = sys.argv[1]; P, OB = np.load(sys.argv[2]), np.load(sys.argv[3]); t, F, O, K = P["t"], P["f"], OB["x"], [str(k) for k in OB["k"]]; la, lo = OB["lat"], OB["lon"]; n, N = len(t), len(K)
A = np.datetime64("2006-01-01"); d0 = (t - A).astype(int); year = t.astype("datetime64[Y]").astype(int); YR = np.unique(year)
def load(k): p = f"{S}/data/city/{k}.json"; return json.load(open(p if os.path.exists(p) else f"{S}/data/air/{k}.json"))["numbers"]
num = [load(k) for k in K]; M = {q: np.array([v[q] for v in num], float) for q in ("max", "min", "sdmax", "sdmin", "wet")}; M["wet"] = np.clip(M["wet"] / np.array([31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]), 0.005, 0.95)
def month(V, day):
    d = (A + day).astype("datetime64[D]"); m = d.astype("datetime64[M]"); i = m.astype(int) % 12; f = ((d - m).astype(int) + 0.5) / 30.4 - 0.5; j = np.where(f < 0, (i - 1) % 12, (i + 1) % 12); w = abs(f); return ((1 - w) * V[:, i] + w * V[:, j]).T
def waves(day): x = 2 * np.pi * ((A + day - (A + day).astype("datetime64[Y]")).astype(int) + 0.5) / 365.25; return np.stack([np.ones(len(x)), np.cos(x), np.sin(x), np.cos(2 * x), np.sin(2 * x)], 1)
r = np.pi / 180; X = np.stack([np.cos(la * r) * np.cos(lo * r), np.cos(la * r) * np.sin(lo * r), np.sin(la * r)], 1); KM = 6371 * np.arccos(np.clip(X @ X.T, -1, 1)); np.fill_diagonal(KM, 1e9); near = KM.min(1); logit = lambda p, e: np.log(np.clip(p, e, 1 - e) / (1 - np.clip(p, e, 1 - e)))
def weights(least):   # neighbours no nearer than this, to see how each method copes with remoteness
    W, D = np.zeros((N, N)), np.where(KM < least, 1e9, KM)
    for s in range(N): o = np.argsort(D[s])[:3]; o = o[D[s][o] <= max(1.6 * D[s][o[0]], 60)]; W[s, o] = 1 / np.maximum(D[s][o], 10) ** 2; W[s] /= W[s].sum()
    return W, D.min(1)
LEAST = (0, 120, 250, 400); WW = [weights(q) for q in LEAST]
bands = [(0, 120), (120, 400), (400, 2000)]; B = np.array([[np.nanmean(O[s, v][((A + np.arange(O.shape[2])).astype("datetime64[M]").astype(int) % 12) == m]) for m in range(12)] for v in (0, 1) for s in range(N)]).reshape(2, N, 12); f2 = lambda g, y, w: float(np.nanmean(abs(y - g)[:, w]))
for a in map(int, os.environ.get("DAYS", "1 2 3 5 7 9 10").split()):
    day = d0 + a; keep = day < O.shape[2]; at = np.clip(day, 0, O.shape[2] - 1); H = waves(day)
    for v, (name, mean, sd) in enumerate((("high", "max", "sdmax"), ("low", "min", "sdmin"))):
        y = np.where(keep[:, None], O[:, v][:, at].T, np.nan); u = month(B[v], day); m, z = month(M[mean], day), month(M[sd], day); own, spot, both = (np.full(y.shape, np.nan) for _ in range(3)); hood = [np.full(y.shape, np.nan) for _ in WW]; mixed = [np.full(y.shape, np.nan) for _ in WW]
        for q in YR:
            te = year == q; tr = ~te; c = np.linalg.lstsq(H[tr], F[tr, v, a], rcond=None)[0]; e = F[:, v, a] - H @ c; s_ = np.sqrt(np.maximum((e[tr] ** 2).mean(0), 0.01)); p = np.full(y.shape, np.nan)
            for s in range(N): k = tr & np.isfinite(y[:, s]); D = np.stack([np.ones(n), F[:, v, a, s], u[:, s]], 1); p[:, s] = D @ np.linalg.lstsq(D[k], y[k, s], rcond=None)[0]
            own[te] = p[te]; dep = (p - m) / z; g = (y - m) / z; x = e / s_; x2 = e / z
            nb = [dep @ w.T for w, _ in WW]
            for i in range(len(WW)): hood[i][te] = (m + z * nb[i])[te]
            for s in range(N):
                k = tr[:, None] & np.isfinite(g); k[:, s] = False; fit = lambda Z: np.linalg.lstsq(np.stack([np.ones(k.sum())] + [q_[k] for q_ in Z], 1), g[k], rcond=None)[0]
                c1 = fit([x2]); spot[te, s] = (m + z * (c1[0] + c1[1] * x2))[te, s]
                for i in range(len(WW)): c2 = fit([x2, nb[i]]); mixed[i][te, s] = (m + z * (c2[0] + c2[1] * x2 + c2[2] * nb[i]))[te, s]
        for i, (lo_, hi_) in enumerate(bands): w = (near >= lo_) & (near < hi_); print(a, name, f"{lo_}-{hi_} km ({w.sum()} places): own correction {f2(own, y, w):.2f}, around it {f2(hood[0], y, w):.2f}, at the spot {f2(spot, y, w):.2f}, both {f2(mixed[0], y, w):.2f}, monthly average {f2(m, y, w):.2f}")
        al = np.ones(N, bool); print(a, name, "all places, nearest at least " + "; ".join(f"{q} km: around it {f2(hood[i], y, al):.2f}, at the spot {f2(spot, y, al):.2f}, both {f2(mixed[i], y, al):.2f}" for i, q in enumerate(LEAST)), flush=True)
    wet = np.where(keep[:, None] & np.isfinite(O[:, 2][:, at].T), O[:, 2][:, at].T >= 1, np.nan); q_ = logit(F[:, 2, a], 0.02); b = logit(month(M["wet"], day), 0.01); out = np.full(wet.shape, np.nan)
    for q in YR:
        te = year == q
        for part in range(5):   # a fifth of the places at a time
            hold = np.arange(N) % 5 == part; k = (~te)[:, None] & np.isfinite(wet) & ~hold; Z, Y, c = np.stack([np.ones(k.sum()), q_[k], b[k]], 1), wet[k], np.zeros(3)
            for _ in range(8): h = 1 / (1 + np.exp(-Z @ c)); c += np.linalg.solve((Z * (h * (1 - h))[:, None]).T @ Z, Z.T @ (Y - h))
            out[np.ix_(te, hold)] = 1 / (1 + np.exp(-(c[0] + c[1] * q_ + c[2] * b)))[np.ix_(te, hold)]
    sq = lambda g, w: np.nanmean((wet - g)[:, w] ** 2); print(a, "rain, squared miss:", "; ".join(f"{x}-{e} km: around it {sq(F[:, 2, a] @ WW[0][0].T, w):.3f}, at the spot {sq(out, w):.3f}, usual chance {sq(month(M['wet'], day), w):.3f}" for x, e in bands if (w := (near >= x) & (near < e)).any()), flush=True)
