"""Does the European Centre's SEAS5 beat NOAA's CFSv2, and does a blend beat both? One season, against real station records.
usage: seas5_check.py SITE SEAS5DIR CFSDIR OBS [FIRSTMONTH SHIFT5 SHIFTC]   SEAS5DIR from seas5_runs.py, CFSDIR from cfs_get.py, OBS from season_obs.py.
FIRSTMONTH is the first month of the season (0 is January). SHIFT5 and SHIFTC are 1 when those runs start in the year before the season, as they do for January to March, and 0 when not."""
import sys,json,glob,os,numpy as np,warnings;warnings.filterwarnings('ignore')
from math import erf
S,E,D,O=sys.argv[1:5];FM,S5,SC=map(int,sys.argv[5:8]) if len(sys.argv)>5 else (0,1,1);rng=np.random.default_rng(1);Y=np.arange(1982,2027)
Z=np.load(O);ID={k:i for i,k in enumerate(Z['id'])};places=json.load(open(S+'/data/past.json'))['places']
W={}
for f in glob.glob(S+'/data/air/*.json')+glob.glob(S+'/data/city/*.json'):
    c=json.load(open(f));W[os.path.basename(f)[:-5]]=(c['lat'],c['lon'],c.get('country',''),((np.array(c['cycles']['nino']['max'])+np.array(c['cycles']['nino']['min']))/2)[FM:FM+3].mean() if c.get('cycles') and c['cycles'].get('nino') else 0,np.array(c['cycles']['nino']['rain'])[FM:FM+3].mean() if c.get('cycles') and c['cycles'].get('nino') else 0)
C={c['key']:c.get('country') for c in json.load(open(S+'/data/cities.json'))['cities']};C.update({a[0]:a[3] for a in json.load(open(S+'/data/airports.json'))})
ec=[np.load(f'{E}/e{y-S5}.npz') for y in Y];la,lo=ec[0]['lat'],ec[0]['lon'];ET=np.stack([e['t'].mean((0,1)) for e in ec]);EP=np.stack([e['p'].mean((0,1)) for e in ec]);SS=np.stack([e['sst'].mean(0) for e in ec]);cw=np.cos(np.radians(la))[:,None]*np.ones(360)
def box(a,l0,l1):
    m=(abs(la)[:,None]<=a)&(((lo%360)>=l0)&((lo%360)<=l1))[None,:];return np.array([np.nansum((s*cw)[m])/np.sum(cw[m&np.isfinite(s)]) for s in SS])
NI=box(5,190,240)-box(20,0,360)
cf=[np.load(f'{D}/c{y-SC}.npz') for y in range(2019,2027)];cla,clo=cf[0]['lat'],cf[0]['lon'];CT=np.stack([c['t'][:3].mean(0) for c in cf]);CP=np.stack([c['p'][:3].mean(0) for c in cf])
def at(F,a,b,y,x):   # between the four nearest cells
    i=np.argsort(abs(a-y))[:2];d=(b-x+180)%360-180;j=np.argsort(abs(d))[:2];wi=1/np.maximum(abs(a[i]-y),1e-3);wj=1/np.maximum(abs(d[j]),1e-3);wi/=wi.sum();wj/=wj.sum();return sum(F[:,i[p],j[q]]*wi[p]*wj[q] for p in(0,1) for q in(0,1))
