"""Heatwaves, cold waves and extremes: airport records against the simulation. Waves: 3+ days in a row beyond the city's own 5% hottest days (or coldest nights) for that time of year, thresholds from the record.
usage: waves.py ROOT PREFIX"""
import sys,json,glob,numpy as np,pandas as pd
R,O=sys.argv[1:3];W={};[W.update(json.load(open(f))) for f in glob.glob(O+'.[0-9]')]
def clim(v,m,q):return np.array([np.nanquantile(v[m==i],q) if (m==i).sum() else np.nan for i in range(1,13)])
def waves(hot,m,ok):   # runs of 3+ days: number per year, average length, longest, share of hot days inside a wave
    run=0;L=[]
    for h in np.append(hot,False):
        if h:run+=1
        else:
            if run:L.append(run)
            run=0
    L=np.array(L or [0]);y=ok.sum()/365.25;w=L[L>=3];return [len(w)/y,w.mean() if len(w) else 0,(L>=5).sum()/y*10,w.sum()/max(1,L.sum())]
def stats(hi,lo,m,th,tc,ym,years):
    ok=np.isfinite(hi);s=waves(hi>th[m-1],m,ok)+waves(lo<tc[m-1],m,ok);mean=lambda v:np.array([np.nanmean(v[m==i]) for i in range(1,13)])
    a=hi-mean(hi)[m-1];b=lo-mean(lo)[m-1];d=np.diff(hi);ym_=pd.Series((a+b)/2).groupby(ym).agg(['mean','count']);ym_=ym_[ym_['count']>=20]['mean']
    # extremes over the same number of years: typical hottest and coldest per 14-year block
    n=len(hi);B=[slice(i,i+years) for i in range(0,n-years+1,years)] if n>years*1.2 else [slice(0,n)]
    return s+[np.mean([np.nanmax(hi[q]) for q in B]),np.mean([np.nanmin(lo[q]) for q in B]),np.nanstd(a),np.nanstd(b),np.nanquantile(a,.99),np.nanquantile(b,.01),ym_.std(),np.nanmean(np.abs(d)>=8)*365]
N='heatwaves/yr,length,5+day per 10yr,share in waves,coldwaves/yr,length,5+day per 10yr,share in waves,hottest day,coldest night,sd max,sd min,p99 max anom,p01 min anom,month to month sd,jumps 8C+/yr'.split(',');A=[];B=[];K=[]
for c in W:
    z=np.load(f'{R}/data/w/{c}.npz');x=z['x'].astype(float);t=pd.date_range(str(z['start']),periods=len(x));hi,lo=x.max(1),x.min(1);m=t.month.to_numpy();cov=np.isfinite(hi).mean()
    if cov<.85: continue
    th,tc=clim(hi,m,.95),clim(lo,m,.05);y=len(hi);A.append(stats(hi,lo,m,th,tc,t.year*12+t.month,len(hi)))
    s=np.array(W[c]);gap=np.resize(~np.isfinite(hi),s.shape[1]);s[:,gap]=np.nan;ts=pd.date_range('2001-01-01',periods=s.shape[1]);B.append(stats(s[0],s[1],ts.month.to_numpy(),th,tc,ts.year*12+ts.month,y));K.append(c)
A,B=np.array(A),np.array(B);r=pd.DataFrame(dict(real=A.mean(0),made=B.mean(0),ratio=B.mean(0)/A.mean(0),typical_miss=np.median(abs(A-B),0)),index=[f'{i} {n}' for i,n in enumerate(N)]);print(len(K),'cities');print(r.round(3).to_string())
for c in('perth','melbourne','london','chicago','delhi','moscow','singapore','madrid'):
    if c in K:i=K.index(c);print(c,'real',A[i].round(1)[[0,2,4,6,8,9]],'made',B[i].round(1)[[0,2,4,6,8,9]])
np.savez(O+'.npz',A=A,B=B,K=K)
