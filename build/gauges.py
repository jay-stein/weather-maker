"""Rain gauges and long temperature records near each airport, from GHCN-Daily, as monthly totals. usage: gauges.py ROOT -> air/gauges.pkl"""
import sys,subprocess,io,numpy as np,pandas as pd,pickle
from concurrent.futures import ThreadPoolExecutor
R=sys.argv[1];C=pd.read_pickle(R+'/air/cand.pkl').set_index('ICAO')
inv=pd.read_csv(R+'/raw/g/ghcnd-inventory.txt',sep=r'\s+',names=['id','lat','lon','el','a','b'],na_filter=False).astype(dict(lat=float,lon=float,a=int,b=int))
P=inv[(inv.el=='PRCP')&(inv.b>=2010)&(inv.a<=2000)];T=inv[(inv.el=='TMAX')&(inv.b>=2012)&(inv.a<=1980)]
def near(D,la,lo,km,n):
    d=np.hypot((D.lat.values-la)*111,(D.lon.values-lo)*111*np.cos(np.radians(la)));o=np.argsort(d)[:n];return [(D.id.values[i],float(d[i])) for i in o if d[i]<km]
L={k:dict(rain=near(P,r.la,r.lo,40,4),temp=near(T,r.la,r.lo,25,1)) for k,r in C.iterrows()}
ids=sorted({i for v in L.values() for q in v.values() for i,_ in q});print(len(ids),'stations',flush=True)
def get(i):
    r=subprocess.run(f'curl -sf --retry 3 https://noaa-ghcn-pds.s3.amazonaws.com/csv/by_station/{i}.csv | {R}/air/ghcnmonthly',shell=True,capture_output=True).stdout
    return i,np.loadtxt(io.BytesIO(r),ndmin=2) if r else None
with ThreadPoolExecutor(12) as p: M=dict(p.map(get,ids))
pickle.dump((L,M),open(R+'/air/gauges.pkl','wb'));print(sum(m is None for m in M.values()),'missing')
