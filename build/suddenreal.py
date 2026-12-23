"""How suddenly recorded weather cools, month by month: levels that the sharpest 90-minute fall of a day, the drop in the maximum since yesterday, and the sharpest 90-minute rise, pass on a few days in a hundred.
Each month is read with its neighbours. usage: suddenreal.py ROOT OUT.json"""
import sys,os,json,numpy as np,pandas as pd
from concurrent.futures import ProcessPoolExecutor
R=sys.argv[1];C=[c['key'] for c in json.load(open(R+'/v6/site/data/cities.json'))['cities']];Q=(.90,.96,.985);D=(.92,.97,.99)
def grid(k):
    if os.path.exists(f'{R}/data/w/{k}.npz'): z=np.load(f'{R}/data/w/{k}.npz');s=str(z['start'])
    else: z=np.load(f'{R}/air/g/{k}.npz');s='2010-01-01'
    x=z['x'].astype(float);t=pd.Timestamp(s)+pd.to_timedelta(np.arange(len(x)),'D');return x,t.year.to_numpy(),t.month.to_numpy()-1
def falls(x):
    y=x.ravel();d=np.full(len(y),np.nan);d[3:]=y[:-3]-y[3:];d=d.reshape(-1,48);d[:,:15]=np.nan;ok=np.isfinite(x).mean(1)>.9;f=np.where(ok,np.nanmax(np.where(np.isfinite(d),d,-9),1),np.nan)   # falls that start after 6 am
    h=np.where(ok,np.nanmax(np.where(np.isfinite(x),x,-99),1),np.nan);g=np.r_[np.nan,h[:-1]-h[1:]];u=np.full(len(y),np.nan);u[3:]=y[3:]-y[:-3];u=u.reshape(-1,48);w=np.where(ok,np.nanmax(np.where(np.isfinite(u),u,-9),1),np.nan);return f,g,w
def levels(v,m,q):
    out=[]
    for i in range(12):
        w=v[np.isin(m,[(i-1)%12,i,(i+1)%12])&np.isfinite(v)]
        if len(w)<200: return None
        t=[max(.5,round(float(np.quantile(w,p)),2)) for p in q];out.append([t,[round(float((w>=a-.01).mean()),5) for a in t]])
    return out
def one(k):
    try:
        x,y,m=grid(k);f,g,w=falls(x);o={}
        for n,s in(('all',slice(None)),('odd',y%2==1),('even',y%2==0)): o[n]=[levels(f[s],m[s],Q),levels(g[s],m[s],D),levels(w[s],m[s],Q)]
        return k,o
    except Exception as e: return k,repr(e)
if __name__=='__main__':
    K=sorted(set(C)|{f[:-4] for f in os.listdir(R+'/air/g')})
    with ProcessPoolExecutor(4) as p: r=dict(p.map(one,K,chunksize=16))
    b={k:v for k,v in r.items() if isinstance(v,str)};json.dump({k:v for k,v in r.items() if k not in b},open(sys.argv[2],'w'));print(len(r),'places, failed',len(b),list(b.items())[:4],'too few',sum(1 for k,v in r.items() if k not in b and not v['all'][0]))
