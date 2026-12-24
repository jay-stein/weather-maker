"""Daily highs and lows worked out from airport reports (NOAA GSOD), for places whose daily record is thin. usage: gsod.py THREADS"""
import json,os,sys,time,io,csv,http.client,threading,numpy as np,pandas as pd
from concurrent.futures import ProcessPoolExecutor,ThreadPoolExecutor
S='/home/user/weather-maker';T=pd.read_csv('thin.csv').set_index('k')
P={c['key']:(c['lat'],c['lon']) for c in json.load(open(S+'/data/cities.json'))['cities']};A={a[0]:(a[4],a[5]) for a in json.load(open(S+'/data/airports.json'))}
H=pd.read_csv('/tmp/isd.csv',dtype=str);H['id']=H.USAF+H.WBAN;H['la']=pd.to_numeric(H.LAT,errors='coerce');H['lo']=pd.to_numeric(H.LON,errors='coerce')
want=[k for k in {**P,**A} if k not in T.index or T.c70[k]<.85];J={}
for k in want:
    la,lo=(P|A)[k];d=np.hypot(H.la-la,(H.lo-lo)*np.cos(np.radians(la)))*111;m=H[(d<6)|((H.ICAO==k)&(d<30))]
    J[k]=[(i,int(b[:4]),int(e[:4])) for i,b,e in zip(m.id,m.BEGIN,m.END)]
json.dump(J,open('gsodids.json','w'))
import ssl,urllib.request
L=threading.local()
def get(u):
    for go in range(4):
        try:
            with urllib.request.urlopen('https://noaa-gsod-pds.s3.amazonaws.com/'+u,timeout=40) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code in(403,404): return None
            time.sleep(1+go)
        except Exception: time.sleep(1+go)
def one(i):
    f=f'gs/{i[0]}.npz'
    if os.path.exists(f): return 0
    R=[]
    with ThreadPoolExecutor(6) as p:
        for b in p.map(lambda y:get(f'{y}/{i[0]}.csv'),range(max(1929,i[1]),min(2026,i[2] if i[2]<2025 else 2026)+1)):
            if not b: continue
            for r in csv.DictReader(io.StringIO(b.decode('utf8','replace'))):
                x,n=float(r['MAX']),float(r['MIN']);R.append((np.datetime64(r['DATE']).astype('datetime64[D]').astype(int),x,n,'*' in r['MAX_ATTRIBUTES'],'*' in r['MIN_ATTRIBUTES'],int(float(r['TEMP_ATTRIBUTES'] or 0))))
    if not R: return 1
    R=np.array(R,float);np.savez_compressed(f+'.t.npz',R=R.astype('float32'),d=R[:,0].astype(int));os.rename(f+'.t.npz',f);return 0
if __name__=='__main__':
    os.makedirs('gs',exist_ok=True);U=sorted({x for v in J.values() for x in v});print(len(want),'places',len(U),'stations',sum(b-a+1 for _,a,b in U),'files',flush=True);t=time.time();bad=0
    with ProcessPoolExecutor(12) as p:
        for n,r in enumerate(p.map(one,U)):
            bad+=r
            if n%100==0: print(n,round(time.time()-t),bad,flush=True)
    print('done',bad)
