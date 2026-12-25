"""Learns, from past forecasts, how far to trust the European Centre's 46-day forecast for each week ahead at Australian places. Run once (and again if ECMWF changes its model).
usage: weeks_fit.py PAST.npz OBS.npz OUT.npz TEST.json   PAST and OBS come from weeks_past.py.
A week is any seven days starting LEAD days after the forecast began. For each, a run's average high and low and its rain are compared with the same dates in the other years' past runs (within nine days).
Every number that judges the forecast comes from years left out of the fitting. OUT holds the usual weather, the model's own usual and the shares to believe. TEST holds how often it was right."""
import sys, json, warnings, numpy as np
from scipy.optimize import minimize_scalar
warnings.filterwarnings("ignore")
P, OB = np.load(sys.argv[1]), np.load(sys.argv[2]); t, G, O = P["t"], P["g"], OB["x"]; la = OB["lat"]; S = len(la); A = np.datetime64("2006-01-01"); d0 = (t - A).astype(int); year = t.astype("datetime64[Y]").astype(int) + 1970; doy = (t - t.astype("datetime64[Y]")).astype(int); YR = np.unique(year)
LEADS = range(1, 39); near = lambda a, b: np.minimum(abs(a - b), 365 - abs(a - b)); OTHER = ((near(doy[:, None], doy[None]) <= 9) & (abs(d0[:, None] - d0[None]) > 200)).astype("f4"); NODES = np.arange(0, 366, 6); AT = (near(NODES[:, None], doy[None]) <= 9).astype("f4")
north = la > -23.5; AREAS = [north, ~north]; rng = np.random.default_rng(1); SUM = np.nancumsum(np.concatenate([np.zeros((3, S, 1)), O.transpose(1, 0, 2)], 2), 2); GOOD = np.cumsum(np.concatenate([np.zeros((3, S, 1)), np.isfinite(O.transpose(1, 0, 2))], 2), 2)
def week(a):
    """Runs (variable, start, place: mean and mean square) and real weather for days a to a+6. A night's low is read the next morning, so the model's lows are taken a day earlier. Rain is a square root."""
    F = [G[:, 0, :, a:a + 7].mean(2), G[:, 1, :, a - 1:a + 6].mean(2), np.sqrt(np.maximum(G[:, 2, :, a:a + 7].sum(2), 0))]; Y = np.full((3, len(t), S), np.nan)
    for q, s in enumerate(d0 + a):
        if s + 7 < SUM.shape[2]: n = GOOD[:, :, s + 7] - GOOD[:, :, s]; Y[:, q] = np.where(n >= 6, (SUM[:, :, s + 7] - SUM[:, :, s]) / np.maximum(n, 1), np.nan)
    Y[2] = np.sqrt(np.maximum(Y[2], 0) * 7); return np.stack([f.mean(1) for f in F]), np.stack([(f ** 2).mean(1) for f in F]), Y
def usual(W, Y):   # the usual (middle, for rain) and the spread over chosen starts
    b, s = np.full((3, len(W), S), np.nan), np.full((3, len(W), S), np.nan)
    for q, w in enumerate(W): r = Y[:, w > 0]; b[:2, q] = np.nanmean(r[:2], 1); b[2, q] = np.nanmedian(r[2], 0); s[:, q] = np.nanstd(r, 1)
    return b, s
shape = (len(LEADS), 3, len(NODES), S); mu, sg, b0, s0 = (np.zeros(shape, "f4") for _ in range(4)); share, steep, miss = (np.zeros((len(LEADS), 3, 2), "f4") for _ in range(3)); test = []
for i, a in enumerate(LEADS):
    m, m2, Y = week(a); ref = lambda W: (np.einsum("ij,vjk->vik", W, m) / W.sum(1)[None, :, None], np.einsum("ij,vjk->vik", W, m2) / W.sum(1)[None, :, None])
    c, c2 = ref(OTHER); z = (m - c) / np.sqrt(np.maximum(c2 - c ** 2, 1e-6)); b, s = usual(OTHER, Y); c, c2 = ref(AT); mu[i], sg[i] = c, np.sqrt(np.maximum(c2 - c ** 2, 1e-6)); b0[i], s0[i] = usual(AT, Y); e = (Y - b) / np.maximum(s, 1e-6)
    for v in range(3):
        for k, area in enumerate(AREAS):
            ok = np.isfinite(e[v]) & (s[v] > 1e-6) & ((v < 2) | (b[v] > 1)) & area; left = np.full(ok.shape, np.nan); p = left.copy()
            def learn(w):
                x, y = z[v][w], e[v][w]; up = y > 0; f = lambda q: np.mean(np.where(up, np.log1p(np.exp(-q * x)), np.log1p(np.exp(q * x)))); return (x * y).sum() / (x * x).sum(), minimize_scalar(f, bounds=(0, 4), method="bounded", options=dict(xatol=0.01)).x
            for q in YR: w = (year == q)[:, None]; B, L = learn(ok & ~w); left = np.where(ok & w, e[v] - B * z[v], left); p = np.where(ok & w, 1 / (1 + np.exp(-L * z[v])), p)
            by = np.array([[np.nansum(left[year == q] ** 2), (e[v][year == q] ** 2)[ok[year == q]].sum()] for q in YR]); pick = by[rng.integers(0, len(YR), (1000, len(YR)))].sum(1); cut = 1 - by[:, 0].sum() / by[:, 1].sum(); sure = np.maximum(p, 1 - p); right = (p >= 0.5) == (e[v] > 0); lean = ok & (sure >= 0.6)
            share[i, v, k], steep[i, v, k] = learn(ok); miss[i, v, k] = np.sqrt(by[:, 0].sum() / ok.sum()); test.append(dict(lead=a, v=v, area=k, cut=round(float(cut), 3), low=round(float(np.percentile(1 - pick[:, 0] / pick[:, 1], 5)), 3), right=round(float(right[ok].mean()), 3), leaned=round(float(lean.sum() / ok.sum()), 3), leanright=round(float(right[lean].mean()), 3) if lean.sum() > 100 else None, held=round(float((abs(left[ok]) < 1.2816 * miss[i, v, k]).mean()), 3)))
np.savez_compressed(sys.argv[3], key=OB["k"], lat=la, lon=OB["lon"], nodes=NODES, mu=mu.astype("f2"), sg=sg.astype("f2"), b0=b0.astype("f2"), s0=s0.astype("f2"), share=share, steep=steep, miss=miss)
json.dump(dict(starts=len(t), first=str(t[0]), last=str(t[-1]), places=S, rows=test), open(sys.argv[4], "w"))
for v, n in enumerate(("high", "low", "rain")): [print(n, ("north", "south")[k], " ".join(f"{r['lead']}:{r['cut']:.2f}/{r['low']:.2f}/{r['right']:.2f}" for r in test if r["v"] == v and r["area"] == k and r["lead"] % 4 == 1)) for k in (0, 1)]
