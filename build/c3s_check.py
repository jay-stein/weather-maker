"""Would the Bureau of Meteorology's and the UK Met Office's models improve the season-ahead report in this season? Scores each one, and the report's own mix with it added, against real station records.
usage: c3s_check.py SITE FIRSTMONTH OBS EUROPE.npz NCEP.npz NAME=FILE.npz [NAME=FILE.npz ...]   FIRSTMONTH is the season's first month, 0 for January. Files from c3s_runs.py, all started in the month before; OBS from season_obs.py for the same FIRSTMONTH.
The report's mix: temperature near the equator NOAA + Europe + past El Ninos, elsewhere NOAA + past El Ninos; rain near the equator Europe + past El Ninos, elsewhere past El Ninos. A new model joins as one more equal share.
Every year is judged by a line through the other years, and the share of the lean to keep is learnt from the other years too. Whole years are redrawn 1,000 times for the ranges.
The last lines give the verdict for Australian temperature, and what to put in data/official.json. The bar: the new models cut the typical miss in at least 90% of redraws, and the chances made with the plain average come true about as often as claimed. If they come true less often, the lean is shrunk until they do.
These NOAA runs are older than the ones the report uses, which flatters the newcomers. For January to March that was checked on 2021 to 2026 (MODEL.md); for other seasons it has not been."""
import sys, json, glob, os, numpy as np
from math import erf
S, FM, O, EU, NC = sys.argv[1], int(sys.argv[2]), *sys.argv[3:6]; NEW = dict(a.split("=") for a in sys.argv[6:]); rng = np.random.default_rng(1); SHIFT = int(FM == 0); MON = [(FM + i) % 12 for i in range(3)]
if FM > 9: sys.exit("seasons that run into the next year are not handled")
Z = np.load(O); ID = {k: i for i, k in enumerate(Z["id"])}; places = json.load(open(S + "/data/past.json"))["places"]; W = {}
for f in glob.glob(S + "/data/air/*.json") + glob.glob(S + "/data/city/*.json"):
    c = json.load(open(f)); q = (c.get("cycles") or {}).get("nino"); W[os.path.basename(f)[:-5]] = (c["lat"], c["lon"], (np.mean([[q["max"][m], q["min"][m]] for m in MON]), np.mean([q["rain"][m] for m in MON])) if q else (0, 0))
C = {c["key"]: c.get("country") for c in json.load(open(S + "/data/cities.json"))["cities"]}; C.update({a[0]: a[3] for a in json.load(open(S + "/data/airports.json"))})
def load(f):   # by the year of the season
    z = np.load(f); V = {v: z[v] for v in ("t", "p", "sst") if v in z.files}; return z["lat"], z["lon"], {int(y) + SHIFT: [a[i].mean(0) for a in V.values()] for i, y in enumerate(z["year"])}
M = {"NOAA": load(NC), **{n: load(f) for n, f in NEW.items()}, "Europe": load(EU)}; Y = np.array(sorted(set.intersection(*[set(m[2]) for m in M.values()]) & set(range(1982, 2027)))); print("seasons", Y[0], "to", Y[-1], len(Y), "months", [m + 1 for m in MON])
la, lo = M["Europe"][:2]; w = np.cos(np.radians(la))[:, None] * np.ones(len(lo)); SS = [M["Europe"][2][y][2] for y in Y]
def box(a, l0, l1): m = (abs(la)[:, None] <= a) & ((lo % 360 >= l0) & (lo % 360 <= l1))[None]; return np.array([np.nansum((s * w)[m]) / w[m & np.isfinite(s)].sum() for s in SS])
NI = box(5, 190, 240) - box(20, 0, 360)
G = {n: (m[0], m[1], np.stack([m[2][y][0] for y in Y]), np.stack([m[2][y][1] for y in Y])) for n, m in M.items()}
def at(n, k, y, x):
    a, b, F = G[n][0], G[n][1], G[n][2 + k]; i = np.argsort(abs(a - y))[:2]; d = (b - x + 180) % 360 - 180; j = np.argsort(abs(d))[:2]; wi = 1 / np.maximum(abs(a[i] - y), 1e-3); wj = 1 / np.maximum(abs(d[j]), 1e-3); return np.einsum("tij,i,j->t", F[:, i][:, :, j], wi / wi.sum(), wj / wj.sum())
