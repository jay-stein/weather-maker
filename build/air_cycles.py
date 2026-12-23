"""El Nino, dipole and NAO response at each airport: the same sums as cycles.py, with monthly records from air/gauges.pkl or else ERA5. usage: air_cycles.py ROOT -> air/cycles.json"""
import sys,json,pickle,numpy as np,pandas as pd
R=sys.argv[1];src_=open(R+'/code/cycles.py').read().split("if __name__=='__main__'")[0];exec(src_)
S=pd.read_csv(R+'/air/root/code/stations.csv').set_index('key');L,GM=pickle.load(open(R+'/air/gauges.pkl','rb'));AR=json.load(open(R+'/air/rain.json'))
def series(i,e,least):
    a=GM.get(i);v=np.full(NY*12,np.nan)
    if a is None or not len(a): return v
    a=a[(a[:,1]==e)&(a[:,2]>=least)];j=(a[:,0]-Y0*12).astype(int);q=(j>=0)&(j<NY*12);v[j[q]]=a[q,3]/a[q,2];return v
def monthly(c):
    out={};src={}
    if L[c]['temp']:
        for n,e in(('max',0),('min',1)): out[n]=series(L[c]['temp'][0][0],e,15)
    if AR[c]['src']=='gauge': out['rain']=series(AR[c]['id'],2,25)*days[MO]
    for n in('max','min','rain'):
        if n in out and np.isfinite(out[n]).any():
            raw=np.sqrt(out[n]) if n=='rain' else out[n];v=clean(raw);s=np.nanstd(v)
            if np.isfinite(v).sum()>=22*12 and all(np.isfinite(out[n][MO==m]).any() for m in range(12)): 
                src[n]='record';v[abs(v)>6*s]=np.nan;out[n]=(v,np.array([np.nanmean(out[n][MO==m]) for m in range(12)]));continue
        e=near('total_precipitation_6hr',S.lat[c],S.lon[c])*4000*days[MO] if n=='rain' else near('t2m_temperature',S.lat[c],S.lon[c])-273.15
        src[n]='reanalysis';out[n]=(clean(np.sqrt(np.maximum(e,0)) if n=='rain' else e),np.array([e[MO==m].mean() for m in range(12)]))
    return out,src
if __name__=='__main__':
    with ProcessPoolExecutor(3) as p: O=dict(p.map(one,S.index,chunksize=16))
    json.dump(O,open(R+'/air/cycles.json','w'),separators=(',',':'));print(len(O),{k:{n:round(np.mean([O[c][k][n]['p']<=.05 for c in O]),2) for n in('max','min','rain')} for k in NAMES})
