"""Climate profiles for airports worldwide. usage: airports.py ROOT [n]
For each airport in air/cand.pkl: download 2010-2024 ISD reports, grid them exactly as world.py and extras.py do, measure its numbers
from all years and from odd and even years apart (for testing), save air/n/ICAO.json and the grids in air/g/ICAO.npz. Safe to restart."""
import sys,os,json,subprocess,shutil,warnings,numpy as np,pandas as pd,time;warnings.filterwarnings('ignore')
from concurrent.futures import ProcessPoolExecutor,as_completed
from zoneinfo import ZoneInfo
import datetime as dt
R=os.path.abspath(sys.argv[1]);sys.path.insert(0,R+'/pkg');import tempsim as T
sys.argv=['prep100.py',R,'/tmp'];src=open(R+'/code/prep100.py').read();exec(src[:src.index('ext=[];cities={}')])     # numbers(), extra_numbers() and friends
C=pd.read_pickle(R+'/air/cand.pkl').set_index('ICAO');Y=range(2010,2025);T0=np.datetime64('2010-01-01');NDAY=5479;N=NDAY*48
def offset(z):   # standard time, hours ahead of UTC
    q=ZoneInfo(z);return min(dt.datetime(2024,m,15,12,tzinfo=q).utcoffset().total_seconds() for m in(1,7))/3600
def fold(v,sh):
    f=np.roll(v.astype(float).ravel(),-sh)
    if sh>0:f[-sh:]=np.nan
    elif sh<0:f[:-sh]=np.nan
    return f.reshape(-1,48)
def grids(q,tz):
    t=q['t'].astype('int64').astype('timedelta64[m]')+np.datetime64('1970-01-01T00:00')+np.timedelta64(int(round(tz*60)),'m')
    ok=np.isfinite(q['x']);d=pd.DataFrame(dict(t=pd.to_datetime(t[ok]).as_unit('ns'),syn=q['s'][ok]>0,T=q['x'][ok].round(1)))
    d['r']=(d.t+pd.Timedelta('15min')).dt.floor('30min');d['gap']=(d.t-d.r).abs();d=d.sort_values(['r','syn','gap'],ascending=[True,False,True]).drop_duplicates('r')
    x=d.set_index('r')['T'].sort_index()['2010-01-01':'2024-12-31 23:30'].astype(float);med=x.rolling(5,center=True,min_periods=3).median();x=x[~((x-med).abs()>8)]
    days=T.to_days(x).reindex(pd.date_range('2010-01-01',periods=NDAY));X=days.to_numpy().astype('float32')
    i=np.round((t-T0.astype('datetime64[m]'))/np.timedelta64(30,'m')).astype(int);o={}
    for v in('dew','wind','cloud','rain'):
        k=np.isfinite(q[v])&(i>=0)&(i<N);g=pd.Series(q[v][k].astype(float)).groupby(i[k]);g=g.max() if v=='rain' else g.mean();z=np.full(N,np.nan);z[g.index]=g;s=pd.Series(z)
        o[v]=(s.interpolate(limit=7,limit_area='inside') if v!='rain' else s.ffill(limit=5)).to_numpy().reshape(NDAY,48).astype('float32')
    b=o['dew']>X+.5;o['dew'][b]=X[b];return X,o
def measure(X,o,la,sh,keep):
    d=pd.date_range('2010-01-01',periods=NDAY);x=fold(X,sh);x[~np.isfinite(x).all(1)]=np.nan;x[~keep]=np.nan
    S.loc['_',['lat']]=la;n=numbers(x,d,'_');m=d.month.to_numpy()-1;z={}
    for v in('dew','wind','cloud'):
        f=fold(o[v],sh);f[np.isnan(f).sum(1)>12]=np.nan;f[~keep]=np.nan;z[v]=f
    day=np.nanmean(z['dew'],1);M=lambda v,f=np.nanmean:np.array([f(v[m==i]) for i in range(12)]);W=np.array([np.nanmean(z['wind'][m==i],0) for i in range(12)]);w=np.linalg.lstsq(np.column_stack([1-BUMP,BUMP]),W.T,rcond=None)[0]
    n.update(dew=M(day),sddew=M(day,np.nanstd),windlow=w[0],windhigh=w[1],windk=np.array([windshape((z['wind'][m==i]/np.maximum(.2,W[i])).ravel()) for i in range(12)]))
    # sunshine share for a ladder of cloud powers, so the right one can be chosen later
    dl=daylight(la,d.dayofyear.to_numpy());h=(np.arange(48)+.5)/2;up=(abs(h[None]-12)<dl[:,None]/2);c=np.nan_to_num(z['cloud'],nan=np.nanmean(z['cloud']))
    n['sunby']=[[100*((1-c**g)*up)[m==i].sum()/max(1,up[m==i].sum()) for i in range(12)] for g in(.25,.5,1,2,4,8)];n['daylen']=M(dl)
    return {a:(np.round(np.asarray(b,float),3).tolist() if hasattr(b,'__len__') else round(float(b),3)) for a,b in n.items()}
