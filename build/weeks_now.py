"""Writes data/weeks.json: the next few weeks at Australian places, from the European Centre's newest 46-day forecast (101 runs a day, free, about three days behind).
And day by day from its newest 15-day forecast (51 runs, about a day behind).
usage: weeks_now.py SITE WEEKS_DIR   WEEKS_DIR (build/weeks) holds fit.npz and test.json from weeks_fit.py, and days.npz and days.json from days_fit.py. Needs numpy, xarray, zarr and icechunk. No key.
Source: ECMWF, through dynamical.org's open copy on AWS (CC BY 4.0). Stops with an error, and leaves the old file alone, if the newest forecast is over a week old or has gaps."""
import sys, os, json, datetime as D, numpy as np, icechunk, xarray as xr
S, W = sys.argv[1:3]; F, T = np.load(W + "/fit.npz"), json.load(open(W + "/test.json")); la, lo = F["lat"], F["lon"]
store = icechunk.s3_storage(bucket="dynamical-ecmwf-ifs-ens", prefix="ecmwf-ifs-ens-forecast-46-day-daily-1-5-degree/v0.2.0.icechunk", region="us-west-2", anonymous=True)
d = xr.open_zarr(icechunk.Repository.open(store).readonly_session("main").store, consolidated=False, chunks=None); NAMES = ["maximum_temperature_2m", "minimum_temperature_2m", "precipitation_surface"]
i = np.clip((-9 - la) / 1.5, 0, 23.99); j = np.clip((lo - 111) / 1.5, 0, 29.99); i0, j0 = i.astype(int), j.astype(int); u, v = i - i0, j - j0
def read(n):   # variable, run, day, place: between the four nearest cells
    X = np.stack([d[k].isel(init_time=n, lead_time=slice(1, 47)).sel(latitude=slice(-9, -45), longitude=slice(111, 156)).transpose("ensemble_member", "lead_time", "latitude", "longitude").values for k in NAMES]).astype("f8"); X[2] *= 86400
    return (1 - u) * (1 - v) * X[..., i0, j0] + (1 - u) * v * X[..., i0, j0 + 1] + u * (1 - v) * X[..., i0 + 1, j0] + u * v * X[..., i0 + 1, j0 + 1]
for n in (-1, -2, -3):   # the newest may still be arriving
    G = read(n); start = d.init_time.values[n].astype("datetime64[D]").astype(object)
    if np.isfinite(G).all(): n46 = n; break
else: sys.exit("the three newest forecasts all have gaps")
if (D.date.today() - start).days > 7: sys.exit(f"the newest forecast is from {start}, over a week ago")
doy = (start - D.date(start.year, 1, 1)).days; q = doy / 6; n0 = int(q); w = q - n0; n1 = (n0 + 1) % 61; at = lambda k: (1 - w) * F[k][:, :, n0].astype("f8") + w * F[k][:, :, n1].astype("f8")
mu, sg, b0, s0 = map(at, ("mu", "sg", "b0", "s0")); area = np.where(la > -23.5, 0, 1); L = mu.shape[0]; test = {(r["lead"], r["v"], r["area"]): r for r in T["rows"]}; places = {}
# A lean is shown only while it cut the typical miss by 4% or more, and by at least 2% at the low end of the range over years; once it fails, later weeks fail too.
show = np.ones((L, 3, 2), bool)
for v_ in range(3):
    for k in (0, 1):
        ok = True
        for a in range(L): r = test[a + 1, v_, k]; ok = ok and r["cut"] >= 0.04 and r["low"] >= 0.02; show[a, v_, k] = ok
M = np.stack([np.stack([G[0, :, a:a + 7].mean(1), G[1, :, a - 1:a + 6].mean(1), np.sqrt(np.maximum(G[2, :, a:a + 7].sum(1), 0))]).mean(1) for a in range(1, L + 1)]); z = (M - mu) / sg
r1 = lambda x: round(float(x), 1)
for s, key in enumerate(F["key"]):
    k = area[s]; out = []
    for v_ in range(3):
        rows = []
        for a in range(L):
            on = show[a, v_, k] and not (v_ == 2 and b0[a, 2, s] <= 1); b, sd = b0[a, v_, s], s0[a, v_, s]; mid = b + (F["share"][a, v_, k] * z[a, v_, s] * sd if on else 0); half = 1.2816 * sd * (F["miss"][a, v_, k] if on else 1); p = int(round(100 / (1 + np.exp(-F["steep"][a, v_, k] * z[a, v_, s])))) if on else None; f = (lambda x: round(max(0, float(x)) ** 2)) if v_ == 2 else r1
            rows.append([f(b), f(mid), f(mid - half), f(mid + half), p])   # usual, middle, 8 in 10 from, to, chance above usual in % (none where there is no skill)
        out.append(rows)
    places[str(key)] = out
