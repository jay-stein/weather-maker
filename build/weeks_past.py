"""Past weekly forecasts and real weather, for weeks_fit.py. usage: weeks_past.py SITE PAST.npz OBS.npz   Takes about ten minutes and 4 GB of memory; run once.
PAST: the European Centre's past 46-day forecasts, 10 runs, one start in three (every six days), 2006 to mid 2025, from Planette's open copy on AWS (CC BY 4.0). OBS: daily high, low and rain since 2006 from data/past/, one row a place in Australia.
Where a place's best station has gaps, another within 40 km fills them, moved by the average gap between the two."""
import sys, json, gzip, time, numpy as np, icechunk, xarray as xr
from concurrent.futures import ThreadPoolExecutor
S, PAST, OBS = sys.argv[1:4]; P = json.load(open(S + "/data/past.json")); A = np.datetime64("2006-01-01"); N = int((np.datetime64("2027-01-01") - A).astype(int))
place = {c["key"]: (c["lat"], c["lon"]) for c in json.load(open(S + "/data/cities.json"))["cities"] if c.get("country") == "Australia"}; place.update({a[0]: (a[4], a[5]) for a in json.load(open(S + "/data/airports.json")) if a[3] == "Australia"})
def station(i):   # the file format is past.js's
    b = gzip.open(f"{S}/data/past/{i}.gz").read(); d0, n, _ = np.frombuffer(b, "<i4", 3); B = np.frombuffer(b, np.uint8, offset=12); m = B[:n]; plane = lambda k: B[n * (1 + 2 * k):n * (2 + 2 * k)].astype("i8") + 256 * B[n * (2 + 2 * k):n * (3 + 2 * k)].astype("i8")
    u = plane(0); hi = np.cumsum(np.where(u & 1, -(u + 1) // 2, u // 2)); X = np.full((3, N), np.nan); d = np.arange(d0, d0 + n) - int(A.astype(int)); q = (d >= 0) & (d < N)
    for v, a, bit in ((0, hi / 10, 1), (1, (hi - plane(1) / 2) / 10, 1), (2, plane(2) / 10, 2)): X[v, d[q]] = np.where(m & bit, a, np.nan)[q]
    return X
K, X = [], []
for k in place:
    C = sorted((station(i) for i, km in P["places"].get(k, []) if km <= 40), key=lambda x: -(np.isfinite(x[0]).sum() + 0.3 * np.isfinite(x[2]).sum()))
    if not C: continue
    x = C[0].copy()
    for y in C[1:]:
        for v in range(3):
            both, gap = np.isfinite(x[v]) & np.isfinite(y[v]), ~np.isfinite(x[v]) & np.isfinite(y[v])
            if v == 2: x[v][gap] = y[v][gap]
            elif both.sum() >= 20: x[v][gap] = y[v][gap] + np.mean(x[v][both] - y[v][both])
    if np.isfinite(x[0]).mean() >= 0.5: K.append(k); X.append(x)
la, lo = (np.array([place[k][i] for k in K]) for i in (0, 1)); np.savez(OBS, x=np.stack(X), k=K, lat=la, lon=lo); print(len(K), "places")
i, j = np.clip((-9 - la) / 1.5, 0, 23.99), np.clip((lo - 111) / 1.5, 0, 29.99); i0, j0 = i.astype(int), j.astype(int); u, v = i - i0, j - j0
R = xr.open_zarr(icechunk.Repository.open(icechunk.s3_storage(bucket="planette-ifs-46-day", prefix="reforecasts", region="us-east-2", anonymous=True)).readonly_session("main").store, group="single/1p5latx1p5lon", consolidated=False, chunks=None)
t = R.init_time.values; yr = np.array([int(str(x)[:4]) for x in t]); I = np.concatenate([np.flatnonzero(yr == y)[::3] for y in np.unique(yr)])
def get(n):   # variable, run, day, place
    out = []
    for q in ("t2m_max", "t2m_min", "pr"):
        for again in range(4):
            try: x = R[q].isel(init_time=n).sel(lat=slice(-9, -45), lon=slice(111, 156)).values.astype("f8"); break
            except Exception:
                if again == 3: raise
                time.sleep(3)
        out.append((1 - u) * (1 - v) * x[..., i0, j0] + (1 - u) * v * x[..., i0, j0 + 1] + u * (1 - v) * x[..., i0 + 1, j0] + u * v * x[..., i0 + 1, j0 + 1])
    return np.stack([out[0] - 273.15, out[1] - 273.15, out[2] * 86400]).astype("f4")
with ThreadPoolExecutor(12) as p: G = np.stack(list(p.map(get, I)))
np.savez(PAST, g=G, t=t[I].astype("datetime64[D]")); print(G.shape, "gaps", np.isnan(G).mean())
