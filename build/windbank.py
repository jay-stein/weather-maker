"""Wind direction days, gust numbers and thunder days for every place. usage: windbank.py ROOT OUT K [odd]
Each place keeps K real days a month: 8 three-hourly directions (0-255 = full turn, sun time) and 5 clues (int8, /32): how warm the day was, its change from yesterday,
its change from night to evening, log wind against the month's usual, and how wet it ranked. Subsets are chosen to match the wind rose of every time of day.
OUT/dir.pkl: key -> uint8 array (12, K, 13). OUT/stats.json: gust and thunder numbers."""
import sys,os,json,pickle,warnings,numpy as np,pandas as pd;warnings.filterwarnings('ignore')
from concurrent.futures import ProcessPoolExecutor
R,OUT,K=os.path.abspath(sys.argv[1]),sys.argv[2],int(sys.argv[3]);ODD=len(sys.argv)>4;os.makedirs(OUT,exist_ok=True)
T0=pd.date_range('2010-01-01',periods=5479);MM=T0.month.to_numpy()-1;YY=T0.year.to_numpy()
def fold(v,sh,bad=np.nan):
    f=np.roll(v.astype(float).ravel(),-sh)
    if sh>0:f[-sh:]=bad
    elif sh<0:f[:-sh]=bad
    return f.reshape(-1,48)
def load(k):
    city=os.path.exists(f'{R}/v6/site/data/city/{k}.json');j=json.load(open(f'{R}/v6/site/data/{"city" if city else "air"}/{k}.json'));sh=int(round((j['numbers']['noon']-12)*2))
    if city: x=np.load(f'{R}/data/w/{k}.npz');lag=(np.datetime64(str(x['start']))-np.datetime64('2010-01-01')).astype(int);x=x['x'];e=np.load(f'{R}/data/e/{k}.npz')
    lag=int(lag) if city else 0
        
    if not city: e=np.load(f'{R}/air/g/{k}.npz');x=e['x']
    n=min(len(x),5479-lag);pad=lambda v:np.vstack([np.full((max(0,lag),48),np.nan),v[max(0,-lag):][:n].reshape(-1,48),np.full((5479,48),np.nan)])[:5479].astype('float32')
    w=np.load(f'{R}/air/w/{k}.npz');return dict(j=j,x=fold(pad(x),sh),wind=fold(pad(e['wind']),sh),rain=fold(pad(e['rain']),sh),dew=fold(pad(e['dew']),sh),cloud=fold(pad(e['cloud']),sh),dir=fold(w['dir'],sh,255),gust=fold(w['gust'],sh,0)/2,thunder=fold(w['thunder'],sh,0),seen=fold(w['seen'],sh,0))
def blocks(D,wind):   # speed-weighted three-hourly direction, blanks filled from the neighbours in time
    a=np.where(D<36,np.exp(1j*D*np.pi/18),0);s=np.where(D<36,np.maximum(1,np.nan_to_num(wind,nan=2)),0);z=(a*s).reshape(-1,8,6).sum(2);has=(D<36).reshape(-1,8,6).any(2)&(np.abs(z)>1e-6);z=np.where(has,z/np.maximum(np.abs(z),1e-9),np.nan)
    return z,has
def clues(d):
    x=d['x'];good=np.isfinite(x).all(1);m=MM;an=np.full(x.shape,np.nan)
    c=2*np.pi*np.arange(5479)/365.25;W=np.column_stack([np.ones(5479)]+[f(k*c) for k in(1,2,3) for f in(np.cos,np.sin)]);B=np.linalg.lstsq(W[good],x[good],rcond=None)[0];an=x-W@B
    sd=np.array([np.nanstd(an[m==i],0) for i in range(12)]);u=an/np.maximum(.3,sd[m]);day=u.mean(1);prev=np.r_[np.nan,day[:-1]];turn=u[:,36:].mean(1)-u[:,:12].mean(1)
    w=np.nanmean(d['wind'],1);wm=np.array([np.nanmean(w[m==i]) for i in range(12)]);lw=np.log(np.maximum(w,.2)/np.maximum(wm[m],.3))
    tot=np.nansum(d['rain'],1);dep=np.nanmean(x-d['dew'],1);dep=np.where(np.isfinite(dep),dep,np.nanmean(dep));cb=np.nan_to_num(d['cloud'],nan=.5).mean(1);score=np.where(tot>1.2,20+tot,cb*6-dep*.2);rank=np.zeros(5479)
    for i in range(12): q=m==i;src=np.sort(score[q&good]);rank[q]=np.searchsorted(src,score[q],side='right')/max(1,len(src))
    dw=np.nanmean(d['dew'],1);dz=np.full(5479,np.nan)
    for i in range(12): q=m==i;dz[q]=(dw[q]-np.nanmean(dw[q]))/max(.3,np.nanstd(dw[q]))
    return np.column_stack([day,day-prev,turn,lw,rank]),dz,good