logit = lambda p, e: np.log(np.clip(p, e, 1 - e) / (1 - np.clip(p, e, 1 - e)))
# Day by day, while the forecast cut the squared miss of highs and of lows by a quarter or more in years left out of the fitting.
from days_past import digest, source, read as places15
DF, DT = np.load(W + "/days.npz"), json.load(open(W + "/days.json")); assert list(DF["key"]) == list(F["key"]); d15 = source(); h15 = d15.lead_time.values / np.timedelta64(1, "h")
for n in (-1, -2, -3):
    raw = places15(d15, n, la, lo); day0 = d15.init_time.values[n].astype("datetime64[D]").astype(object)
    if np.isfinite(raw[0]).all() and np.isfinite(raw[1][1:]).all(): break
else: sys.exit("the three newest 15-day forecasts all have gaps")
Q = digest(raw, h15); good = {a: all(r["cut"] >= 0.25 for r in DT["rows"] if r["day"] == a and r["v"] < 2) for a in range(1, 15)}; last = next((a - 1 for a in range(1, 15) if not good[a]), 14); daily = {str(k): [] for k in F["key"]}
for a in range(1, last + 1):
    t_ = day0 + D.timedelta(days=a); u_ = DF["usual"][:, (t_ - D.date(t_.year, 1, 1)).days]; C = DF["coef"][a]; hi, lo_ = (C[v_][0] + C[v_][1] * Q[v_, a] + C[v_][2] * u_[v_] for v_ in (0, 1)); wet = 1 / (1 + np.exp(-(C[2][0] + C[2][1] * logit(Q[2, a], 0.02) + C[2][2] * logit(u_[2], 0.01)))); e = 1.2816 * DF["miss"][a]
    for s, k in enumerate(daily): daily[k].append([round(float(x), 1) for x in (hi[s], hi[s] - e[0][s], hi[s] + e[0][s], u_[0][s], lo_[s], lo_[s] - e[1][s], lo_[s] + e[1][s], u_[1][s])] + [int(round(100 * float(np.clip(x, 0, 1)))) for x in (wet[s], u_[2][s])])
# The first week as a whole, from the same newer forecast: usual, middle, from, to and chance, for weeks starting 1 to 8 days after it began.
from math import erf
fresh = {str(k): [[], [], []] for k in F["key"]}
for a in range(1, 9):
    dates = [(lambda q: (q - D.date(q.year, 1, 1)).days)(day0 + D.timedelta(days=a + g)) for g in range(7)]
    for v_ in range(3):
        b = DF["usual"][v_][dates].mean(0) if v_ < 2 else DF["usualrain"][dates[0]]; C = DF["wcoef"][a, v_]; mid = C[0] + C[1] * Q[v_ if v_ < 2 else 3, a:a + 7].mean(0) + C[2] * b; sd = DF["wmiss"][a, v_]; f = (lambda x: round(max(0, float(x)) ** 2)) if v_ == 2 else (lambda x: round(float(x), 1))
        for s, k in enumerate(fresh): fresh[k][v_].append([f(b[s]), f(mid[s]), f(mid[s] - 1.2816 * sd[s]), f(mid[s] + 1.2816 * sd[s]), None if v_ == 2 and b[s] <= 1 else int(round(50 * (1 + erf((mid[s] - b[s]) / sd[s] / 2 ** 0.5))))])
