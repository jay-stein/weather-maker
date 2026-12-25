"""Past 15-day forecasts from the European Centre (51 runs), for days_fit.py. usage: days_past.py OBS.npz OUT.npz [PART PARTS]   Run once: about a quarter of an hour in four parts at a time, then days_past.py join OUT.npz PART0.npz PART1.npz ...
Every fourth day since October 2020 from dynamical.org's open copy on AWS (CC BY 4.0). OUT holds, for each start, day and place: average of the runs' highs, of their lows, the share of runs with 1 mm of rain, and rain's average square root."""
import sys, numpy as np
def digest(x, h):   # x: temperature and rain rate by variable, step, run, place. Highs come from 8 am to 8 pm Perth time, lows from the 12 hours to 8 am, rain from the 24 hours after 8 am
    dh = np.diff(h, prepend=0); out = []
    for a in range(15):
        day, night, wet = (h >= 24 * a) & (h <= 24 * a + 12), (h >= 24 * a - 12) & (h <= 24 * a), (h > 24 * a) & (h <= 24 * a + 24); rain = (np.nan_to_num(x[1][wet]) * dh[wet][:, None, None] * 3600).sum(0)
        out.append(np.stack([x[0][day].max(0).mean(0), x[0][night].min(0).mean(0), (rain >= 1).mean(0), np.sqrt(rain).mean(0)]))
    return np.stack(out, 1)   # variable, day, place
def source():
    import icechunk, xarray as xr
    s = icechunk.s3_storage(bucket="dynamical-ecmwf-ifs-ens", prefix="ecmwf-ifs-ens-forecast-15-day-0-25-degree/v0.1.0.icechunk", region="us-west-2", anonymous=True); return xr.open_zarr(icechunk.Repository.open(s).readonly_session("main").store, consolidated=False, chunks=None)
def read(d, n, la, lo):   # one forecast at each place, between the four nearest cells
    i, j = (-9 - la) * 4, (lo - 111) * 4; i0, j0 = i.astype(int), j.astype(int); j1 = np.minimum(j0 + 1, 180); u, v = i - i0, j - j0; out = []
    for k in ("temperature_2m", "precipitation_surface"): x = d[k].isel(init_time=n).sel(latitude=slice(-9, -45), longitude=slice(111, 156)).values; out.append(((1 - u) * (1 - v) * x[..., i0, j0] + (1 - u) * v * x[..., i0, j1] + u * (1 - v) * x[..., i0 + 1, j0] + u * v * x[..., i0 + 1, j1]).astype("f4"))
    return np.stack(out)
if __name__ == "__main__":
    if sys.argv[1] == "join":
        Z = [np.load(f) for f in sys.argv[3:]]; t = np.concatenate([z["t"] for z in Z]); o = np.argsort(t); np.savez(sys.argv[2], f=np.concatenate([z["f"] for z in Z])[o], t=t[o]); sys.exit()
    ob = np.load(sys.argv[1]); d = source(); h = d.lead_time.values / np.timedelta64(1, "h"); k, m = map(int, sys.argv[3:5]) if len(sys.argv) > 3 else (0, 1); I = list(range(d.sizes["init_time"] - 1, -1, -4))[::-1][k::m]
    np.savez(sys.argv[2], f=np.stack([digest(read(d, n, ob["lat"], ob["lon"]), h) for n in I]), t=d.init_time.values[I].astype("datetime64[D]"))
