"""Fetches many past-forecast files from the Copernicus store a few at a time, over hours if need be. The store keeps queued requests, so this can stop and be run again: it saves what is ready and fills the free places in the queue.
usage: c3s_queue.py DIR MINUTES PLACES   DIR/jobs.json keeps the list: {"want": [[centre, system, startmonth, firstyear, lastyear, optional tag for the file name], ...], "jobs": {name: id}}. Writes DIR/CENTRE_sMONTH.npz, as c3s_runs.py does."""
import sys, os, json, time, tempfile, requests, numpy as np
sys.argv, D, MIN, MAX = sys.argv[:1], sys.argv[1], float(sys.argv[2]), int(sys.argv[3]); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import c3s_runs as R
from concurrent.futures import ThreadPoolExecutor
F = D + "/jobs.json"; Q = json.load(open(F)); jobs = Q.setdefault("jobs", {}); end = time.time() + 60 * MIN; name = lambda w: f"{w[0]}{w[5] if len(w) > 5 else ''}_s{w[2]}"; save = lambda: json.dump(Q, open(F, "w"))
def ask(w): return {"originating_centre": w[0], "system": str(w[1]), "variable": ["2m_temperature", "total_precipitation"], "product_type": ["monthly_mean"], "year": [str(y) for y in range(w[3], w[4] + 1)], "month": [f"{w[2]:02d}"], "leadtime_month": ["2", "3", "4"], "data_format": "grib"}
def store(j, w):
    with tempfile.TemporaryDirectory() as T:
        v = R.call("GET", f"{R.A}/jobs/{j}/results")["asset"]["value"]; big, part = v["file:size"], 40_000_000   # no key goes to the host of the files
        def piece(a):   # small pieces, each asked for again if it stalls
            z = min(a + part, big) - 1
            for n in range(6):
                try:
                    r = requests.get(v["href"], headers={"Range": f"bytes={a}-{z}"}, timeout=30); r.raise_for_status()
                    if r.status_code == 206 and len(r.content) == z - a + 1: return r.content
                except requests.RequestException: pass
                time.sleep(3 * n)
            sys.exit(f"{name(w)}: could not download bytes {a} to {z}")
        with ThreadPoolExecutor(4) as pool, open(T + "/a", "wb") as f: [f.write(c) for c in pool.map(piece, range(0, big, part))]
        la, lo, g = R.read(T + "/a", True)
    ys = sorted({k[1] for k in g}); np.savez(f"{D}/{name(w)}.npz", lat=la, lon=lo, year=ys, **{v: np.stack([np.stack([g[v, y, l][0] for l in (2, 3, 4)]) for y in ys]) for v in "tp"}); print(name(w), "saved", ys[0], "to", ys[-1], flush=True)
while True:
    left = [w for w in Q["want"] if not os.path.exists(f"{D}/{name(w)}.npz")]
    for w in left:
        if name(w) in jobs:
            s = R.call("GET", f"{R.A}/jobs/{jobs[name(w)]}")["status"]
            if s == "successful": store(jobs.pop(name(w)), w); save()
            elif s in ("rejected", "failed", "dismissed"): why = requests.get(f"{R.A}/jobs/{jobs.pop(name(w))}/results", headers=R.H, timeout=90).text; save(); print(name(w), s, "" if "queued requests" in why else why[:500], flush=True)
    left = [w for w in left if not os.path.exists(f"{D}/{name(w)}.npz")]
    for w in left:
        if len(jobs) >= MAX: break
        if name(w) not in jobs: jobs[name(w)] = R.call("POST", f"{R.A}/processes/{R.D}/execution", json={"inputs": ask(w)})["jobID"]; save()
    if not left or time.time() > end: break
    time.sleep(30)
print(len(left), "still to come;", len(jobs), "in the queue")
