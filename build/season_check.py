"""Do the season-ahead report's leans and chances come true? Tried on NOAA's CFSv2 forecasts started in one month of the last eight or so years, against real monthly averages from GHCN-Daily stations.
usage: season_check.py SITE FORECASTS MONTH OBSERVED   MONTH is when the forecasts started (12 for December). FORECASTS holds cYEAR.npz from cfs_get.py, OBSERVED holds gYEAR.txt from yearmonths.c.
For each of the next three seasons it finds the best share to give the forecast (trust) and how much of the whole lean to keep, then shows how often chances of each size came true."""
import sys,json,glob,os,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore')
from math import erf,radians
S,D,M0,O=sys.argv[1],sys.argv[2],int(sys.argv[3]),sys.argv[4];Y0=2019;SHIFT=M0//12
YR=[y for y in range(2019,2027) if os.path.exists(f'{D}/c{y-SHIFT}.npz')];C=[np.load(f'{D}/c{y-SHIFT}.npz') for y in YR];lat,lon=C[0]['lat'],C[0]['lon'];n=len(YR);NAME='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()
cal=[(M0+i)%12 for i in range(9)];slot=[[(y-Y0)*12+(M0%12)+i for i in range(9)] for y in YR]   # calendar month of each forecast month, and its place in the record
st={l[:11]:(float(l[12:20]),float(l[21:30])) for l in open(os.path.dirname(os.path.abspath(O))+'/raw/g/ghcnd-stations.txt')} if os.path.exists(os.path.dirname(os.path.abspath(O))+'/raw/g/ghcnd-stations.txt') else {l[:11]:(float(l[12:20]),float(l[21:30])) for l in open(O+'/ghcnd-stations.txt')}
ob={};last=0
for f in sorted(glob.glob(O+'/g20*.txt')):
    y=int(os.path.basename(f)[1:5]);
    for l in open(f):
        a,m,e,k,s=l.split()
        if int(k)>=20: ob.setdefault(a,np.full((4,120),np.nan))[int(e),(y-Y0)*12+int(m)]=float(s)/int(k)
def runs(z): z=z[np.array(slot)];return z if (np.isfinite(z).sum(0)>=min(6,n-1)).all() else None
T,P={},{}
for a,z in ob.items():
    if a not in st: continue
    for src,k,to in(((z[0]+z[1])/2,'t',T),(z[2],'r',P)):
        v=runs(src);
        if v is None and k=='t': v=runs(z[3])
        if v is not None: to[a]=v
def pick(d):   # one station for each 2.5 degree box, so crowded countries do not count more
    b={}
    for a,z in d.items(): b.setdefault((int(st[a][0]//2.5),int(st[a][1]//2.5)),[]).append((np.isfinite(z).sum(),a))
    return [max(v)[1] for v in b.values()]
F=np.stack([c['t'] for c in C]);box=lambda la,lo:F[:,:,(abs(lat)<=la)][...,(lon>=lo[0])&(lon<=lo[1])].mean((2,3));N=box(5,(190,240))-box(20,(0,360))
loo=lambda z:np.stack([z[i]-np.nanmean(np.delete(z,i,0),0) for i in range(n)])
W=[json.load(open(k)) for k in glob.glob(f'{S}/data/air/*.json')+glob.glob(f'{S}/data/city/*.json')];W=[c for c in W if c.get('cycles') and c['cycles'].get('nino')];wla,wlo=np.array([c['lat'] for c in W]),np.array([c['lon'] for c in W])
def push(a,q):   # the page's own link to El Nino, from the nearest of its places
    d=np.hypot(wla-st[a][0],((wlo-st[a][1]+180)%360-180)*np.cos(radians(st[a][0])));i=d.argmin()
    if d[i]>1.5: return None
    c=W[i]['cycles']['nino'];return ((np.array(c['max'])+np.array(c['min']))/2 if q=='t' else np.array(c['rain']))[cal]
def rows(d,q):
    out=[]
    for a in pick(d):
        p=push(a,q)
        if p is None: continue
        o,L=d[a],abs(st[a][0]);u=loo(N/1.086)*p;x=loo(F[...,abs(lat-st[a][0]).argmin(),abs((lon-st[a][1]+180)%360-180).argmin()])
        for b in range(3):
            mm=slice(b*3,b*3+3);usual=np.nanmean(o,0)[mm]
            if q=='r' and not usual.sum()>1: continue   # mm a day, added over three months
            f,g=(x[:,mm].mean(1),u[:,mm].mean(1)) if q=='t' else (np.zeros(n),(u[:,mm]*usual).sum(1)/usual.sum());y=o[:,mm].mean(1) if q=='t' else o[:,mm].sum(1)/usual.sum();ok=np.isfinite(y)
            if ok.sum()<6: continue
            for i in np.flatnonzero(ok):
                r=np.delete(y,i);r=r[np.isfinite(r)];out.append((b,L,f[i],g[i],y[i]-(r.mean() if q=='t' else np.median(r)),r.std(ddof=1),YR[i]))
    z=pd.DataFrame(out,columns='b L x u o sd y'.split());z['sd']=np.sqrt((z.sd**2+(z.sd**2).groupby([z.b,(z.L//10).astype(int)]).transform('mean'))/2);return z   # the usual spread is steadied by places at like latitudes
Phi=np.vectorize(lambda z:.5*(1+erf(z/2**.5)));rms=lambda v:round(float(np.sqrt((v**2).mean())),3)
def came(f,v):
    p=Phi((f/v.sd).to_numpy());c=np.maximum(p,1-p);hit=(p>=.5)==(v.o>0).to_numpy();e=[.5,.55,.6,.7,.8,1.01];return ' '.join(f'{c[k].mean():.2f}->{hit[k].mean():.2f} ({k.sum()})' for a,b in zip(e,e[1:]) if (k:=(c>=a)&(c<b)).sum()>20)
if __name__=='__main__':
    print(n,'years of forecasts started in month',M0,YR)
    for q,d in(('t',T),('r',P)):
        z=rows(d,q)
        for b in range(3):
            s='-'.join(NAME[cal[b*3+i]] for i in(0,2))
            for nm,m in(('near the equator',z.L<23.5),('elsewhere',z.L>=23.5)):
                v=z[m&(z.b==b)]
                if len(v)<50: continue
                if q=='r': print('rain       ',s,nm,'n',len(v),'slope',round((v.u*v.o).sum()/(v.u**2).sum(),2),'chance claimed->came',came(v.u,v));continue
                best=min(np.arange(0,1.01,.05),key=lambda w:min(((v.o-k*(w*v.x+(1-w)*v.u))**2).mean() for k in np.arange(0,1.01,.05)));f=best*v.x+(1-best)*v.u;keep=min(1,max(0,(f*v.o).sum()/(f**2).sum()))
                print('temperature',s,nm,'n',len(v),'| trust',round(best,2),'keep',round(keep,2),'| miss: nothing',rms(v.o),'with lean',rms(v.o-keep*f),'| claimed->came, all of the lean:',came(f,v),'| with keep:',came(keep*f,v))
