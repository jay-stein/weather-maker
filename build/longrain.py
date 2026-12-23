"""Yearly wettest days from long daily rain gauges (GHCN-Daily) near every place. usage: longrain.py ROOT -> air/longrain.json (place: gauge, km), air/rainyears.pkl"""
import sys,io,json,pickle,time,urllib.request,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore');R=sys.argv[1]
from concurrent.futures import ProcessPoolExecutor
def match():
    I=pd.read_csv(R+'/raw/g/ghcnd-inventory.txt',sep=r'\s+',header=None,names=['id','la','lo','el','a','b']);I=I[(I.el=='PRCP')&(I.b>=2000)&(I.b-I.a>=44)]
    Z=pd.read_fwf(R+'/raw/g/ghcnd-stations.txt',colspecs=[(0,11),(31,37)],header=None,names=['id','z']).set_index('id').z;I['z']=I.id.map(Z);C=pd.read_pickle(R+'/air/cand2.pkl').set_index('ICAO');C=C[~C.index.duplicated()];rj=json.load(open(R+'/air/rain.json'));out={}
    la,lo,z=I.la.to_numpy(),I.lo.to_numpy(),I.z.to_numpy(float);ids=I.id.tolist();S=set(ids);G=pd.read_csv(R+'/code/ghcn.csv').set_index('key').id
    P=[(a[0],a[4],a[5],pd.to_numeric(C['ELEV(M)'].get(a[0]),errors='coerce'),rj.get(a[0],{}).get('id')) for a in json.load(open(R+'/v6/site/data/airports.json'))]+[(c['key'],c['lat'],c['lon'],np.nan,G.get(c['key'])) for c in json.load(open(R+'/v6/site/data/cities.json'))['cities']]
    for k,a,b,h,own in P:
        d=np.hypot((la-a)*111,((lo-b+180)%360-180)*111*np.cos(np.radians(a)))
        if own in S: out[k]=[own,round(float(d[ids.index(own)]),1)];continue        # the gauge that already gives the place its monthly rain
        for i in np.argsort(d)[:10]:
            if d[i]<=25 and not abs(z[i]-h)>150: out[k]=[ids[i],round(float(d[i]),1)];break
    json.dump(out,open(R+'/air/longrain.json','w'));print(len(out),'of',len(P),'places');return sorted({v[0] for v in out.values()})
def get(i):
    for go in range(4):
        try:
            with urllib.request.urlopen(f'https://noaa-ghcn-pds.s3.amazonaws.com/csv.gz/by_station/{i}.csv.gz',timeout=60) as f: b=f.read()
            d=pd.read_csv(io.BytesIO(b),compression='gzip',header=None,usecols=[1,2,3,5,6],names=['d','e','v','q','s'],dtype=str);break
        except Exception:
            if go==3: return i,None
            time.sleep(1+go)
    d=d[(d.e=='PRCP')&d.q.isna()&(d.s!='S')];v=d.v.astype(float).to_numpy()/10;y=d.d.str[:4].astype(int).to_numpy();m=d.d.str[4:6].astype(int).to_numpy();x=pd.DataFrame(dict(y=y,m=m,v=v))
    if len(x)<3000: return i,None
    # each year: days reported, wet days, rain, the wettest day and its month
    g=x.groupby('y').v;o=pd.DataFrame(dict(n=g.size(),wet=(x.v>=1).groupby(x.y).sum(),rain=g.sum(),top=g.max()));o['m']=x.m.to_numpy()[g.apply(lambda s:s.idxmax()).to_numpy(int)];o=o[(o.n>=350)&(o.index<=2025)]
    r=np.sort(v[np.isin(y,o.index)&(v>=1)]);return i,(o.astype('float32'),np.quantile(r,[.5,.75,.9,.95,.99,.999]).astype('float32') if len(r)>100 else None)
if __name__=='__main__':
    T=match();print(len(T),'gauges',flush=True);out={}
    with ProcessPoolExecutor(8) as p:
        for i,o in p.map(get,T,chunksize=8):
            if o: out[i]=o
    pickle.dump(out,open(R+'/air/rainyears.pkl','wb'));n=[len(o[0]) for o in out.values()];print(len(out),'read; years',np.percentile(n,[10,50,90]),sum(k>=40 for k in n),'with 40+')
