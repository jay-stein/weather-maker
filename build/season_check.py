"""How well did December forecasts from CFSv2 do in 2019 to 2026, at real weather stations? usage: seas_check.py SITE SEAS"""
import sys,json,glob,os,numpy as np,warnings;warnings.filterwarnings('ignore')
S,D=sys.argv[1:3];YR=range(2019,2027);C=[np.load(f'{D}/c{y-1}.npz') for y in YR];lat,lon=C[0]['lat'],C[0]['lon']
st={l[:11]:(float(l[12:20]),float(l[21:30])) for l in open('raw/g/ghcnd-stations.txt')}
ob={}
for i,y in enumerate(YR):
    for l in open(f'{D}/g{y}.txt'):
        a,m,e,n,s=l.split()
        if int(m)<9: ob.setdefault(a,np.full((4,8,9),np.nan))[int(e),i,int(m)]=float(s)/int(n)
def full(z): return np.isfinite(z).sum(0).min()>=7
T,P={},{}
for a,z in ob.items():
    if a not in st: continue
    t=(z[0]+z[1])/2;t=t if full(t) else z[3]
    if full(t): T[a]=t
    if full(z[2]): P[a]=z[2]
def pick(d):   # one station for each 2.5 degree box, the fullest, so crowded countries do not count more
    b={}
    for a,z in d.items(): k=(int(st[a][0]//2.5),int(st[a][1]//2.5));n=np.isfinite(z).sum();b.setdefault(k,[]).append((n,a))
    return [max(v)[1] for v in b.values()]
def cell(f,a): return f[...,abs(lat-st[a][0]).argmin(),abs((lon-st[a][1]+180)%360-180).argmin()]
F=np.stack([c['t'] for c in C]);R=np.stack([c['p'] for c in C])
box=lambda la,lo:F[:,:,(abs(lat)<=la)][...,(lon>=lo[0])&(lon<=lo[1])].mean((2,3))
N=box(5,(190,240))-box(20,(0,360));N-=N.mean(0);0 and print('Nino index in the forecasts',np.round(N[:,[0,4,8]],1).tolist())
loo=lambda z:np.stack([z[i]-np.nanmean(np.delete(z,i,0),0) for i in range(8)])

# the page's own El Nino links, from the nearest of its places, driven by the El Nino these forecasts expected
from concurrent.futures import ThreadPoolExecutor
from math import radians
W=[(k,json.load(open(k))) for k in glob.glob(f'{S}/data/air/*.json')+glob.glob(f'{S}/data/cities/*.json')]
W=[(c['lat'],c['lon'],c['cycles']['nino']) for k,c in W if c.get('cycles') and c['cycles'].get('nino') and 'lat' in c];print(len(W),'places')
wla,wlo=np.array([w[0] for w in W]),np.array([w[1] for w in W])
def push(a,q):
    d=np.hypot(wla-st[a][0],((wlo-st[a][1]+180)%360-180)*np.cos(radians(st[a][0])));i=d.argmin()
    if d[i]>1.5: return None
    n=W[i][2];return (np.array(n['max'])+np.array(n['min']))[:9]/2 if q=='t' else np.array(n['rain'])[:9]
WT=[{'Jan-Mar':.65,'Apr-Jun':.5,'Jul-Sep':.35},{'Jan-Mar':.25,'Apr-Jun':.5,'Jul-Sep':.3}]   # how much of each forecast to believe: tropics, elsewhere

from math import erf
Phi=np.vectorize(lambda z:.5*(1+erf(z/2**.5)))

import pandas as pd
def season(d,G,q):
    """One row for each place, season and year: the lean the report would give, and what happened, both against the other years. The usual spread is steadied by mixing in that of places at like latitudes."""
    out=[];
    for a in pick(d):
        p=push(a,q)
        if p is None: continue
        o=d[a];g=cell(G,a);L=abs(st[a][0]);e=max(0,min(1,(L-20)/7));u=loo(N/1.086)*p;x=loo(g)
        for s,mm in (('Jan-Mar',slice(0,3)),('Apr-Jun',slice(3,6))):
            usual=np.nanmean(o,0)[mm]
            if q=='t': W0=WT[0][s]*(1-e)+WT[1][s]*e;f=(W0*x+(1-W0)*u)[:,mm].mean(1);y=o[:,mm].mean(1)
            else:
                if not usual.sum()>1: continue   # mm a day, added over three months
                f=(u[:,mm]*usual).sum(1)/usual.sum();y=o[:,mm].sum(1)/usual.sum()
            ok=np.isfinite(y)
            if ok.sum()<6: continue
            for i in np.flatnonzero(ok):
                r=np.delete(np.where(ok,y,np.nan),i);r=r[np.isfinite(r)];out.append((a,s,L,f[i],y[i]-(r.mean() if q=='t' else np.median(r)),r.std(ddof=1),i+2019))
    z=pd.DataFrame(out,columns='a s L f o sd y'.split());b=(z.L//10).astype(int);z['sd']=np.sqrt((z.sd**2+(z.sd**2).groupby([z.s,b]).transform('mean'))/2);return z
if __name__=='__main__':
    for q,d,G in(('temperature',T,F),('rain',P,R)):
        z=season(d,G,q[0])
        for s,k in z.groupby('s'):
            for nm,m in(('tropics',k.L<23.5),('elsewhere',k.L>=23.5)):
                v=k[m]
                for how in ((1,.5) if q=="temperature" else (1,)):
                    p=Phi(how*v.f/v.sd);c=np.maximum(p,1-p);hit=(p>=.5)==(v.o>0);b=pd.cut(c,[.5,.55,.6,.7,.8,1.01],include_lowest=True)
                    print(q,s,nm,len(v),'lean x',how,'slope',round((v.f*v.o).sum()/(v.f**2).sum(),2),'corr',round(np.corrcoef(v.f,v.o)[0,1],2),'claimed/came/n',[(round(c[b==i].mean(),2),round(hit[b==i].mean(),2),int((b==i).sum())) for i in b.categories if (b==i).sum()>20])
                w=v[v.y==2024];print('   after the 2023-24 El Nino: right way',((w.f>0)==(w.o>0))[abs(w.f)>.3*w.sd].mean(),(abs(w.f)>.3*w.sd).sum(),'by year corr',{int(y):round(np.corrcoef(x.f,x.o)[0,1],2) for y,x in v.groupby('y')})
