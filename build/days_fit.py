"""Learns how to turn the European Centre's 15-day forecast into a daily high, low and chance of rain at Australian places, and how far ahead that can be trusted. Run once, and again if ECMWF changes its model.
usage: days_fit.py PAST.npz OBS.npz OUT.npz TEST.json   PAST comes from days_past.py, OBS from weeks_past.py.
A day's high, low and rain are corrected with a line fitted at that place (or, for rain, everywhere) for that many days ahead, to every other forecast from different years. TEST holds how far out each was in years left out of the fitting."""
import sys, json, warnings, numpy as np
warnings.filterwarnings("ignore"); P, OB = np.load(sys.argv[1]), np.load(sys.argv[2]); t, F, O = P["t"], P["f"], OB["x"]; A = np.datetime64("2006-01-01"); d0 = (t - A).astype(int); year = t.astype("datetime64[Y]").astype(int) + 1970; YR = np.unique(year); S = F.shape[-1]
alldays = np.arange(O.shape[2]); date = A + alldays; DOY = (date - date.astype("datetime64[Y]")).astype(int); AY = date.astype("datetime64[Y]").astype(int) + 1970
near = lambda q: np.minimum(abs(DOY - q), 365 - abs(DOY - q)) <= 9
def usual(keep):   # by day of the year: average high and low, share of days with 1 mm
    u = np.zeros((3, 366, S)); w = np.where(np.isfinite(O[:, 2]), (O[:, 2] >= 1) * 1.0, np.nan)
    for q in range(0, 366, 3): m = near(q) & keep; u[:, q:q + 3] = np.stack([np.nanmean(O[:, 0][:, m], 1), np.nanmean(O[:, 1][:, m], 1), np.nanmean(w[:, m], 1)])[:, None]
    u[2] = np.where(np.isfinite(u[2]), u[2], np.nanmean(u[2], 1)[:, None]); return u   # a place with no gauge gets the average
L = F.shape[2]; coef = np.zeros((L, 3, 3, S)); miss = np.zeros((L, 2, S)); test = []; U = {y: usual((AY != y) & (AY < 2026)) for y in YR}; full = usual(AY < 2026)
logit = lambda p, e: np.log(np.clip(p, e, 1 - e) / (1 - np.clip(p, e, 1 - e)))
def fit(a, v, tr, u):   # departure from usual (or rain's 0 to 1) on the model's own; three numbers a place
    x, day = F[:, v, a], np.clip(d0 + a, 0, O.shape[2] - 1); obs = O[:, min(v, 2), :][:, day].T; obs = np.where((d0 + a < O.shape[2])[:, None], obs, np.nan); y = np.where(np.isfinite(obs), (obs >= 1) * 1.0, np.nan) if v == 2 else obs; b = u[v][DOY[day]]; X = np.stack([np.ones_like(x), x, b], -1); C = np.zeros((3, S))
    if v == 2: X = np.stack([np.ones_like(x), logit(x, 0.02), logit(b, 0.01)], -1)
    if v == 2:   # rain: a logistic curve on the runs' share and the usual share, the same everywhere, as one place has too few wet days
        k = tr[:, None] & np.isfinite(y); A_, y_, c = X[k], y[k], np.zeros(3)
        for _ in range(8): q = 1 / (1 + np.exp(-A_ @ c)); c += np.linalg.solve((A_ * (q * (1 - q))[:, None]).T @ A_, A_.T @ (y_ - q))
        C[:] = c[:, None]
    else:
        for s in range(S): k = tr & np.isfinite(y[:, s]); C[:, s] = np.linalg.lstsq(X[k, s], y[k, s], rcond=None)[0]
    return C, X, y, b
for a in range(1, L):
    for v, n in enumerate(("high", "low", "rain")):
        e, e0, pp, yy = [], [], [], []; E = np.full(F[:, 0, 0].shape, np.nan)
        for q in YR:
            te = year == q; C, X, y, b = fit(a, v, ~te, U[q]); p = np.einsum("nsk,ks->ns", X[te], C); p = 1 / (1 + np.exp(-p)) if v == 2 else p; E[te] = y[te] - p; e.append(y[te] - p); e0.append(np.where(np.isfinite(p), y[te], np.nan) - b[te]); pp.append(p); yy.append(y[te])
        e, e0, pp, yy = map(np.concatenate, (e, e0, pp, yy)); r = dict(day=a, v=v, miss=round(float(np.nanmean(abs(e))), 2), usual=round(float(np.nanmean(abs(e0))), 2), cut=round(float(1 - np.nansum(e ** 2) / np.nansum(np.where(np.isfinite(e), e0, 0) ** 2)), 3))
        if v < 2: miss[a, v] = np.nanstd(E, 0); r["within2"] = round(float((abs(e) <= 2)[np.isfinite(e)].mean()), 3); r["held"] = round(float((abs(E) <= 1.2816 * miss[a, v])[np.isfinite(E)].mean()), 3)
        else: r["came"] = [[round(float(np.nanmean(pp[m])), 2), round(float(np.nanmean(yy[m])), 2), int(m.sum())] for lo, hi in ((0, .1), (.1, .3), (.3, .5), (.5, .7), (.7, 1.01)) if (m := (pp >= lo) & (pp < hi) & np.isfinite(yy)).sum() > 50]
        test.append(r); coef[a, v] = fit(a, v, np.ones(len(t), bool), full)[0]; print({k: q for k, q in r.items()}, flush=True)
