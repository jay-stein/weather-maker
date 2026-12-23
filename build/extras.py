"""Humidity, wind, cloud and rain from the same airport reports as the temperature, on the same half-hour grid."""
import sys,gzip,glob,re,numpy as np,pandas as pd
from concurrent.futures import ProcessPoolExecutor
R=sys.argv[1];S=pd.read_csv(R+'/code/stations.csv',dtype={'usaf':str,'wban':str}).set_index('key')
def wet(c,auto):   # present-weather code -> rough intensity
    if auto and 40<=c<50: return (1,1,3,.4,1,3,1,1,1,1)[c-40] if c!=43 else .4
    if 50<=c<60: return .4 if c%10<4 else .8
    if 60<=c<70: return (1,1,3,3,6,6,1,3,1,2)[c-60]
    if 70<=c<80: return (.7,.7,1.5,1.5,3,3,.2,.5,.2,.5)[c-70]
    if 80<=c<90: return (1.5,4,8,1.5,3,1,2.5,1.5,3,2)[c-80]
    if 90<=c<100: return (3,2,5,2,3,4,4,8,2,8)[c-90]
    return 0
ga=re.compile(r'GA[1-6](\d\d)');gf=re.compile(r'GF1(\d\d)');gd=re.compile(r'GD[1-6](\d)');mw=re.compile(r'MW[1-7](\d\d)');aw=re.compile(r'A[W][1-4](\d\d)')
def f(k):
    w=np.load(f'{R}/data/w/{k}.npz');n=len(w['x']);t0=np.datetime64(str(w['start']));N=n*48
    keep={v:[] for v in('dew','wind','cloud','rain')}
    for p in sorted(glob.glob(f'{R}/raw/w/{k}-*.gz')):
        for l in gzip.open(p,'rt',errors='replace'):
            t=l[15:27];a=l[105:];i=a.find('REM');a=a if i<0 else a[:i]
            if l[93:98]!='+9999' and l[98] not in '37': keep['dew'].append((t,int(l[93:98])/10))
            if l[65:69]!='9999' and l[69] not in '37': keep['wind'].append((t,int(l[65:69])/10))
            c=gd.findall(a) if 'GD1' in a else [];c=[int(x) for x in c if x<'5']
            if c: o=(0,1.5,3.5,6,8)[max(c)]
            else:
                m=gf.search(a);o=int(m[1]) if m else 99
                if o==9: o=8
                if o>9: g=[int(x) for x in ga.findall(a) if x<'10'];o=min(max(g),8) if g else (.5 if l[41:46]!='FM-12' else None)
            if o is not None: keep['cloud'].append((t,o/8))
            r=max([wet(int(x),0) for x in mw.findall(a)]+[wet(int(x),1) for x in aw.findall(a)]+[0]);keep['rain'].append((t,r))
    out={}
    for v,q in keep.items():
        d=pd.DataFrame(q,columns=['t','v']);t=pd.to_datetime(d.t,format='%Y%m%d%H%M')+pd.Timedelta(hours=float(S.tz[k]))
        i=np.round((t.to_numpy()-t0)/np.timedelta64(30,'m')).astype(int);ok=(i>=0)&(i<N);g=d.v[ok].groupby(i[ok]);g=g.max() if v=='rain' else g.mean()
        x=np.full(N,np.nan);x[g.index]=g
        s=pd.Series(x);x=(s.interpolate(limit=7,limit_area='inside') if v!='rain' else s.ffill(limit=5)).to_numpy()
        out[v]=x.reshape(n,48).astype('float32')
    out['dew'][out['dew']>w['x']+.5]=w['x'][out['dew']>w['x']+.5]
    np.savez_compressed(f'{R}/data/e/{k}.npz',**out)
    return k,{v:round(float(np.isfinite(x).all(1).mean()),2) for v,x in out.items()},{v:round(float(np.nanmean(x)),2) for v,x in out.items()},'wet days/yr %.0f'%(365*np.nanmean(np.nansum(out['rain'],1)>1.5))
if __name__=='__main__':
    with ProcessPoolExecutor(4) as p:
        for r in p.map(f,sys.argv[2:] or sorted(S.index)): print(*r)
