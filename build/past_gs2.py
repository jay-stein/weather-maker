"""One series of highs and lows a place from GSOD, with each reading on its own day. The rules come from glag.py, which compared them with hourly reports.
A high reported as such in the Americas is filed a day late (the day ends at midnight in Greenwich). A low worked out from the reports, east of 95 E, is filed a day early."""
import json,os,pickle,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore')
S='/home/user/weather-maker';J=json.load(open('gsodids.json'));F=json.load(open('far.json'));FAR={}
for k,v in F.items():
    for x in v: J['far-'+x[0]]=[x[:3]];FAR['far-'+x[0]]=k
LON={c['key']:c['lon'] for c in json.load(open(S+'/data/cities.json'))['cities']}|{a[0]:a[5] for a in json.load(open(S+'/data/airports.json'))};N0=-15000;N=36000;out={}
for k,v in J.items():
    L=[]
    for i,_,_ in v:
        f=f'gs/{i}.npz'
        if not os.path.exists(f): continue
        z=np.load(f);R=z['R'].astype(float);d=z['d']-N0;a=np.full((2,N),np.nan);lon=LON[FAR.get(k,k)]
        for e in(0,1):
            star=R[:,3+e]==1;q=(R[:,1+e]<200)&((R[:,5]>=8)|~star);t=d.copy()
            if e==0 and lon<-34: t=np.where(star,t,t-1)
            if e==1 and lon>95: t=np.where(star,t+1,t)
            for s in(True,False): m=q&(star==s)&(t>=0)&(t<N);a[e,t[m]]=(R[m,1+e]-32)/1.8   # a reported extreme beats one worked out from the reports
        L.append(a)
    if not L: continue
    L.sort(key=lambda a:-np.isfinite(a).all(0).sum());a=L[0]
    for b in L[1:]: m=~np.isfinite(a).all(0)&np.isfinite(b).all(0);a[:,m]=b[:,m]
    ix=pd.to_datetime(np.arange(N0,N0+N),unit='D')
    for e in(0,1):
        p=pd.Series(a[e],ix);g=p.groupby(ix.month);med=g.transform('median');iq=(g.transform('quantile',.75)-g.transform('quantile',.25))/1.35;near=p.rolling(5,center=True,min_periods=2).median()
        p[((p-med).abs()>7*iq.clip(lower=1))|(((p-near).abs()>5*iq.clip(lower=1))&((p-med).abs()>3.5*iq.clip(lower=1)))]=np.nan;a[e]=p
    for e,g in((0,1),(1,-1)):   # a lone spike far past every other reading is an error
        v=g*a[e];top=np.sort(v[np.isfinite(v)])[-4] if np.isfinite(v).sum()>9 else np.inf
        for t in np.flatnonzero(np.nan_to_num(v,nan=-999)>top+5):
            if v[t]-np.nanmax([-999,v[t-1],v[min(t+1,N-1)]])>7: a[e,t]=np.nan
    a[:,~(a[0]>=a[1])]=np.nan;ok=np.flatnonzero(np.isfinite(a).all(0))
    if len(ok)<700: continue
    a=np.vstack([a,np.full((2,N),np.nan)])[:,ok[0]:ok[-1]+1];out[k]=(N0+int(ok[0]),a.astype('float32'))
pickle.dump(out,open('gs2.pkl','wb'),protocol=5);print(len(out))
