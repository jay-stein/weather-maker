"""Clean each station, move morning readings to the day they belong to, and test which day each station's rain belongs to. usage: qc.py USE.json IN OUT.pkl"""
import sys,os,json,pickle,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore')
from concurrent.futures import ProcessPoolExecutor
I=sys.argv[2]
def clean(i,raw=False):
    f=f'{I}/{i}.npz'
    if not os.path.exists(f): return i,None,None
    z=np.load(f);a=z['a'].astype('float32');h=z['h'];d0=int(z['d0']);n=a.shape[1];g=np.unpackbits(z['g'],axis=1)[:,:n].astype(bool);a[a==-9999]=np.nan
    if i=='ASN00066062': a[0][-11310-d0]=453   # 14 January 1939, 45.3 C: a real record that NOAA's outlier check rejects
    a[:3]/=10;a[3]/=10;a[2][g[2]]=np.nan   # cm of snow; rain from the synoptic feed is unreliable
    a=np.pad(a,((0,0),(1,1)),constant_values=np.nan);h=np.pad(h,((0,0),(1,1)),constant_values=-1);d0-=1;moved=0
    for e in(0,2):   # read in the morning: the high, and most of the rain, belong to the day before
        am=(h[e]>=100)&(h[e]<=1100)&np.isfinite(a[e])
        if am.any():
            x=a[e].copy();x[am]=np.nan;j=np.flatnonzero(am);j=j[j>0];k=j-1;ok=np.isnan(x[k]);x[k[ok]]=a[e][j[ok]];a[e]=x;moved+=len(j)
    ix=pd.to_datetime(np.arange(d0,d0+a.shape[1]),unit='D');p=pd.DataFrame({'x':a[0],'n':a[1]},index=ix)
    for c in'xn':
        q=p[c].groupby(ix.month);med=q.transform('median');iq=(q.transform('quantile',.75)-q.transform('quantile',.25))/1.35;near=p[c].rolling(5,center=True,min_periods=2).median()
        p.loc[(p[c]<=1.5)&(med>9)&((near-p[c])>6),c]=np.nan;p.loc[((p[c]-med).abs()>8*iq.clip(lower=1)),c]=np.nan
    p.loc[p.n>p.x,['x','n']]=np.nan;a[0]=p.x;a[1]=p.n;a[2][a[2]>600]=np.nan
    # which day the rain belongs to: wet days have a small gap between low and high
    r=(p.x-p.n);r=(r-r.rolling(31,center=True,min_periods=15).mean()).to_numpy();w=np.where(np.isfinite(a[2]),a[2]>=1,np.nan);S={}
    for s in(-1,0,1):
        y=np.roll(w,-s);o=np.isfinite(y)&np.isfinite(r);S[s]=float(np.corrcoef(y[o],r[o])[0,1]) if o.sum()>1000 and y[o].std()>0 else None
    ok=np.isfinite(a[0])&np.isfinite(a[1])
    if not ok.any(): return i,None,None
    return i,(d0,a.astype('float32')),dict(n=int(ok.sum()),rain=int(np.isfinite(a[2]).sum()),first=str(ix[ok][0].date()),last=str(ix[ok][-1].date()),moved=moved,lag=S)
if __name__=='__main__':
    D={};M={}
    with ProcessPoolExecutor(4) as p:
        for i,x,m in p.map(clean,json.load(open(sys.argv[1])),chunksize=8):
            if x is not None: D[i]=x;M[i]=m
    pickle.dump(D,open(sys.argv[3],'wb'),protocol=5);json.dump(M,open(sys.argv[3]+'.json','w'));print(len(D))
    F=pd.DataFrame([dict(c=i[:2],s=i[:3],lag=max((k for k in(-1,0,1)),key=lambda k:-m['lag'][k]),d=m['lag'][0]) for i,m in M.items() if m['lag'][0] is not None and None not in m['lag'].values()])
    t=F.groupby('s').lag.value_counts().unstack(fill_value=0);t['t']=t.sum(axis=1);print(t.sort_values('t',ascending=False).head(60).to_string())