best = {}
for k, L in places.items():
    if k not in W: continue
    for s, km in L[:2]:
        if km > 40 or s not in ID: continue
        n = np.isfinite(Z["T"][ID[s]][Y - 1981]).all(1).sum(); b = (int(W[k][0] // 2.5), int(W[k][1] // 2.5))
        if n > best.get(b, (0,))[0]: best[b] = (n, k, s)
def line(v, ok):   # each year against the straight line through the others
    out = np.full(len(v), np.nan)
    for i in np.flatnonzero(ok): m = ok.copy(); m[i] = 0; p = np.polyfit(Y[m] - 2000., v[m], 1); out[i] = v[i] - np.polyval(p, Y[i] - 2000.)
    return out
ZONES = [("near the equator", lambda a, c: abs(a) < 23.5), ("elsewhere", lambda a, c: abs(a) >= 23.5), ("Australia", lambda a, c: c == "Australia")]
def keep(f, o, yr):   # the lean after shrinking it by what the other years say
    out = np.zeros(len(f)); U = np.unique(yr); a = {y: (f[yr == y] * o[yr == y]).sum() for y in U}; b = {y: (f[yr == y] ** 2).sum() for y in U}; A, B = sum(a.values()), sum(b.values())
    for y in U: out[yr == y] = np.clip((A - a[y]) / max(B - b[y], 1e-9), 0, 1.2)
    return out * f
for k, what in enumerate(("TEMPERATURE", "RAIN")):
    rows = {n: [] for n in list(G) + ["El Ninos"]}; ob, yr, lat, ctry = [], [], [], []
    for _, key, s in best.values():
        o = Z["TR"[k]][ID[s]][Y - 1981].mean(1); ok = np.isfinite(o)
        if ok.sum() < 0.8 * len(Y): continue
        if k:
            if np.nanmean(o) * 90 < 30: continue
            o = np.cbrt(o)
        a, b, sen = W[key]; F = {n: at(n, k, a, b) for n in G}
        if k: F = {n: (c := np.cbrt(np.maximum(v, 0))) / max(c.mean(), 1e-3) * np.nanmean(o) for n, v in F.items()}
        F["El Ninos"] = NI * sen[k] / 1.086 * (np.nanmean(o) / 3 if k else 1); oo = line(o, ok); all_ = np.ones(len(Y), bool)
        for n, v in F.items(): rows[n].append(line(v, all_)[ok])
        ob.append(oo[ok]); yr.append(Y[ok]); lat.append(np.full(ok.sum(), a)); ctry += [C.get(key)] * int(ok.sum())
    ob, yr, lat, ctry = np.concatenate(ob), np.concatenate(yr), np.concatenate(lat), np.array(ctry, object); R = {n: np.concatenate(v) for n, v in rows.items()}
    for z, inside in ZONES:
        q = np.array([bool(inside(a, c)) for a, c in zip(lat, ctry)]); o, y = ob[q], yr[q]; near = z.startswith("near"); U = np.unique(y); at_ = [y == u for u in U]
        base = (["NOAA", "Europe", "El Ninos"] if near else ["NOAA", "El Ninos"]) if not k else (["Europe", "El Ninos"] if near else ["El Ninos"])
        print(f"\n{what} {z}: {q.sum()} seasons at {len(set(lat[q]))} places. The mix now: {' + '.join(base)}"); sq = lambda e: np.array([(e[m] ** 2).sum() for m in at_]); none = sq(o)
        def err(names): return sq(o - keep(np.mean([R[n][q] for n in names], 0), o, y))
        draws = [rng.integers(0, len(U), len(U)) for _ in range(1000)]; cut = lambda new, old, d=slice(None): 1 - np.sqrt(new[d].sum() / old[d].sum())
        for n in R: f = R[n][q]; print(f"  alone {n:10} right way {(np.sign(f) == np.sign(o))[f != 0].mean():.0%}  match {np.corrcoef(f, o)[0, 1]:.2f}  miss cut {cut(err([n]), none):.1%}")
        b0 = err(base); print(f"  mix now          miss cut {cut(b0, none):.1%}"); sure = 0
        for add in ([] if "Europe" in base else [["Europe"]]) + [[n] for n in NEW] + ([list(NEW)] if len(NEW) > 1 else []):
            e = err(base + add); g = [cut(e, b0, d) for d in draws]; sure = np.mean(np.array(g) > 0); print(f"  mix + {' + '.join(add):16} against the mix now {cut(e, b0):+.1%} ({np.percentile(g, 10):+.1%} to {np.percentile(g, 90):+.1%}), better in {sure:.0%} of redraws and {int((e < b0).sum())} of {len(U)} years")
        if z == "Australia" and not k:   # the report's rule there: every model and past El Ninos in equal shares. Does it help, and do its chances come true?
            f = np.mean([R[n][q] for n in R], 0); pl = lat[q]; sd = np.zeros(len(o))
            for u in np.unique(pl): m = pl == u; sd[m] = [np.delete(o[m], i).std() for i in range(m.sum())]
            e3 = err([n for n in R if n not in NEW]); e5 = err(list(R)); g3 = np.mean([cut(e5, e3, d) > 0 for d in draws])
            full = [cut(sq(o - f), none, d) for d in draws]; helps = sure >= 0.9 and np.mean(np.array(full) > 0) >= 0.9; K = 1.0
            def true(K):
                p = np.array([0.5 * (1 + erf(v / 2 ** 0.5)) for v in K * f / sd]); c = np.maximum(p, 1 - p); return c, (p >= 0.5) == (o > 0)
            for K in np.arange(1, 0.05, -0.1):   # never above 1. Leans of 55% and more must come true as often as claimed, give or take 3 in 100
                c, hit = true(K); g = c >= 0.55
                if g.sum() < 30 or hit[g].mean() >= c[g].mean() - 0.03: break
            c, hit = true(K); bins = [[round(float(c[g].mean()), 3), round(float(hit[g].mean()), 3), int(g.sum())] for a, b in zip((.5, .55, .6, .7, .8), (.55, .6, .7, .8, 1.01)) if (g := (c >= a) & (c < b)).sum() >= 30]
            verdict = (f"\nVERDICT Australia, months {[m + 1 for m in MON]}: {'USE THEM' if helps else 'DO NOT USE THEM'}. New models beat the mix now in {sure:.0%} of redraws, and all five beat the same mix without them in {g3:.0%}. All in equal shares, not shrunk: miss cut {cut(sq(o - f), none):.1%} ({np.percentile(full, 10):.1%} to {np.percentile(full, 90):.1%}). Best share to keep {(f * o).sum() / (f * f).sum():.2f}.\n"
                       f"  outlook.australia: {json.dumps(dict(months=MON if helps else [], keep=round(float(K), 1)))}\n  tests.aus: {json.dumps(dict(months=MON, years=[int(Y[0]), int(Y[-1])], bins=bins))}")
print(verdict)
