"""Writes data/weeks.json: the next few weeks at Australian places, from the European Centre's newest 46-day forecast (101 runs a day, free, about three days behind).
usage: weeks_now.py SITE FIT.npz TEST.json   FIT and TEST come from weeks_fit.py. Needs numpy, xarray, zarr and icechunk. No key.
Source: ECMWF, through dynamical.org's open copy on AWS (CC BY 4.0). Stops with an error, and leaves the old file alone, if the newest forecast is over a week old or has gaps."""
import sys, os, json, datetime as D, numpy as np, icechunk, xarray as xr
S, F, T = sys.argv[1], np.load(sys.argv[2]), json.load(open(sys.argv[3])); la, lo = F["lat"], F["lon"]
store = icechunk.s3_storage(bucket="dynamical-ecmwf-ifs-ens", prefix="ecmwf-ifs-ens-forecast-46-day-daily-1-5-degree/v0.2.0.icechunk", region="us-west-2", anonymous=True)
d = xr.open_zarr(icechunk.Repository.open(store).readonly_session("main").store, consolidated=False, chunks=None); NAMES = ["maximum_temperature_2m", "minimum_temperature_2m", "precipitation_surface"]
i = np.clip((-9 - la) / 1.5, 0, 23.99); j = np.clip((lo - 111) / 1.5, 0, 29.99); i0, j0 = i.astype(int), j.astype(int); u, v = i - i0, j - j0
def read(n):   # variable, run, day, place: between the four nearest cells
    X = np.stack([d[k].isel(init_time=n, lead_time=slice(1, 47)).sel(latitude=slice(-9, -45), longitude=slice(111, 156)).transpose("ensemble_member", "lead_time", "latitude", "longitude").values for k in NAMES]).astype("f8"); X[2] *= 86400
    return (1 - u) * (1 - v) * X[..., i0, j0] + (1 - u) * v * X[..., i0, j0 + 1] + u * (1 - v) * X[..., i0 + 1, j0] + u * v * X[..., i0 + 1, j0 + 1]
for n in (-1, -2, -3):   # the newest may still be arriving
    G = read(n); start = d.init_time.values[n].astype("datetime64[D]").astype(object)
    if np.isfinite(G).all(): break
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
# Nothing goes out that is older than what is there, short of places or beyond belief.
old = json.load(open(S + "/data/weeks.json"))["start"] if os.path.exists(S + "/data/weeks.json") else ""
if str(start) < old: sys.exit(f"the newest forecast is from {start}, older than the page's, {old}")
if str(start) == old: print("the page already has the newest forecast, from", start); sys.exit(0)
if G.shape[1] < 50 or len(places) < 60: sys.exit(f"only {G.shape[1]} runs or {len(places)} places")
bad = [k for k, r in places.items() if any(not -10 < q < 50 for v_ in (0, 1) for w_ in r[v_] for q in w_[1:4]) or any(h[1] <= l[1] for h, l in zip(r[0], r[1])) or any(w_[1] > 1000 for w_ in r[2])]
if bad or abs(z[:7]).max() > 8: sys.exit(f"numbers beyond belief at {bad}, largest departure {abs(z[:7]).max():.1f}")
json.dump(dict(start=str(start), runs=G.shape[1], first=1, tested=dict(starts=T["starts"], first=T["first"][:4], last=T["last"][:4], places=T["places"]), right=[[[test[a + 1, v_, k]["right"] for a in range(L)] for k in (0, 1)] for v_ in range(3)], show=[[int(show[:, v_, k].sum()) for k in (0, 1)] for v_ in range(3)], places=places), open(S + "/data/weeks.json", "w"), separators=(",", ":"))
print("forecast from", start, len(places), "places", os.path.getsize(S + "/data/weeks.json"), "bytes; shown up to lead", [[int(show[:, v_, k].sum()) for k in (0, 1)] for v_ in range(3)]); [print(k, [[r[a] for a in (4, 11, 18, 25)] for r in places[k]]) for k in ("perth", "sydney", "melbourne", "darwin") if k in places]
