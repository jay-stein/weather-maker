"""What the European Centre's 15-day forecast usually says in every cell over Australia, by time of year and days ahead, so that a new forecast can be read as a departure from it at any spot (weeks_now.py).
usage: days_grid.py PART PARTS OUT.npz [OBS.npz]   (about a quarter of an hour in four parts at a time), then days_grid.py join OUT.npz PART0.npz PART1.npz ...
Same forecasts as days_past.py. Fits a smooth yearly curve (a mean and two waves) to the average high, the average low and rain's average square root. OBS adds the forecasts at the listed places, taken between cells after the digest, as the page does, for days_spot.py."""
import sys, numpy as np
from days_past import digest, source
def waves(day): x = 2 * np.pi * ((day - day.astype("datetime64[Y]")).astype(int) + 0.5) / 365.25; return np.stack([np.ones(len(x)), np.cos(x), np.sin(x), np.cos(2 * x), np.sin(2 * x)], 1)
if __name__ == "__main__":
    if sys.argv[1] == "join":
        Z = [np.load(f) for f in sys.argv[3:]]; HH, HF = (sum(z[k] for z in Z) for k in ("HH", "HF")); c = np.stack([np.linalg.solve(HH[a], HF[a].reshape(5, -1)).reshape(HF[a].shape) for a in range(15)])   # day, wave, variable, row, column
        np.savez_compressed(sys.argv[2], c=np.round(c * 100).astype("i2")); t = np.concatenate([z["t"] for z in Z]); o = np.argsort(t); print(len(t), "forecasts", c.shape, abs(c).max())
        if "f" in Z[0]: np.savez(sys.argv[2].replace(".npz", "_places.npz"), f=np.concatenate([z["f"] for z in Z])[o], t=t[o])
        sys.exit()
    k, m = int(sys.argv[1]), int(sys.argv[2]); ob = np.load(sys.argv[4]) if len(sys.argv) > 4 else None; d = source(); h = d.lead_time.values / np.timedelta64(1, "h"); I = list(range(d.sizes["init_time"] - 1, -1, -4))[::-1][k::m]; I = [n for n in I if d.init_time.values[n] < np.datetime64("2026-12-22")]
    HH, HF, keep, T = np.zeros((15, 5, 5)), np.zeros((15, 5, 3, 145, 181)), [], []
    if ob is not None: i, j = (-9 - ob["lat"]) * 4, (ob["lon"] - 111) * 4; i0, j0 = i.astype(int), j.astype(int); j1 = np.minimum(j0 + 1, 180); u, v = i - i0, j - j0
    for n in I:
        G = [d[q].isel(init_time=n).sel(latitude=slice(-9, -45), longitude=slice(111, 156)).values for q in ("temperature_2m", "precipitation_surface")]; x = np.stack([digest([g[:, :, r] for g in G], h) for r in range(145)], 2); t = d.init_time.values[n].astype("datetime64[D]")
        if not np.isfinite(x[:, 1:]).all(): print("gaps", t, flush=True); continue
        w = waves(t + np.arange(15)); HH += w[:, :, None] * w[:, None]; HF += w[:, :, None, None, None] * np.nan_to_num(x[[0, 1, 3]].transpose(1, 0, 2, 3))[:, None]; T.append(t)
        if ob is not None: keep.append((1 - u) * (1 - v) * x[..., i0, j0] + (1 - u) * v * x[..., i0, j1] + u * (1 - v) * x[..., i0 + 1, j0] + u * v * x[..., i0 + 1, j1])
    np.savez(sys.argv[3], HH=HH, HF=HF, t=np.array(T), **({"f": np.stack(keep)} if keep else {}))
