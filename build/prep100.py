"""Measure each city's 100 numbers and build the shared library of day patterns.
usage: prep100.py ROOT OUT [odd]   ('odd': numbers and library from odd years only, for testing)"""
import sys,json,warnings,numpy as np,pandas as pd;warnings.filterwarnings("ignore")
R,OUT=sys.argv[1:3];ODD=len(sys.argv)>3
HELD=['sydney','london','newyork','moscow'];LIBYEARS=5
S=pd.read_csv(R+'/code/stations.csv',dtype={'usaf':str,'wban':str}).set_index('key')
ML=np.array([31,28.25,31,30,31,30,31,31,30,31,30,31]);MID=np.cumsum(ML)-ML/2
def weights(doy):
    """12 weights per day: linear interpolation between mid-months."""
    d=np.asarray(doy,float)-.5;W=np.zeros((len(d),12));j=np.searchsorted(MID,d)-1;lo=j%12;hi=(j+1)%12
    a=MID[lo]-np.where(j<0,365.25,0);b=MID[hi]+np.where(j>=11,365.25,0);f=(d-a)/(b-a)
    W[np.arange(len(d)),lo]=1-f;W[np.arange(len(d)),hi]+=f;return W
def month_of(doy): return np.minimum(np.searchsorted(np.cumsum(ML),np.asarray(doy)-.5),11)
A=np.array([weights(np.arange(1,366))[month_of(np.arange(1,366))==m].mean(0) for m in range(12)]);AI=np.linalg.inv(A)
def load(k):
    z=np.load(f'{R}/data/w/{k}.npz');x=z['x'].astype(float);d=pd.date_range(str(z['start']),periods=len(x))
    noon=12+S.tz[k]-S.lon[k]/15; sh=int(round((noon-12)*2))      # half-hours the clock runs behind the sun
    f=np.roll(x.ravel(),-sh)
    if sh>0:f[-sh:]=np.nan
    elif sh<0:f[:-sh]=np.nan
    y=f.reshape(-1,48);y[~np.isfinite(y).all(1)]=np.nan
    return y,d,noon,sh
BADYEARS={'bengaluru':[2010,2014,2015,2016]}      # years when the station's readings sit degrees away from its neighbours in time
def skew(v): v=v[np.isfinite(v)];v=v-v.mean();return (v**3).mean()/(v**2).mean()**1.5
def daylight(lat,doy):
    dec=np.radians(-23.44)*np.cos(2*np.pi*(doy+10)/365.25);c=-np.tan(np.radians(lat))*np.tan(dec);return 24/np.pi*np.arccos(np.clip(c,-1,1))
def numbers(x,d,k):
    m=d.month.to_numpy()-1;W=weights(d.dayofyear.to_numpy());mx,mn,me=x.max(1),x.min(1),x.mean(1)
    M=lambda v,f=np.nanmean:np.array([f(v[m==i]) for i in range(12)])
    c=lambda v:v-W@(AI@M(v))
    ax,an,am=c(mx),c(mn),c(me);p=np.r_[np.nan,am[:-1]];q=np.r_[np.nan,ax[:-1]]
    lag=np.array([np.ma.corrcoef(np.ma.masked_invalid(am[m==i]),np.ma.masked_invalid(p[m==i]))[0,1] for i in range(12)])
    yr=pd.Series(am).groupby(d.year);ym=yr.mean()[yr.count()>300]
    t=np.arange(len(ym));sd=(ym-np.polyval(np.polyfit(t,ym,1),t)).std(ddof=2) if len(ym)>5 else .3
    prof=np.nanmean(x,0);pk=np.argmax(prof);pk=(pk+0.5*(prof[pk-1]-prof[(pk+1)%48])/(prof[pk-1]-2*prof[pk]+prof[(pk+1)%48]))/2
    lag=np.clip(lag,.1,.9);return dict(max=M(mx),min=M(mn),sdmax=M(ax,np.nanstd),sdmin=M(an,np.nanstd),skmax=M(ax,skew),skmin=M(an,skew),lag=lag,drop=M(ax-q,skew),
        lat=S.lat[k],peak=pk,yearsd=sd)
