"""Adds the Bureau of Meteorology's ACCESS-S2 and the UK Met Office's GloSea6 to the season-ahead report, for places in Australia only: the one region where they helped (build/c3s_check.py).
usage: aus_apply.py SITE STARTYEAR STARTMONTH EUROPE BUREAU_PAST BUREAU_NOW UK_PAST UK_NOW   STARTMONTH is when the Bureau's and UK's runs began, 1 for January; the season is the three months after it. PAST files from c3s_runs.py (mean), NOW files from c3s_runs.py (runs).
EUROPE is a c3s_runs.py file (mean) with STARTYEAR and the eight years before. Run after seas5_apply.py.
The two models' past runs are for 1993 to 2016, so the usual local warming from then to the last eight years is taken off, to compare them with NOAA's and Europe's runs on equal terms.
Writes data/australia.json: for each place three monthly temperature leans (hundredths of a degree) from Europe, the Bureau and the UK. And data/season/australia.json: every run's season, temperature (tenths of a degree) and rain (percent)."""
import sys, json, os, numpy as np
S, Y, M0 = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); E = np.load(sys.argv[4]); F = [(np.load(sys.argv[i]), np.load(sys.argv[i + 1])) for i in (5, 7)]; MON = [(M0 + i) % 12 for i in range(3)]; SHIFT = int(M0 == 12); NAMES = "January February March April May June July August September October November December".split()
if M0 in (10, 11): sys.exit("seasons that run into the next year are not handled")
for p, n in F:
    if list(n["year"]) != [Y] or n["t"].ndim != 5: sys.exit(f"the newest runs must be from {Y}, with every run kept; got {list(n['year'])} {n['t'].shape}")
    if sum(p["year"] <= 2016) < 20: sys.exit("too few past years to compare with")
ey = list(E["year"])
if not set(range(Y - 8, Y + 1)) <= set(ey): sys.exit(f"Europe's file needs {Y - 8} to {Y}, and has {ey}")
g = json.load(open(S + "/data/gmst.json"))["ssp245"]["best"]; mid = lambda p: p["year"][p["year"] <= 2016].mean() + SHIFT; now = np.mean([g[y + SHIFT - 2000] for y in range(Y - 8, Y)]); SINCE = [now - np.interp(mid(p), range(2000, 2100), g[:100]) for p, n in F]; print("world warming taken off", [round(float(v), 2) for v in SINCE])
ET = E["t"][ey.index(Y)] - np.mean([E["t"][ey.index(y)] for y in range(Y - 8, Y)], 0)
def at(la, lo, V, y, x):   # between the four nearest cells; latitudes run north to south, longitudes east from the first
    i = int(np.clip(np.floor(la[0] - y), 0, 178)); u = float(np.clip(la[0] - y - i, 0, 1)); q = (x - lo[0]) % 360; j = int(q) % 360; v = q - int(q); k = (j + 1) % 360; return (1 - u) * ((1 - v) * V[..., i, j] + v * V[..., i, k]) + u * ((1 - v) * V[..., i + 1, j] + v * V[..., i + 1, k])
o = {c["key"]: (c["lat"], c["lon"]) for c in json.load(open(S + "/data/cities.json"))["cities"] if c.get("country") == "Australia"}; o.update({a[0]: (a[4], a[5]) for a in json.load(open(S + "/data/airports.json")) if a[3] == "Australia"})
lean, runs = {}, {}; P = [(p["lat"], p["lon"], p["t"][p["year"] <= 2016].mean(0), p["p"][p["year"] <= 2016].mean((0, 1)), n["t"][0], n["p"][0].mean(1), s) for (p, n), s in zip(F, SINCE)]; sizes = [len(q[4]) for q in P]
for k, (y, x) in o.items():
    f = f"{S}/data/city/{k}.json"; w = json.load(open(f if os.path.exists(f) else f"{S}/data/air/{k}.json"))["warm"]; w = np.array([(w["max"][m] + w["min"][m]) / 2 for m in MON]); L = [at(E["lat"], E["lon"], ET, y, x)]; T, R = [], []
    for la, lo, t0, p0, t, p, s in P: d = at(la, lo, t, y, x) - at(la, lo, t0, y, x) - s * w; L.append(d.mean(0)); T.append(np.round(d.mean(1) * 10).astype(int).tolist()); R.append(np.clip(np.round(100 * at(la, lo, p, y, x) / max(at(la, lo, p0, y, x), 0.02)), 0, 999).astype(int).tolist())
    lean[k] = [[int(round(100 * float(v))) for v in q] for q in L]; runs[k] = [T, R]
if not np.isfinite([v for q in lean.values() for r in q for v in r]).all(): sys.exit("gaps in the leans")
json.dump(lean, open(S + "/data/australia.json", "w"), separators=(",", ":")); json.dump({"start": f"1 {NAMES[M0 - 1]} {Y}", "months": MON, "runs": sizes, "places": runs}, open(S + "/data/season/australia.json", "w"), separators=(",", ":"))
print(len(lean), "places", sizes, "runs, for months", [m + 1 for m in MON], [os.path.getsize(S + f) for f in ("/data/australia.json", "/data/season/australia.json")]); [print(k, lean[k]) for k in ("perth", "darwin", "sydney", "melbourne", "hobart") if k in lean]
