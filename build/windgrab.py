"""Fetch 2010-2024 airport reports again for wind direction, gusts and thunder. usage: windgrab.py ROOT. Writes air/w/KEY.npz: half-hourly grids in local standard time from 2010-01-01.
dir: tens of degrees 0-35, 40 calm, 41 variable, 255 missing. gust: 0.5 m/s steps, 0 none. thunder and seen: 0 or 1. Safe to restart."""
import sys,os,subprocess,shutil,time,numpy as np,pandas as pd,datetime as dt
from concurrent.futures import ProcessPoolExecutor,as_completed
from zoneinfo import ZoneInfo
R=os.path.abspath(sys.argv[1]);N=5479*48;D=np.dtype([('t','<f8'),('dir','<f4'),('wind','<f4'),('gust','<f4'),('thunder','<f4'),('rout','<f4')])
def offset(z):
    q=ZoneInfo(z);return min(dt.datetime(2024,m,15,12,tzinfo=q).utcoffset().total_seconds() for m in(1,7))/3600
def one(a):
    k,ids,tz=a;out=f'{R}/air/w/{k}.npz'
    if os.path.exists(out): return k,'have'
    d=f'/dev/shm/w-{k}';os.makedirs(d,exist_ok=True)
    try:
        cfg=''.join(f'url="https://noaa-isd-pds.s3.amazonaws.com/data/{y}/{ids}-{y}.gz"\noutput="{d}/{y}.gz"\n' for y in range(2010,2025))
        subprocess.run(['curl','-sf','--retry','3','--parallel','--parallel-max','8','-K','-'],input=cfg.encode(),stderr=subprocess.DEVNULL)
        fs=[f'{d}/{y}.gz' for y in range(2010,2025) if os.path.exists(f'{d}/{y}.gz')]
        if not fs: return k,'none'
        q=np.frombuffer(subprocess.run([R+'/air/isdwind']+fs,stdout=subprocess.PIPE,check=True).stdout,dtype=D)
        i=np.round((q['t']-21037*0-14610*1440+tz*60)/30).astype(int);o=(i>=0)&(i<N);q=q[o];i=i[o]
        g=np.full(N,255,'uint8');v=np.where(q['dir']==-1,40,np.where(q['dir']==-2,41,np.round(q['dir']/10)%36));w=np.isfinite(q['dir']);g[i[w]]=v[w].astype('uint8')
        G=np.zeros(N,'uint8');w=np.isfinite(q['gust']);np.maximum.at(G,i[w],np.clip(np.round(q['gust'][w]*2),0,254).astype('uint8'))
        T=np.zeros(N,'uint8');np.maximum.at(T,i,q['thunder'].astype('uint8'));S=np.zeros(N,'uint8');S[i]=1
        np.savez_compressed(out[:-4]+'.tmp.npz',dir=g,gust=G,thunder=T,seen=S);os.rename(out[:-4]+'.tmp.npz',out);return k,'ok'
    except Exception as e: return k,'error '+repr(e)[:150]
    finally: shutil.rmtree(d,ignore_errors=True)
if __name__=='__main__':
    C=pd.read_pickle(R+'/air/cand.pkl').set_index('ICAO');s=pd.read_csv(R+'/code/stations.csv',dtype=str);L=[(r.key,f"{r.usaf.zfill(6)}-{r.wban.zfill(5)}",float(r.tz)) for r in s.itertuples()]
    L+=[(k,C.loc[k].id,offset(C.loc[k].tz)) for k in sorted(f[:-5] for f in os.listdir(R+'/v6/site/data/air'))]
    if os.environ.get('ONLY'): L=[a for a in L if a[0] in os.environ['ONLY'].split()]
    t=time.time();bad=[]
    with ProcessPoolExecutor(7) as p:
        for n,f in enumerate(as_completed([p.submit(one,a) for a in L]),1):
            k,m=f.result()
            if m not in('ok','have'): bad.append((k,m))
            if n%200==0 or len(L)<20: print(n,round(time.time()-t),k,m,flush=True)
    print('done',len(L),'bad',bad[:20],len(bad))