# The first week as a whole (days A to A+6), so that the weekly page can use this newer forecast too. Rain is a square root: the week's total against the average of the runs' daily square roots.
from math import erf
Phi = np.vectorize(lambda q: 0.5 * (1 + erf(q / 2 ** 0.5))); pad = np.concatenate([np.where(np.isfinite(O), O, 0), np.zeros((S, 3, 20))], 2); fine = np.concatenate([np.isfinite(O), np.zeros((S, 3, 20), bool)], 2); total = lambda a: np.stack([pad[:, :, q:q + 7].sum(2) for q in d0 + a]); count = lambda a: np.stack([fine[:, :, q:q + 7].sum(2) for q in d0 + a])
every = np.lib.stride_tricks.sliding_window_view(np.where(np.isfinite(O[:, 2]), O[:, 2], np.nan), 7, axis=1).sum(2); wcoef, wmiss, wright = np.zeros((9, 3, 3, S)), np.zeros((9, 3, S)), []
def usual_rain(keep):
    u = np.zeros((366, S))
    for q in range(0, 366, 3): m = (near(q) & keep)[:every.shape[1]]; u[q:q + 3] = np.sqrt(np.nanmedian(every[:, m], 1))
    return np.where(np.isfinite(u), u, np.nanmean(u, 1)[:, None])
UR = {y: usual_rain((AY != y) & (AY < 2026)) for y in YR}; UR[0] = usual_rain(AY < 2026); U[0] = full
for a in range(1, 9):
    tot, cnt = total(a), count(a); row = []
    for v in range(3):
        y = np.where(cnt[:, :, v] >= (6 if v < 2 else 7), tot[:, :, v] / np.maximum(cnt[:, :, v], 1), np.nan) if v < 2 else np.sqrt(np.where(cnt[:, :, 2] == 7, tot[:, :, 2], np.nan)); x = F[:, v if v < 2 else 3, a:a + 7].mean(1); st = DOY[np.clip(d0 + a, 0, len(DOY) - 1)]
        def learn(tr, q):
            b = np.mean([U[q][v][(st + g) % 366] for g in range(7)], 0) if v < 2 else UR[q][st]; X = np.stack([np.ones_like(x), x, b], -1); C = np.zeros((3, S))
            for s in range(S): k = tr & np.isfinite(y[:, s]); C[:, s] = np.linalg.lstsq(X[k, s], y[k, s], rcond=None)[0] if k.sum() > 50 else (0, 0, 1)
            return C, X, b
        E, Bq, M = (np.full(y.shape, np.nan) for _ in range(3))
        for q in YR: te = year == q; C, X, b = learn(~te, q); M[te] = np.einsum("nsk,ks->ns", X[te], C); E[te] = y[te] - M[te]; Bq[te] = b[te]
        wcoef[a, v] = learn(np.ones(len(t), bool), 0)[0]; e = np.nanstd(E, 0); wmiss[a, v] = np.where(np.isfinite(e), e, np.nanmean(e)); ok = np.isfinite(E) & ((v < 2) | (Bq > 1)); p = Phi((M - Bq) / wmiss[a, v]); up = y > Bq; sure = np.maximum(p, 1 - p); hit = (p >= 0.5) == up
        row.append([round(float(hit[ok & g].mean()), 3) for g in (OB["lat"] > -23.5, OB["lat"] <= -23.5)]); print("week from day", a, ("high", "low", "rain")[v], "right side", row[-1], "claimed and came", [(round(float(sure[m].mean()), 2), round(float(hit[m].mean()), 2)) for lo, hi in ((.5, .6), (.6, .7), (.7, .8), (.8, .9), (.9, 1.01)) if (m := ok & (sure >= lo) & (sure < hi)).sum() > 50], "held", round(float((abs(E) < 1.2816 * wmiss[a, v])[ok].mean()), 2))
    wright.append(row)
np.savez_compressed(sys.argv[3], key=OB["k"], lat=OB["lat"], lon=OB["lon"], coef=coef.astype("f4"), miss=miss.astype("f4"), usual=full.astype("f4"), wcoef=wcoef.astype("f4"), wmiss=wmiss.astype("f4"), usualrain=UR[0].astype("f4")); json.dump(dict(starts=len(t), first=str(t[0]), last=str(t[-1]), places=S, rows=test, week=wright), open(sys.argv[4], "w"))
