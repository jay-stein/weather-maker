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
N=box(5,(190,240))-box(20,(0,360));N-=N.mean(0);print('Nino index in the forecasts',np.round(N[:,[0,4,8]],1).tolist())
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
def fit(V,o): return np.linalg.lstsq(np.array([[(a*b).sum() for b in V] for a in V]),np.array([(a*o).sum() for a in V]),rcond=None)[0]
def table(name,d,G,q):
    X,U,O,L=[],[],[],[]
    for a in pick(d):
        p=push(a,q)
        if p is None: continue
        o=d[a];g=cell(G,a)
        if q=='r': m=np.nanmean(o,0);o=np.where(m>.5,o/m,np.nan);g=g/g.mean(0)
        X.append(loo(g));O.append(loo(o));U.append(loo(N/1.086)*p);L.append(st[a][0])
    X,U,O,L=map(np.array,(X,U,O,L));cap=2 if q=='r' else 20
    for reg,k in(('tropics',abs(L)<23.5),('elsewhere',abs(L)>=23.5),('everywhere',abs(L)<99)):
        for ld,m in(('Jan-Mar',slice(0,3)),('Apr-Jun',slice(3,6)),('Jul-Sep',slice(6,9))):
            e={n:[] for n in('nothing','page now','forecast','both','blend')};w=[]
            for i in range(8):
                j=np.delete(np.arange(8),i);f=lambda V,j:V[k][:,j][...,m].ravel();b,t=f(O,j),f(O,[i]);h,g=np.isfinite(b)&(abs(b)<cap),np.isfinite(t)&(abs(t)<cap)
                x,u=f(X,j)[h],f(U,j)[h];y,v=f(X,[i])[g],f(U,[i])[g];b,t=b[h],t[g]
                e['nothing'].append(t);e['blend'].append(t-(z0:=np.where(abs(L[k])<23.5,WT[0][ld],WT[1][ld])[:,None]*np.ones(3)).ravel()[g]*y-(1-z0.ravel()[g])*v);e['page now'].append(t-v);c=fit([x],b);e['forecast'].append(t-c[0]*y);c=fit([x,u],b);w.append(c);e['both'].append(t-c[0]*y-c[1]*v)
            r={n:np.sqrt((np.concatenate(z)**2).mean()) for n,z in e.items()};z=sum((a**2).mean()<(b**2).mean() for a,b in zip(e['blend'],e['page now']))
            print(f'{name:12}{reg:11}{ld} boxes {k.sum():4} rms',' '.join(f'{n} {v:.3f}' for n,v in r.items()),f'blend beats page {z}/8 weights',np.mean(w,0).round(2),'range',np.min(w,0).round(2),np.max(w,0).round(2))
table('temperature',T,F,'t');table('rain',P,R,'r')
