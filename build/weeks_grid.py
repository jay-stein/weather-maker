"""What the European Centre's 46-day forecast usually says in every cell over Australia, by time of year and days ahead: the middle and spread of its past runs, the same way as weeks_fit.py does at the listed places.
usage: weeks_grid.py PART PARTS OUT.npz   then   weeks_grid.py join OUT.npz PART0.npz ...   Same past forecasts as weeks_past.py. Run once, and again if ECMWF changes its model."""
import sys, time, numpy as np
if sys.argv[1] == "join":
    Z = [np.load(f) for f in sys.argv[3:]]; n, s, q = (sum(z[k] for z in Z) for k in ("n", "s", "q")); mu = s / n[None, None, :, None, None]; sg = np.sqrt(np.maximum(q / n[None, None, :, None, None] - mu ** 2, 1e-6)); x = 2 * np.pi * (np.arange(0, 366, 6) + 0.5) / 365.25; W = np.stack([np.ones(61), np.cos(x), np.sin(x), np.cos(2 * x), np.sin(2 * x)], 1); wave = lambda f: np.einsum("wn,lvnrc->wlvrc", np.linalg.pinv(W), f)   # smooth yearly curves, a mean and two waves
    np.savez_compressed(sys.argv[2], mu=np.round(wave(mu) * 100).astype("i2"), sg=np.round(wave(sg) * 100).astype("i2")); print(sum(len(z["t"]) for z in Z), "forecasts", mu.shape, "curve misses the middle by", abs(np.einsum("nw,wlvrc->lvnrc", W, wave(mu)) - mu).mean().round(3), "and spread by", abs(np.einsum("nw,wlvrc->lvnrc", W, wave(sg)) - sg).mean().round(3)); sys.exit()
import icechunk, xarray as xr
from concurrent.futures import ThreadPoolExecutor
k, m = int(sys.argv[1]), int(sys.argv[2]); R = xr.open_zarr(icechunk.Repository.open(icechunk.s3_storage(bucket="planette-ifs-46-day", prefix="reforecasts", region="us-east-2", anonymous=True)).readonly_session("main").store, group="single/1p5latx1p5lon", consolidated=False, chunks=None)
t = R.init_time.values; yr = np.array([int(str(x)[:4]) for x in t]); I = np.concatenate([np.flatnonzero(yr == y)[::3] for y in np.unique(yr)])[k::m]; NODES = np.arange(0, 366, 6); L = 38; n_ = np.zeros(61); s_, q_ = (np.zeros((L, 3, 61, 25, 31)) for _ in range(2))
def get(n):
    out = []
    for q in ("t2m_max", "t2m_min", "pr"):
        for again in range(5):
            try: out.append(R[q].isel(init_time=n).sel(lat=slice(-9, -45), lon=slice(111, 156)).values.astype("f8")); break
            except Exception:
                if again == 4: raise
                time.sleep(3)
    X = np.stack([out[0] - 273.15, out[1] - 273.15, out[2] * 86400]); F = np.stack([np.stack([X[0][:, a:a + 7].mean(1), X[1][:, a - 1:a + 6].mean(1), np.sqrt(np.maximum(X[2][:, a:a + 7].sum(1), 0))]) for a in range(1, L + 1)]); return F.mean(2), (F ** 2).mean(2)   # lead, variable, row, column
for c in range(0, len(I), 24):
    with ThreadPoolExecutor(6) as p: got = list(p.map(get, I[c:c + 24]))
    for n, (f, g) in zip(I[c:c + 24], got):
        d = t[n].astype("datetime64[D]"); y = (d - d.astype("datetime64[Y]")).astype(int); w = np.minimum(abs(NODES - y), 365 - abs(NODES - y)) <= 9; n_ += w; s_[:, :, w] += f[:, :, None]; q_[:, :, w] += g[:, :, None]
np.savez(sys.argv[3], n=n_, s=s_, q=q_, t=t[I])