from scipy.optimize import minimize
import normals as NM
RAIN=json.load(open(R+'/build/rain.json'));RAIN.update(NM.RAIN);SUN=NM.SUN;POWER=1.0   # POWER: cloud power for the few cities with no published sunshine
BUMP=np.maximum(0,np.cos((np.arange(48)/2+.25-14.5)/24*2*np.pi));BUMP/=BUMP.max()
def extras(k,d,sh,x):
    """Humidity, wind, cloud and rain on the same sun-time days, in eight 3-hour blocks, and how wet each day ranks in its month."""
    z=np.load(f'{R}/data/e/{k}.npz');o={};m=d.month.to_numpy()-1
    for v in('dew','wind','cloud','rain'):
        f=np.roll(z[v].astype(float).ravel(),-sh)
        if sh>0:f[-sh:]=np.nan
        elif sh<0:f[:-sh]=np.nan
        o[v]=f.reshape(-1,48)
        if v!='rain': o[v][np.isnan(o[v]).sum(1)>12]=np.nan
    b={v:np.nanmean(o[v].reshape(-1,8,6),2) for v in o};b['rain']=np.nan_to_num(b['rain']);b['cloud']=np.nan_to_num(b['cloud'],nan=.5)
    tot=np.nansum(o['rain'],1);dep=np.nanmean(x-o['dew'],1);dep=np.where(np.isfinite(dep),dep,np.nanmean(dep))
    score=np.where(tot>1.2,20+tot,b['cloud'].mean(1)*6-dep*.2);rank=np.zeros(len(d))
    ok=np.isfinite(x).all(1)
    for i in range(12):
        q=(m==i);src=np.sort(score[q&ok]) if (q&ok).any() else np.sort(score[q]);rank[q]=np.searchsorted(src,score[q],side='right')/len(src)
    return o,b,rank,m
def windshape(v):
    """Weibull shape of wind relative to its usual speed; light winds (often reported as calm) count by number only."""
    v=v[np.isfinite(v)];e=np.r_[.45,np.arange(.55,6,.1)];c=np.histogram(v[v>=.45],e)[0].astype(float);n0=(v<.45).sum()
    def L(q):
        k,a=np.exp(q);F=1-np.exp(-(e/a)**k);return -(n0*np.log(F[0]+1e-12)+(c*np.log(np.maximum(np.diff(F),1e-12))).sum())/len(v)
    return np.exp(minimize(L,[.5,.1],method='Nelder-Mead').x[0])
def extra_numbers(k,o,b,m,d):
    day=np.nanmean(o['dew'],1);M=lambda v:np.array([np.nanmean(v[m==i]) for i in range(12)])
    W=np.array([np.nanmean(o['wind'][m==i],0) for i in range(12)]);A=np.column_stack([1-BUMP,BUMP]);w=np.linalg.lstsq(A,W.T,rcond=None)[0]
    r=dict(dew=M(day),sddew=np.array([np.nanstd(day[m==i]) for i in range(12)]),windlow=w[0],windhigh=w[1],windk=np.array([windshape((o['wind'][m==i]/np.maximum(.2,W[i])).ravel()) for i in range(12)]),rain=np.array(RAIN[k]['mm'],float),wet=np.array(RAIN[k]['wet'],float))
    dl=daylight(S.lat[k],d.dayofyear.to_numpy());h=(np.arange(48)+.5)/2;up=(abs(h[None]-12)<dl[:,None]/2);c=np.nan_to_num(o['cloud'],nan=.5);lo,hi=.1,8
    for _ in range(40):
        g=(lo+hi)/2;hrs=SUN.get(k,0) and 365.25*((1-c**g)*up).sum(1).mean()/2;lo,hi=(g,hi) if hrs<SUN.get(k,0) else (lo,g)
    if k not in SUN: g=POWER
    r['sun']=np.array([100*((1-c**g)*up)[m==i].sum()/max(1,up[m==i].sum()) for i in range(12)]);r['sun']=np.clip(r['sun'],5,97);return r
