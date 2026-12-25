"""Run this before publishing a monthly refresh. It stops with an error if the season, the forecasts and the words do not match, so that nothing falls back or goes stale without anyone noticing. usage: refresh_check.py SITE"""
import sys, json, os, re, datetime as D, numpy as np
S = sys.argv[1]; bad, say = [], []; J = lambda f: json.load(open(f"{S}/data/{f}")); N = "January February March April May June July August September October November December".split()
o = J("official.json"); L = o["outlook"]; M, Y = o["months"], o["year"]; meta = J("season/meta.json"); js = open(S + "/season.js").read()
def need(ok, why):
    if not ok: bad.append(why)
need([(M[0] + i) % 12 for i in range(3)] == M, f"official.json months {M} are not three in a row")
need((D.date.today() - D.date.fromisoformat(str(o["read"])[:10])).days <= 10, f"official outlooks were read on {o['read']}, more than ten days ago")
before = (M[0] - 1) % 12; startyear = Y - (M[0] == 0); need(meta["month"] % 12 == (before + 1) % 12, f"NOAA's runs in data/season/ started in month {meta['month']}, and the season starts in month {M[0] + 1}")
E = L.get("europe") or {}
if any(m in E.get("months", []) for m in M):
    need(set(M) <= set(E["months"]), f"Europe's months {E['months']} cover only part of the season"); s = meta["europe"]["start"].split(); gap = (Y * 12 + M[0]) - (int(s[2]) * 12 + N.index(s[1])); need(1 <= gap <= 4, f"Europe's runs started on {meta['europe']['start']}, which does not fit the season")
else: say.append("Europe's model takes no part in the odds near the equator this season. Do the words in season.js and index.html say so?")
A = L.get("australia") or {}; used = A.get("months", []); file = f"{S}/data/season/australia.json"
if any(m in used for m in M):
    need(used == M, f"outlook.australia months {used} are not the season's {M}"); need(0 < A.get("keep", 0) <= 1, "outlook.australia keep must be above 0 and at most 1")
    if not os.path.exists(file): need(False, "data/season/australia.json is missing: the Australian charts would drop the Bureau and the UK without a word")
    else:
        a = J("season/australia.json"); lean = J("australia.json"); need(a.get("months", [0, 1, 2]) == M, f"the Bureau's and UK's runs are for months {a.get('months')}, not {M}"); need(a["start"] == f"1 {N[before]} {startyear}", f"the Bureau's and UK's runs started {a['start']}, not 1 {N[before]} {startyear}")
        need(set(lean) == set(a["places"]) and len(lean) >= 60, f"{len(lean)} Australian places have leans and {len(a['places'])} have runs"); v = np.array([q for r in lean.values() for q in r]); need(v.shape[1] == 3 and abs(v).max() < 600, "an Australian lean is out of range")
        sizes = a.get("runs", [121, 60]); need(all(n >= 30 for n in sizes), f"too few runs: {sizes}"); need(f"{sizes[0]} runs of the Bureau" in js and f"{sizes[1]} of the UK Met Office" in js and f"ACCESS-S2, {sizes[0]} runs, and GloSea6, {sizes[1]} runs" in js, f"season.js does not give the numbers of runs as {sizes[0]} and {sizes[1]}")
        t = o["tests"].get("aus") or {}; need(t.get("bins") and t.get("short"), "tests.aus is empty"); need(t.get("months", [0, 1, 2]) == M, f"tests.aus is for months {t.get('months', [0, 1, 2])}: rerun c3s_check.py for this season")
else:
    need(not used, f"outlook.australia months {used} are left over from another season: empty them or rerun c3s_check.py"); need(not os.path.exists(file), "data/season/australia.json is left over: with no part in the odds the Bureau's and UK's charts must go too, so delete it")
    say.append("The Bureau's and UK's models take no part this season. Tell Jay, and check that index.html no longer says they do.")
print("\n".join("NOTE  " + s for s in say)); print("\n".join("STOP  " + b for b in bad) if bad else "All good: season, forecasts and words match."); sys.exit(1 if bad else 0)
