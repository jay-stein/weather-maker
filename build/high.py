"""Replace the High path (SSP3-7.0) in gmst.json with "High" (H) from ScenarioMIP for CMIP7, as key "high".
The shape comes from the scenario paper's own FaIR runs (van Vuuren and others, 2026, doi 10.5194/gmd-19-2627-2026; MIT licence):
  git clone https://github.com/chrisroadmap/cmip7-scenariomip      (data/fair-outputs/fair_run.nc)
The levels in 2100 are the published best estimate and 5-95% range. To 2023, when the scenarios start, it shares the Middle path's history.
Usage: high.py fair_run.nc gmst.json      (run after gmst.py and extend.py)"""
import sys,json,numpy as np,xarray as xr
RUN,OUT=sys.argv[1:3];PUBLISHED={'low':2.6,'best':3.3,'high':4.4};Q={'low':5,'best':50,'high':95};START=2023
T=xr.open_dataset(RUN).temperature.sel(scenario='H');T=T-T.sel(timebounds=slice(1850,1900)).mean('timebounds')
y=np.arange(START,2151);X=T.sel(timebounds=y).transpose('timebounds','config').values
G=json.load(open(OUT));H={}
for n,q in Q.items():
    p=np.percentile(X,q,axis=1);h=G['ssp245'][n][:START-1999];k=(PUBLISHED[n]-h[-1])/(p[2100-START]-p[0])
    H[n]=h+[round(float(v),3) for v in h[-1]+k*(p[1:]-p[0])];assert len(H[n])==151
    print(n,'raw 2100',p[2100-START].round(2),'stretch after 2023',round(k,3),{a:H[n][a-2000] for a in(2024,2050,2100,2150)})
G={k:v for k,v in ((('high',H) if k in('ssp370','high') else (k,v)) for k,v in G.items())}
json.dump(G,open(OUT,'w'),separators=(',',':'))