D=np.dtype([('t','<f8'),('x','<f4'),('s','<f4'),('dew','<f4'),('wind','<f4'),('cloud','<f4'),('rain','<f4')])
def one(k):
    out=f'{R}/air/n/{k}.json';r=C.loc[k]
    if os.path.exists(out): return k,'have'
    d=f'/dev/shm/a-{k}';os.makedirs(d,exist_ok=True)
    try:
        cfg=''.join(f'url="https://noaa-isd-pds.s3.amazonaws.com/data/{y}/{r.id}-{y}.gz"\noutput="{d}/{y}.gz"\n' for y in Y)
        subprocess.run(['curl','-sf','--retry','3','--parallel','--parallel-max','8','-K','-'],input=cfg.encode(),stderr=subprocess.DEVNULL)
        fs=[f'{d}/{y}.gz' for y in Y if os.path.exists(f'{d}/{y}.gz') and os.path.getsize(f'{d}/{y}.gz')>20000]
        if len(fs)<8: return k,f'only {len(fs)} years'
        q=np.frombuffer(subprocess.run([R+'/air/isdparse']+fs,stdout=subprocess.PIPE,check=True).stdout,dtype=D)
        tz=offset(r.tz);X,o=grids(q,tz);good=np.isfinite(X).all(1);yr=pd.date_range('2010-01-01',periods=NDAY);cover=good.mean();per=pd.Series(good).groupby(yr.month).sum().min()
        wet=np.isfinite(o['wind']).all(1).mean(),np.isfinite(o['dew']).all(1).mean(),np.isfinite(o['cloud']).all(1).mean()
        if cover<.4 or per<90 or min(wet[:2])<.3: return k,f'thin {cover:.2f} {per} {wet[0]:.2f} {wet[1]:.2f}'
        noon=12+tz-r.lo/15;sh=int(round((noon-12)*2));odd=(yr.year%2==1).to_numpy() if hasattr(yr.year%2==1,'to_numpy') else np.asarray(yr.year%2==1)
        A=measure(X,o,r.la,sh,np.ones(NDAY,bool));A.update(noon=round(float(noon),3));g=pd.Series(good).groupby(yr.year).sum()
        ym=pd.Series(np.nanmean(X,1)).groupby(yr.year).mean()[g>300]
        top=[round(float(np.nanmax(X[yr.month==i+1])),1) for i in range(12)],[round(float(np.nanmin(X[yr.month==i+1])),1) for i in range(12)]
        json.dump(dict(all=A,odd=dict(measure(X,o,r.la,sh,odd),noon=A['noon']),even=dict(measure(X,o,r.la,sh,~odd),noon=A['noon']),cover=round(float(cover),2),cloudcover=round(float(wet[2]),2),years=[int(g.index[g>=60][0]),int(g.index[g>=60][-1])],tz=tz,top=top,jump=round(float(ym.diff().abs().max()),2) if len(ym)>1 else None),open(out+'.tmp','w'));os.rename(out+'.tmp',out)
        np.savez_compressed(f'{R}/air/g/{k}.npz',x=np.round(X,1).astype('float16'),**{v:np.round(o[v],2).astype('float16') for v in('dew','wind','cloud','rain')})
        return k,'ok'
    except Exception as e: return k,'error '+repr(e)[:150]
    finally: shutil.rmtree(d,ignore_errors=True)
if __name__=='__main__':
    for a in 'ng': os.makedirs(f'{R}/air/{a}',exist_ok=True)
    L=list(C.index);t=time.time();log=open(R+'/air/log.txt','a')
    if len(sys.argv)>3 or os.environ.get('ONLY'): L=os.environ['ONLY'].split()
    with ProcessPoolExecutor(6) as p:
        for i,f in enumerate(as_completed([p.submit(one,k) for k in L]),1):
            k,m=f.result();print(k,m,file=log,flush=True)
            if i%100==0 or len(L)<20: print(i,round(time.time()-t),k,m,flush=True)
