"""Adds the Bureau of Meteorology's ACCESS-S2 and the UK Met Office's GloSea6 to the season-ahead report, for places in Australia only: the one region where they helped (build/c3s_check.py).
usage: aus_apply.py SITE SEAS5DIR YEAR BUREAU_PAST BUREAU_NOW UK_PAST UK_NOW   YEAR is when the runs started; PAST files from c3s_runs.py (mean), NOW files from c3s_runs.py (runs). Run after seas5_apply.py.
The two models' past runs are for 1993 to 2016, so the usual local warming from then to the last eight years is taken off, to compare them with NOAA's and Europe's runs on equal terms.
Writes data/australia.json: for each place three monthly temperature leans (hundredths of a degree) from Europe, the Bureau and the UK. And data/season/australia.json: every run's season, temperature (tenths of a degree) and rain (percent)."""
import sys, json, os, numpy as np
S, E, Y = sys.argv[1], sys.argv[2], int(sys.argv[3]); F = [(np.load(sys.argv[i]), np.load(sys.argv[i + 1])) for i in (4, 6)]
g = json.load(open(S + "/data/gmst.json"))["ssp245"]["best"]; since = np.mean([g[y + 1 - 2000] for y in range(Y - 8, Y)]) - np.interp(2005.5, range(2000, 2100), g[:100]); print("world warming taken off", round(float(since), 2))
C = [np.load(f"{E}/e{y}.npz") for y in range(Y - 8, Y + 1)]; ET = C[8]["t"].mean(0) - np.mean([c["t"].mean(0) for c in C[:8]], 0)
def at(la, lo, V, y, x):   # between the four nearest cells; latitudes run north to south, longitudes east from the first
    i = int(np.clip(np.floor(la[0] - y), 0, 178)); u = float(np.clip(la[0] - y - i, 0, 1)); q = (x - lo[0]) % 360; j = int(q) % 360; v = q - int(q); k = (j + 1) % 360; return (1 - u) * ((1 - v) * V[..., i, j] + v * V[..., i, k]) + u * ((1 - v) * V[..., i + 1, j] + v * V[..., i + 1, k])
o = {c["key"]: (c["lat"], c["lon"]) for c in json.load(open(S + "/data/cities.json"))["cities"] if c.get("country") == "Australia"}; o.update({a[0]: (a[4], a[5]) for a in json.load(open(S + "/data/airports.json")) if a[3] == "Australia"})
lean, runs, sizes = {}, {}, None
P = [(p["lat"], p["lon"], p["t"][p["year"] <= 2016].mean(0), p["p"][p["year"] <= 2016].mean((0, 1)), n["t"][0], n["p"][0].mean(1)) for p, n in F]; sizes = [len(q[4]) for q in P]
for k, (y, x) in o.items():
    f = f"{S}/data/city/{k}.json"; w = json.load(open(f if os.path.exists(f) else f"{S}/data/air/{k}.json"))["warm"]; w = [(w["max"][m] + w["min"][m]) / 2 for m in range(3)]; L = [at(C[0]["lat"], C[0]["lon"], ET, y, x)]; T, R = [], []
    for la, lo, t0, p0, t, p in P: d = at(la, lo, t, y, x) - at(la, lo, t0, y, x) - since * np.array(w); L.append(d.mean(0)); T.append(np.round(d.mean(1) * 10).astype(int).tolist()); R.append(np.clip(np.round(100 * at(la, lo, p, y, x) / max(at(la, lo, p0, y, x), 0.02)), 0, 999).astype(int).tolist())
    lean[k] = [[int(round(100 * float(v))) for v in q] for q in L]; runs[k] = [T, R]
json.dump(lean, open(S + "/data/australia.json", "w"), separators=(",", ":")); json.dump({"start": f"1 December {Y}", "runs": sizes, "places": runs}, open(S + "/data/season/australia.json", "w"), separators=(",", ":"))
print(len(lean), "places", sizes, [os.path.getsize(S + f) for f in ("/data/australia.json", "/data/season/australia.json")]); [print(k, lean[k]) for k in ("perth", "darwin", "sydney", "melbourne", "hobart") if k in lean]
