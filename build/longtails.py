"""Yearly hottest day and coldest night from long daily records (GHCN-Daily) near each airport. usage: longtails.py ROOT -> air/long.json, air/longyears.pkl"""
import sys,io,json,pickle,time,urllib.request,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore');R=sys.argv[1]
from concurrent.futures import ProcessPoolExecutor
def match():
    I=pd.read_csv(R+'/raw/g/ghcnd-inventory.txt',sep=r'\s+',header=None,names=['id','la','lo','el','a','b']);I=I[(I.el=='TMAX')&(I.b>=2005)&(I.b-I.a>=44)]
    Z=pd.read_fwf(R+'/raw/g/ghcnd-stations.txt',colspecs=[(0,11),(31,37)],header=None,names=['id','z']).set_index('id').z;I['z']=I.id.map(Z);C=pd.read_pickle(R+'/air/cand2.pkl').set_index('ICAO');C=C[~C.index.duplicated()];out={}
    la,lo,z=I.la.to_numpy(),I.lo.to_numpy(),I.z.to_numpy(float)
    for a in json.load(open(R+'/site/data/airports.json')):
        h=pd.to_numeric(C['ELEV(M)'].get(a[0]),errors='coerce');d=np.hypot((la-a[4])*111,((lo-a[5]+180)%360-180)*111*np.cos(np.radians(a[4])))
        for i in np.argsort(d)[:10]:
            if d[i]<=25 and not abs(z[i]-h)>100: out[a[0]]=[I.id.iloc[i],round(float(d[i]),1)];break
    json.dump(out,open(R+'/air/long.json','w'));return sorted({v[0] for v in out.values()})
def get(i):
    for go in range(4):
        try:
            with urllib.request.urlopen(f'https://noaa-ghcn-pds.s3.amazonaws.com/csv.gz/by_station/{i}.csv.gz',timeout=60) as f: b=f.read()
            d=pd.read_csv(io.BytesIO(b),compression='gzip',header=None,usecols=[1,2,3,5],names=['d','e','v','q'],skiprows=0,dtype=str);break
        except Exception as e:
            if go==3: return i,None
            time.sleep(1+go)
    d=d[d.e.isin(['TMAX','TMIN'])&d.q.isna()];d['v']=d.v.astype(float)/10;p=d.drop_duplicates(['d','e']).pivot(index='d',columns='e',values='v');p.index=pd.to_datetime(p.index,format='%Y%m%d');p=p.reindex(columns=['TMAX','TMIN'])
    for c in p:
        g=p[c].groupby(p.index.month);med=g.transform('median');iq=(g.transform('quantile',.75)-g.transform('quantile',.25))/1.35;near=p[c].rolling(5,center=True,min_periods=2).median()
        p.loc[(p[c]<=1.5)&(med>9),c]=np.nan;p.loc[((p[c]-med).abs()>5.5*iq.clip(lower=1))|(((p[c]-near).abs()>4.5*iq.clip(lower=1))&((p[c]-med).abs()>3.5*iq.clip(lower=1))),c]=np.nan
    p[p.TMIN>p.TMAX]=np.nan;o={}
    for c,s,q in(('TMAX',1,'hot'),('TMIN',-1,'cold')):
        x=(s*p[c]).dropna();g=x.groupby(x.index.year);y=pd.DataFrame(dict(top=g.max(),n=g.size(),p95=g.quantile(.95)));o[q]=y[(y.n>=345)&(y.index<=2025)][['top','p95']]
    return i,o
if __name__=='__main__':
    T=match();print(len(T),'records',flush=True);out={}
    with ProcessPoolExecutor(6) as p:
        for i,o in p.map(get,T,chunksize=8):
            if o: out[i]=o
    pickle.dump(out,open(R+'/air/longyears.pkl','wb'));n=[len(o['hot']) for o in out.values()];print(len(out),'read; years',np.percentile(n,[10,50,90]),sum(k>=40 for k in n),'with 40+')
