"""Past and present seasonal runs from the Copernicus Climate Data Store, averaged over each model's runs. usage: c3s_runs.py CENTRE SYSTEM STARTMONTH FIRSTYEAR LASTYEAR OUT.npz [mean|runs|usual]
CENTRE is bom, ukmo, ncep or ecmwf. Reads the three months that follow the start month (a December start gives January to March, a January start February to April), 1 degree.
Saves lat, lon, year (when the runs started), t (deg C) and p (mm a day), each year x month x lat x lon; runs keeps every run and adds a run axis after the year, for the newest forecast.
ecmwf also gets sst, the sea surface (deg C), which c3s_check.py needs for the El Nino index.
usual reads a system's own average over its past starts, for a year when that system made the forecast: the UK Met Office renumbers its system almost every year.
The access key is added to requests outside this script (a network secret for cds.climate.copernicus.eu, header PRIVATE-TOKEN); a key in CDSAPI_KEY works too.
c3s_runs.py list CENTRE STARTMONTH prints the systems and years on offer."""
import sys, os, time, tempfile, collections, numpy as np, requests
A = "https://cds.climate.copernicus.eu/api/retrieve/v1"; D = "seasonal-monthly-single-levels"; H = {"PRIVATE-TOKEN": os.environ.get("CDSAPI_KEY", "added-by-the-proxy")}
def call(how, url, **k):
    for n in range(5):
        r = requests.request(how, url, headers=H, timeout=90, **k)
        if r.status_code in (429, 500, 502, 503, 504) and n < 4: time.sleep(5 * 2 ** n); continue
        if not r.ok: sys.exit(f"{r.status_code} from the store: {r.text[:600]}")
        return r.json()
def fetch(ask, path):
    for n in range(90):   # the store turns requests away when its queue is full: wait, then ask again
        j = call("POST", f"{A}/processes/{D}/execution", json={"inputs": ask}); job = j["jobID"]; t = time.time(); wait = 3
        while j["status"] in ("accepted", "running"):
            time.sleep(wait); wait = min(20, wait * 1.4); j = call("GET", f"{A}/jobs/{job}")
        if j["status"] == "successful": break
        why = requests.get(f"{A}/jobs/{job}/results", headers=H, timeout=90).text
        if "queued requests" not in why or n == 89: sys.exit(f"job {j['status']}: {why[:600]}")
        print("the store is busy, waiting two minutes", flush=True); time.sleep(120)
    url = call("GET", f"{A}/jobs/{job}/results")["asset"]["value"]["href"]; print("ready after", round(time.time() - t), "s, from", url.split("/")[2], flush=True)
    with requests.get(url, stream=True, timeout=120) as r, open(path, "wb") as f:   # no key goes to this host
        r.raise_for_status()
        for c in r.iter_content(1 << 20): f.write(c)
def read(path, mean):
    import eccodes as ec
    got = collections.defaultdict(list); la = lo = None
    with open(path, "rb") as f:
        while (g := ec.codes_grib_new_from_file(f)) is not None:
            k = lambda n: ec.codes_get(g, n); ni, nj = k("Ni"), k("Nj")
            if la is None: la, lo = ec.codes_get_array(g, "distinctLatitudes"), ec.codes_get_array(g, "distinctLongitudes"); la = la if (la[0] > la[-1]) == (not k("jScansPositively")) else la[::-1]
            ec.codes_set(g, "missingValue", 1e30); v = ec.codes_get_values(g).reshape(nj, ni); v[v > 1e29] = np.nan; s = k("shortName"); s = {"2t": "t", "mean2t": "t", "tprate": "p", "sst": "sst"}[s]; start = str(k("dataDate")) if not ec.codes_is_defined(g, "indexingDate") or k("indexingDate") in (0, None) else str(k("indexingDate"))
            got[s, int(start[:4]), int(k("forecastMonth"))].append((v * 86400e3 if s == "p" else v - 273.15).astype("f4")); ec.codes_release(g)
    return la, lo, {k: [np.mean(v, 0)] if mean else v for k, v in got.items()}
if __name__ == "__main__":
    if sys.argv[1] == "list":
        c = call("POST", f"{A}/processes/{D}/constraints", json={"inputs": {"originating_centre": sys.argv[2]}}); print("systems", c.get("system"))
        for s in c.get("system", []): q = call("POST", f"{A}/processes/{D}/constraints", json={"inputs": {"originating_centre": sys.argv[2], "system": s, "month": f"{int(sys.argv[3]):02d}"}}); print(s, "starts in month", sys.argv[3], q.get("year"), q.get("product_type"))
        sys.exit()
    who, system, m, y0, y1, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), sys.argv[6]; kind = sys.argv[7] if len(sys.argv) > 7 else "mean"
    got = {}; blocks = [[str(y) for y in range(a, min(a + 12, y1 + 1))] for a in range(y0, y1 + 1, 12)]   # the ready-made averages exist only for recent years, so read every run, twelve years a file. One at a time, as the store asks
    with tempfile.TemporaryDirectory(dir=os.path.dirname(os.path.abspath(out))) as T:
        def one(ys):
            f = f"{T}/{ys[0]}.grib"; fetch({"originating_centre": who, "system": system, "variable": ["2m_temperature", "total_precipitation"] + (["sea_surface_temperature"] if who == "ecmwf" else []), "product_type": ["hindcast_climate_mean" if kind == "usual" else "monthly_mean"], "year": ys, "month": [f"{m:02d}"], "leadtime_month": ["2", "3", "4"], "data_format": "grib"}, f); return f
        for f in map(one, blocks):
            la, lo, g = read(f, kind != "runs"); got.update(g); os.remove(f)
    ys = sorted({k[1] for k in got}); R = {}
    for v in ("t", "p", "sst") if who == "ecmwf" else ("t", "p"):
        a = [[np.stack(got[v, y, l]) for l in (2, 3, 4)] for y in ys]; n = min(x.shape[0] for r in a for x in r); R[v] = np.array([np.stack([x[:n] for x in r], 1) for r in a]); R[v] = R[v][:, 0] if kind != "runs" else R[v]
    np.savez(out, lat=la, lon=lo, year=ys, **R); print(who, system, ys[0], "to", ys[-1], R["t"].shape, "warmth", round(float((R["t"] * np.cos(np.radians(la))[:, None]).mean() / np.cos(np.radians(la)).mean()), 1), "rain mm a day", round(float((R["p"] * np.cos(np.radians(la))[:, None]).mean() / np.cos(np.radians(la)).mean()), 2))