def one(k):
    try:
        d=load(k);z,has=blocks(d['dir'],d['wind']);C,dz,good=clues(d);keep=YY%2==1 if ODD else np.ones(5479,bool);rng=np.random.default_rng(1)
        for b in range(1,8): z[:,b]=np.where(np.isfinite(z[:,b]),z[:,b],z[:,b-1])
        for b in range(6,-1,-1): z[:,b]=np.where(np.isfinite(z[:,b]),z[:,b],z[:,b+1])
        ok=np.isfinite(z).all(1)&(has.sum(1)>=3)&np.isfinite(C).all(1);code=np.round((np.angle(np.nan_to_num(z))%(2*np.pi))/(2*np.pi)*256).astype(int)%256
        out=np.zeros((12,K,13),'uint8');count=[]
        for m in range(12):
            i=np.flatnonzero(ok&keep&(MM==m));count.append(len(i))
            if len(i)<25: i=np.flatnonzero(ok&keep&np.isin(MM,[(m-1)%12,m,(m+1)%12]))   # too few days, so take in the months either side
            if len(i)<25: out=None;break
            sec=((code[i]+16)//32)%8;H=np.stack([(sec==s) for s in range(8)],2).astype(float);full=H.mean(0);best=None   # days, blocks, sectors
            for t in range(150):
                p=rng.choice(len(i),K,replace=len(i)<K);e=((H[p].mean(0)-full)**2).sum()
                if best is None or e<best[0]: best=(e,p)
            p=i[best[1]];out[m,:,:8]=code[p];out[m,:,8:]=np.clip(np.round(C[p]*32),-127,127).astype('int8').view('uint8')
        # thunder: share of days, among days with reports most of the day
        seen=(d['seen'].reshape(-1,8,6).any(2).sum(1)>=6)&keep;th=d['thunder'].max(1);days=[float(th[seen&(MM==m)].mean()) if (seen&(MM==m)).sum()>60 else None for m in range(12)];hour=[float(d['thunder'][seen].reshape(-1,8,6).max(2)[:,b].sum()) for b in range(8)]
        U,G=d['wind'][keep].ravel(),d['gust'][keep].ravel();S=d['seen'][keep].ravel()>0;q=S&(U>=6)&(d['thunder'][keep].ravel()==0);g=G[q];u=U[q];r=g>u;extra=(g-u)[r]
        gust=None
        if len(extra)>=30: gust=dict(n=int(q.sum()),k=int(r.sum()),floor=round(float(np.percentile(extra,3)),2),u=np.round(u[:40000],1).tolist() if False else None,by=[[int(((u>=a)&(u<a+2)).sum()),int((r&(u>=a)&(u<a+2)).sum()),round(float(np.median((g-u)[r&(u>=a)&(u<a+2)])),2) if (r&(u>=a)&(u<a+2)).sum()>=5 else None] for a in range(6,20,2)])
        peak=[float(np.nanmax(G.reshape(-1,48)[(YY[keep]==y)])) for y in np.unique(YY[keep])]
        return k,out,dict(count=count,thunder=days,hour=hour,gust=gust,peak=peak,seen=int(seen.sum()))
    except Exception as e: return k,None,dict(error=repr(e)[:120])
if __name__=='__main__':
    KS=os.environ['ONLY'].split() if os.environ.get('ONLY') else sorted(f[:-4] for f in os.listdir(R+'/air/w') if not f.endswith('.tmp.npz'))
    B={};S={}
    with ProcessPoolExecutor(4) as p:
        for k,o,s in p.map(one,KS,chunksize=8):
            S[k]=s
            if o is not None: B[k]=o
    pickle.dump(B,open(OUT+'/dir.pkl','wb'));json.dump(S,open(OUT+'/stats.json','w'));print(len(KS),'places, with direction',len(B),'errors',[(k,s['error']) for k,s in S.items() if 'error' in s][:5])