ext=[];cities={};lib=[];mets=[];states=[];off=0;metaL=[]
for k in S.index:
    x,d,noon,sh=load(k)
    x[np.isin(d.year,BADYEARS.get(k,[]))]=np.nan
    if ODD: x[d.year%2==0]=np.nan
    N=numbers(x,d,k);N['noon']=noon
    E=extras(k,d,sh,x)
    if S.page[k]==1: N.update(extra_numbers(k,E[0],E[1],E[3],d))
    cities[k]={a:(np.round(b,3).tolist() if hasattr(b,'tolist') else round(float(b),3)) for a,b in N.items()}
    if k in HELD or S.lib[k]==0: 
        pass
        continue
    m=d.month.to_numpy()-1;W=weights(d.dayofyear.to_numpy())
    mu=np.array([np.nanmean(x[m==i],0) for i in range(12)]);an=x-W@(AI@mu)
    sd=np.array([np.nanstd(an[m==i],0) for i in range(12)]);z=an/(W@sd)
    ok=np.isfinite(z).all(1);yc=pd.Series(ok).groupby(d.year).sum().sort_values(ascending=False,kind='stable')
    ys=set(yc.index[:LIBYEARS]);ok&=np.isin(d.year,list(ys))
    st=np.column_stack([z[:,47],z[:,36:].mean(1),z[:,24:34].mean(1),z[:,:12].mean(1),pd.Series(z.mean(1)).shift(1),pd.Series(z.mean(1)).rolling(7,min_periods=4).mean()])
    st=np.vstack([np.full(6,np.nan),st[:-1]]);ok&=np.isfinite(st).all(1);o,b,rank,_=E;ok&=np.isfinite(b['dew']).all(1)&np.isfinite(b['wind']).all(1);i=np.flatnonzero(ok)
    dm=np.array([np.nanmean(b['dew'][m==j]) for j in range(12)]);ds=np.array([np.nanstd(b['dew'][m==j].mean(1)) for j in range(12)]);wm=np.array([np.nanmean(b['wind'][m==j],0) for j in range(12)])
    u8=lambda v,f:np.clip(np.round(v*f),0,255).astype('uint8');pr=np.r_[rank[0],rank[:-1]]
    ext.append(np.column_stack([u8(rank[i],255),u8(pr[i],255),np.clip(np.round((b['dew'][i]-dm[m[i],None])/ds[m[i],None]*25),-127,127).astype('int8').view('uint8'),u8(b['wind'][i]/wm[m[i]],50),u8(b['cloud'][i],250),u8(np.sqrt(b['rain'][i]),80)]))
    rng=(N['max']-N['min'])[:,None];p=(mu-N['min'][:,None])/rng;w=np.clip(p,0,1)
    q=sd/(w*N['sdmax'][:,None]+(1-w)*N['sdmin'][:,None])
    metaL.append(dict(key=k,start=off,n=len(i),profile=p.round(4).tolist(),scale=q.round(4).tolist()))
    lib.append(np.clip(np.round(z[i]*20),-127,127).astype('int8'));states.append(np.clip(np.round(st[i]*20),-127,127).astype('int8'));mets.append(d.dayofyear.to_numpy()[i]);off+=len(i)
L=np.vstack(lib);Z=np.vstack(states);D=np.concatenate(mets).astype('<i2')
open(OUT+'/library.bin','wb').write(D.tobytes()+Z.tobytes()+L.tobytes())
open(OUT+'/weather.bin','wb').write(np.vstack(ext).tobytes());assert len(np.vstack(ext))==off
json.dump(dict(days=int(off),cities=metaL),open(OUT+'/library.json','w'),separators=(',',':'))
json.dump(cities,open(OUT+'/numbers.json','w'),separators=(',',':'))
print(len(metaL),'cities',off,'days',(L.nbytes+Z.nbytes+D.nbytes)/1e6,'MB; clipped',(abs(L.astype(int))==127).mean())
