"""Fetches the rain records behind the drought page. usage: python3 drought_get.py OUT gpcp|chirps|era YEAR MONTH   (the newest whole month wanted; era fills the months the others lack)
gpcp: NOAA's Global Precipitation Climatology Project, monthly, 2.5 degrees, from 1983. chirps: CHIRPS 2.0 monthly for Africa, 0.05 degrees, from 1981 (Climate Hazards Center, copy by Digital Earth Africa).
era: ERA5 hourly rain since the first of a month, added up by month, and its 1990-2019 usual for the same days (Google's copies of the Copernicus data). Only points at our places are kept."""
import sys, os, re, json, datetime as D, numpy as np, requests, io
from concurrent.futures import ThreadPoolExecutor as T
OUT, WHAT, Y1, M1 = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
C = json.load(open(SITE + "/cities.json")); C = C if isinstance(C, list) else C["cities"]
A = json.load(open(SITE + "/airports.json")); A = A if isinstance(A, list) else A.get("airports", A.get("list"))
def places():
    """key, lat, lon of every place with a past record or a forecast"""
    out = {c["key"]: (c["lat"], c["lon"]) for c in C}
    for a in A:
        if isinstance(a, dict): out.setdefault(a["key"], (a["lat"], a["lon"]))
        else: out.setdefault(a[0], tuple(float(v) for v in a if isinstance(v, (int, float)))[:2])
    return out
def get(u, n=4):
    for i in range(n):
        try:
            r = requests.get(u, timeout=60)
            if r.status_code == 404: return None
            r.raise_for_status(); return r.content
        except Exception:
            if i == n - 1: raise
if __name__ == "__main__":
    L = places(); keys = list(L); la = np.array([L[k][0] for k in keys]); lo = np.array([L[k][1] for k in keys]); print(len(keys), "places")
    months = [(y, m) for y in range(1981, Y1 + 1) for m in range(1, 13) if (y, m) <= (Y1, M1)]
    if WHAT == "gpcp":
        import h5py
        B = "https://noaa-cdr-precip-gpcp-monthly-pds.s3.amazonaws.com/"
        with T(16) as x: names = [n for t in x.map(lambda y: get(f"{B}?list-type=2&prefix=data/{y}/").decode(), range(1983, Y1 + 1)) for n in re.findall(r"<Key>([^<]+\.nc)", t)]
        def one(n):
            with h5py.File(io.BytesIO(get(B + n))) as f:
                p = f["precip"][0]; la0, lo0 = f["latitude"][:], f["longitude"][:]
            i = np.abs(la[:, None] - la0).argmin(1); j = np.abs((lo[:, None] - lo0 + 180) % 360 - 180).argmin(1); v = p[i, j].astype(float); v[v < 0] = np.nan; m = re.search(r"_d(\d{4})(\d\d)", n); return (int(m[1]), int(m[2])), v
        with T(16) as x: R = dict(x.map(one, names))
        days = lambda y, m: (D.date(y + m // 12, m % 12 + 1, 1) - D.date(y, m, 1)).days
        V = np.array([R[q] * days(*q) if q in R else np.full(len(keys), np.nan) for q in months])
    if WHAT == "chirps":
        import tifffile
        here = np.where((la > -39.9) & (la < 39.9) & (lo > -19.9) & (lo < 54.9))[0]
        def one(q):
            b = get("https://deafrica-input-datasets.s3.af-south-1.amazonaws.com/rainfall_chirps_monthly/chirps-v2.0_%d.%02d.tif" % q); v = np.full(len(keys), np.nan)
            if b is None: return v
            p = tifffile.imread(io.BytesIO(b)); i = ((40 - la[here]) / 0.05).astype(int); j = ((lo[here] + 20) / 0.05).astype(int)
            for di in (0, -1, 1):   # the nearest land cell, for places on the shore
                for dj in (0, -1, 1): t = p[np.clip(i + di, 0, 1599), np.clip(j + dj, 0, 1499)]; w = np.isnan(v[here]) & (t >= 0); v[here[w]] = t[w]
            return v
        with T(12) as x: V = np.array(list(x.map(one, months)))
    if WHAT == "era":   # Y1, M1: the first month to add up
        import zarr
        G = "https://storage.googleapis.com/gcp-public-data-arco-era5/ar/full_37-1h-0p25deg-chunk-1.zarr-v3"; meta = json.loads(get(G + "/.zattrs")); za = json.loads(get(G + "/total_precipitation/.zarray")); print(za["chunks"], za["dtype"], za["compressor"], meta["valid_time_stop_era5t"])
        import numcodecs; codec = numcodecs.get_codec(za["compressor"]); start = D.datetime(Y1, M1, 1); stop = D.datetime.fromisoformat(meta["valid_time_stop_era5t"]); n = int((stop - start).total_seconds() // 3600); h0 = int((start - D.datetime(1900, 1, 1)).total_seconds() // 3600)
        i = np.clip(((90 - la) / 0.25).round().astype(int), 2, 718); j = ((lo % 360) / 0.25).round().astype(int)
        def one(h):
            b = get(f"{G}/total_precipitation/{h0 + h}.0.0"); p = np.frombuffer(codec.decode(b), za["dtype"]).reshape(721, 1440); return np.mean([p[i + a, (j + c) % 1440] for a in (-2, 0, 2) for c in (-2, 0, 2)], 0) * 1000
        with T(24) as x: H = np.array(list(x.map(one, range(1, n + 1))))   # each hour holds the rain of the hour before
        when = [start + D.timedelta(hours=h) for h in range(n)]
        W = "https://storage.googleapis.com/weatherbench2/datasets/era5-hourly-climatology/1990-2019_6h_240x121_equiangular_with_poles_conservative.zarr"; zc = json.loads(get(W + "/total_precipitation_6hr/.zarray")); print(zc["chunks"], zc["shape"], zc["compressor"], json.loads(get(W + "/total_precipitation_6hr/.zattrs")))
        def part(c): h, d = c; return c, codec.decode(get(f"{W}/total_precipitation_6hr/{h}.{d}.0.0"))
        U = np.zeros((4, 390, 240, 121), "f4")
        with T(13) as x:   # stored in blocks of 30 days, for each of four times of day
            for (h, d), b in x.map(part, [(0, d) for d in range(13)]): U[:, d * 30:d * 30 + 30] = np.frombuffer(b, "f4").reshape(4, 30, 240, 121)
        usual = np.nansum(U, 0)[:, ((lo % 360) / 1.5).round().astype(int) % 240, ((la + 90) / 1.5).round().astype(int)] * 1000; out = {}
        for y, m in sorted({(w.year, w.month) for w in when}): t = np.array([(w.year, w.month) == (y, m) for w in when]); days = sorted({w.timetuple().tm_yday for w, k in zip(when, t) if k}); out[y, m] = (H[t].sum(0), usual[[d - 1 for d in days]].sum(0), t.sum() / 24)
        np.savez_compressed(OUT + "/era.npz", keys=keys, months=np.array(list(out)), rain=np.array([v[0] for v in out.values()]), usual=np.array([v[1] for v in out.values()]), days=np.array([v[2] for v in out.values()])); r = np.array([v[0] / np.maximum(v[1], 1) for v in out.values()]); print(np.nanmedian(r, 1)); sys.exit()
    np.savez_compressed(f"{OUT}/{WHAT}.npz", keys=keys, months=np.array(months), v=V.astype("f4")); print(WHAT, V.shape, np.isfinite(V).mean())