best={}
for k,L in places.items():
    if k not in W: continue
    for s,km in L[:2]:
        if km>40 or s not in ID: continue
        n=np.isfinite(Z['T'][ID[s]][1:]).all(1).sum();b=(int(W[k][0]//2.5),int(W[k][1]//2.5));
        if n>best.get(b,(0,))[0]: best[b]=(n,k,s)
P=[(k,s)+W[k]+(C.get(k),) for n,k,s in best.values()]
Phi=np.vectorize(lambda z:.5*(1+erf(z/2**.5)))
def line(v,ok):   # each year against the straight line through the others
    out=np.full(len(v),np.nan);sd=np.full(len(v),np.nan);t=Y[:len(v)]*1.
    for i in np.flatnonzero(ok):
        m=ok.copy();m[i]=0;p=np.polyfit(t[m],v[m],1);out[i]=v[i]-np.polyval(p,t[i]);sd[i]=(v[m]-np.polyval(p,t[m])).std(ddof=2)
    return out,sd
def loo(v,ok,mid=np.mean):
    out=np.full(len(v),np.nan);sd=out.copy()
    for i in np.flatnonzero(ok): m=ok.copy();m[i]=0;out[i]=v[i]-mid(v[m]);sd[i]=v[m].std(ddof=1)
    return out,sd
def score(name,f,o,sd,yr):
    g=np.isfinite(f)&np.isfinite(o);f,o,sd,yr=f[g],o[g],sd[g],yr[g];U=np.unique(yr)
    def one(w): return (w*f*o).sum()/np.sqrt((w*f*f).sum()*(w*o*o).sum()),(w*f*o).sum()/(w*f*f).sum(),(w*((f>0)==(o>0))).sum()/w.sum()
    r,k,h=one(np.ones(len(f)));bs=[]
    for _ in range(200): c=np.bincount(np.searchsorted(U,rng.choice(U,len(U))),minlength=len(U));bs.append(one(c[np.searchsorted(U,yr)].astype(float)))
    lo_,hi_=np.percentile(bs,[10,90],0);ke=np.zeros(len(f))
    for y in U: m=yr!=y;ke[~m]=np.clip((f[m]*o[m]).sum()/(f[m]**2).sum(),0,1.2)   # how much to keep, learnt from the other years
    p=Phi(ke*f/sd);c=np.maximum(p,1-p);hit=(p>=.5)==(o>0);cc=' '.join(f'{c[q].mean():.2f}->{hit[q].mean():.2f} ({q.sum()})' for a,b in((.5,.55),(.55,.6),(.6,.7),(.7,.8),(.8,1.01)) if (q:=(c>=a)&(c<b)).sum()>20)
    print(f'  {name:26} r {r:.2f} [{lo_[0]:.2f},{hi_[0]:.2f}] keep {k:.2f} [{lo_[1]:.2f},{hi_[1]:.2f}] right {h:.0%} [{lo_[2]:.0%},{hi_[2]:.0%}] miss cut {1-np.sqrt(((o-ke*f)**2).mean()/(o**2).mean()):.1%} n {len(f)} | {cc}')
G=[('near equator',lambda p:abs(p[2])<23.5),('elsewhere',lambda p:abs(p[2])>=23.5),('Australia',lambda p:p[7]=='Australia')]
R={}
for q,F,H,u in(('T',ET,CT,5),('R',EP,CP,6)):
    long,short=[],[]
    for n,p in enumerate(P):
        z=Z[q][ID[p[1]]][1:];o=z.mean(1);ok=np.isfinite(o);x=at(F,la,lo,p[2],p[3]);c=at(H,cla,clo,p[2],p[3]);a=np.ones(45,bool)
        if q=='R':
            if ok.sum()<8 or np.nanmean(o)*90<30: continue
            o=np.cbrt(o);x=np.cbrt(np.maximum(x,0));c=np.cbrt(np.maximum(c*(86400 if c.max()<.01 else 1),0));x=x/x.mean()*np.nanmean(o);c=c/c.mean()*np.nanmean(o)
        if ok.sum()>=30:
            oo,sd=line(o,ok);fx,_=line(x,a);fu,_=line(NI*p[u]/1.086*(np.nanmean(o)/3 if q=='R' else 1),a);long+=[(n,Y[i],oo[i],sd[i],fx[i],fu[i],(fx[i]+fu[i])/2) for i in np.flatnonzero(ok)]
        o8,k8=o[-8:],ok[-8:]
        if k8.sum()>=7:
            oo,sd=loo(o8,k8);b=np.ones(8,bool);fx,_=loo(x[-8:],b);fc,_=loo(c,b);fu,_=loo(NI[-8:]*p[u]/1.086*(np.nanmean(o)/3 if q=='R' else 1),b);short+=[(n,2019+i,oo[i],sd[i],fc[i],fx[i],(fc[i]+fx[i])/2,(fc[i]+fx[i]+fu[i])/3,fu[i]) for i in np.flatnonzero(k8)]
    long,short=np.array(long),np.array(short);R[q]=(long,short)
    for nm,t in G:
        s=np.array([t(p) for p in P]);print('TEMPERATURE' if q=='T' else 'RAIN',nm)
        v=long[s[long[:,0].astype(int)]];print(' 1982-2026, against the trend')
        for j,l in((4,'Europe'),(5,'El Nino link'),(6,'both')): score(l,v[:,j],v[:,2],v[:,3],v[:,1])
        v=short[s[short[:,0].astype(int)]];print(' 2019-2026, each year against the other seven')
        for j,l in((4,'NOAA'),(5,'Europe'),(6,'NOAA+Europe'),(7,'NOAA+Europe+El Nino'),(8,'El Nino link')): score(l,v[:,j],v[:,2],v[:,3],v[:,1])
def beats(tag,v,o,yr,a,b,ka=1.,kb=1.):   # is the typical miss of b smaller than that of a? 80% range from redrawing whole years
    U=np.unique(yr);S2=lambda f:np.array([((o-f)[yr==y]**2).sum() for y in U]);A,B=S2(ka*a),S2(kb*b);d=lambda i:1-np.sqrt(B[i].sum()/A[i].sum());bs=[d(rng.integers(0,len(U),len(U))) for _ in range(2000)];print(f'  {tag}: miss smaller by {d(np.arange(len(U))):.1%} [{np.percentile(bs,10):.1%},{np.percentile(bs,90):.1%}], better in {np.mean(np.array(bs)>0):.0%} of redraws, {(B<A).sum()} of {len(U)} years')
print('HEAD TO HEAD')
for nm,t in G:
    s=np.array([t(p) for p in P]);k=1 if nm!='elsewhere' else .5;v=R['T'][1];v=v[s[v[:,0].astype(int)]];now=k*(.65*v[:,4]+.35*v[:,8]) if k==1 else k*(.25*v[:,4]+.75*v[:,8])
    for kb in((1,) if k==1 else (.4,.7,1)): beats(f'temperature {nm}, NOAA and link as now -> thirds x{kb}',v,v[:,2],v[:,1],now,v[:,7],1,kb)
    v=R['R'][0];v=v[s[v[:,0].astype(int)]]
    for kb in(1,1.3): beats(f'rain {nm}, 45 years, link -> link+Europe x{kb}',v,v[:,2],v[:,1],v[:,5],v[:,6],1,kb)
    v=R['R'][1];v=v[s[v[:,0].astype(int)]]
    for kb in(1,1.3): beats(f'rain {nm}, 8 years, link -> link+Europe x{kb}',v,v[:,2],v[:,1],v[:,8],(v[:,8]+v[:,5])/2,1,kb)
    v=R['T'][0];v=v[s[v[:,0].astype(int)]]
    for kb in(.7,1): beats(f'temperature {nm}, 45 years, link -> link+Europe x{kb}',v,v[:,2],v[:,1],v[:,5],v[:,6],1,kb)
# what the report's chart of past chances shows, saved for seas5_apply.py
def bins(f,v,e=(.5,.55,.6,.7,.8,1.01)):
    p=Phi(f/v[:,3]);c=np.maximum(p,1-p);h=(p>=.5)==(v[:,2]>0);return [[round(float(c[k].mean()),3),round(float(h[k].mean()),3),int(k.sum())] for a,b in zip(e,e[1:]) if (k:=(c>=a)&(c<b)).sum()>=30]
nr=np.array([abs(p[2])<23.5 for p in P]);f=S+'/data/season/meta.json'
if os.path.exists(f):
    m=json.load(open(f));v=R['T'][0];v=v[nr[v[:,0].astype(int)]];r=R['R'][0];a=nr[r[:,0].astype(int)];m['test'].update(near=bins(v[:,6],v),rainNear=bins(1.2*r[a][:,6],r[a]),rainFar=bins(r[~a][:,5],r[~a]),long=[1982,2026]);m['test'].pop('rain',None)
    json.dump(m,open(f,'w'),separators=(',',':'));print(m['test'])
