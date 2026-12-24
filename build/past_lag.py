import json,pickle,numpy as np,pandas as pd
S='/home/user/weather-maker';D=pickle.load(open('qc.pkl','rb'));P=json.load(open('pick0.json'));R=json.load(open(S+'/data/real.json'));B=(np.datetime64('2010-01-01')-np.datetime64('1970-01-01')).astype(int)
def al(x,d0):
    y=np.full(5479+20,np.nan);a=B-10;i=d0-a;s=max(0,i);e=min(len(y),i+len(x))
    if e>s:y[s:e]=x[s-i:e-i]
    return y
rows=[]
for k in R:
    if k not in P: continue
    v=np.fromfile(f'{S}/data/real/{k}.bin','<i2').reshape(4,-1).astype(float);v[v==-9999]=np.nan;hi,lo=v[0]/10,v[1]/10
    for s,km,_,_ in P[k][:4]:
        if s not in D or km>30: continue
        d0,a=D[s];r={'p':k,'s':s,'km':km}
        for n,t,x in(('hi',np.diff(hi),np.diff(al(a[0],d0))),('lo',np.diff(lo),np.diff(al(a[1],d0))),('rain',None,None)):
            if n=='rain':
                q=hi-lo;q=-(q-pd.Series(q).rolling(31,center=True,min_periods=10).mean().to_numpy());y=al(a[2],d0);y=np.where(np.isfinite(y),y>=1,np.nan);t,x=q,y
            c=[]
            for L in(-1,0,1):
                z=x[10+L:10+L+len(t)];o=np.isfinite(z)&np.isfinite(t);c.append(round(np.corrcoef(z[o],t[o])[0,1],2) if o.sum()>500 else np.nan)
            r[n]=c
        rows.append(r)
F=pd.DataFrame(rows);F['c']=F.s.str[:3]
for c,g in F.groupby('c'):
    print(c,len(g),*[ (n,np.round(np.nanmean(np.array(g[n].tolist()),0),2).tolist()) for n in('hi','lo','rain')])