# Nothing goes out that is older than what is there, short of places or beyond belief.
if (D.date.today() - day0).days > 4: sys.exit(f"the newest 15-day forecast is from {day0}")
old = json.load(open(S + "/data/weeks.json")) if os.path.exists(S + "/data/weeks.json") else {}; was = (old.get("start", ""), (old.get("daily") or {}).get("start", ""))
if str(start) < was[0] or str(day0) < was[1]: sys.exit(f"the newest forecasts are from {start} and {day0}, older than the page's, {was}")
if (str(start), str(day0)) == was: print("the page already has the newest forecasts, from", *was); sys.exit(0)
if G.shape[1] < 50 or raw.shape[2] < 50 or len(places) < 60 or last < 5: sys.exit(f"too little: {G.shape[1]} and {raw.shape[2]} runs, {len(places)} places, {last} days")
bad = [k for k, r in places.items() if any(not -10 < q < 50 for v_ in (0, 1) for w_ in r[v_] for q in w_[1:4]) or any(h[1] <= l[1] for h, l in zip(r[0], r[1])) or any(w_[1] > 1000 for w_ in r[2])] + [k for k, r in daily.items() if any(not (-12 < q[4] < q[0] < 52) for q in r)]
if bad or abs(z[:7]).max() > 8: sys.exit(f"numbers beyond belief at {bad}, largest departure {abs(z[:7]).max():.1f}")
tests = [[next(r["miss" if v_ < 2 else "cut"] for r in DT["rows"] if r["day"] == a and r["v"] == v_) for v_ in range(3)] for a in range(1, last + 1)]
# The same two forecasts as maps over Australia, for places a visitor adds: departures from what the model usually says there (days_grid.py, weeks_grid.py), read by weeks.js at the exact spot with the settings from spot_fit.py.
import gzip
SP, CD, CW = json.load(open(W + "/spot.json")), np.load(W + "/days_grid.npz")["c"] / 100, np.load(W + "/weeks_grid.npz"); st = SP["step"]; angle = lambda t_: 2 * np.pi * ((t_ - D.date(t_.year, 1, 1)).days + 0.5) / 365.25; wave = lambda t_: np.array([1, np.cos(angle(t_)), np.sin(angle(t_)), np.cos(2 * angle(t_)), np.sin(2 * angle(t_))])
big = [d15[q_].isel(init_time=n).sel(latitude=slice(-9, -45), longitude=slice(111, 156)).values[:, :, ::st, ::st] for q_ in ("temperature_2m", "precipitation_surface")]; X = np.stack([digest([g[:, :, r] for g in big], h15) for r in range(big[0].shape[2])], 2)   # variable, day, row, column
usually = np.stack([np.tensordot(wave(day0 + D.timedelta(days=a)), CD[a], 1) for a in range(15)], 1); hi_, lo2, root = X[[0, 1, 3]] - usually; w46 = wave(start); Y = np.stack([d[k_].isel(init_time=n46, lead_time=slice(1, 47)).sel(latitude=slice(-9, -45), longitude=slice(111, 156)).transpose("ensemble_member", "lead_time", "latitude", "longitude").values for k_ in NAMES]).astype("f8"); Y[2] *= 86400
Z = np.stack([np.stack([Y[0, :, a:a + 7].mean(1), Y[1, :, a - 1:a + 6].mean(1), np.sqrt(np.maximum(Y[2, :, a:a + 7].sum(1), 0))]).mean(1) for a in range(1, L + 1)]); Z = (Z - np.tensordot(w46, CW["mu"] / 100, 1)) / np.maximum(np.tensordot(w46, CW["sg"] / 100, 1), 0.05)   # lead, variable, row, column
layout, body = [], b""
for name, m_, unit, step_ in (("hi", hi_[1:], 0.2, st / 4), ("lo", lo2[1:], 0.2, st / 4), ("root", root[1:], 0.1, st / 4), ("share", X[2, 1:last + 1], 0.01, st / 4), ("hi46", Z[:, 0], 0.05, 1.5), ("lo46", Z[:, 1], 0.05, 1.5), ("wet46", Z[:, 2], 0.05, 1.5)):
    if not np.isfinite(m_).all(): sys.exit(f"gaps in the map of {name}")
    q_ = np.clip(np.round(m_ / unit), -127, 127).astype("i2"); layout.append([name, *q_.shape, unit, step_]); body += (np.diff(q_, axis=2, prepend=0) & 255).astype("u1").tobytes()
f3 = lambda k_: [[[round(float(x), 3) for x in v] for v in r] for r in F[k_]]
with open(S + "/data/spot.gz", "wb") as f_: f_.write(gzip.compress(json.dumps(dict(SP, start=str(start), daily=str(day0), layout=layout, share=f3("share"), steep=f3("steep"), wide=f3("miss")), separators=(",", ":")).encode() + b"\n" + body, 9, mtime=0))
json.dump(dict(start=str(start), runs=G.shape[1], first=1, tested=dict(starts=T["starts"], first=T["first"][:4], last=T["last"][:4], places=T["places"]), right=[[[test[a + 1, v_, k]["right"] for a in range(L)] for k in (0, 1)] for v_ in range(3)], show=[[int(show[:, v_, k].sum()) for k in (0, 1)] for v_ in range(3)], places=places, daily=dict(start=str(day0), runs=raw.shape[2], tested=dict(starts=DT["starts"], first=DT["first"][:4], last=DT["last"][:4]), usual=next(r["usual"] for r in DT["rows"]), miss=tests, places=daily, week=fresh, weekright=DT["week"])), open(S + "/data/weeks.json", "w"), separators=(",", ":"))
print("forecasts from", start, "and", day0, last, "days;", len(places), "places", os.path.getsize(S + "/data/weeks.json"), "bytes; shown up to lead", [[int(show[:, v_, k].sum()) for k in (0, 1)] for v_ in range(3)]); [print(k, [[r[a] for a in (4, 11, 18, 25)] for r in places[k]]) for k in ("perth", "sydney", "melbourne", "darwin") if k in places]
