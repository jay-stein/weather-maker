"""Build a shared library of real days from many airports. usage: air_lib.py ROOT OUT SOURCES YEARS [test]
SOURCES airports are chosen to be as different from each other as possible (farthest-first over their profiles). One airport in five is never eligible, so it can be used for testing.
Writes OUT/library.bin, weather.bin, library.json (as prep100.py does) and sources.json with each source's profile."""
import sys,os,json,glob,pickle,warnings,numpy as np,pandas as pd;warnings.filterwarnings('ignore')
from concurrent.futures import ProcessPoolExecutor
R,OUT,NS,NY_=os.path.abspath(sys.argv[1]),sys.argv[2],int(sys.argv[3]),int(sys.argv[4]);os.makedirs(OUT,exist_ok=True)
sys.argv=['prep100.py',R,'/tmp'];_keep=OUT;exec(open(R+'/code/prep100.py').read().split('ext=[];cities={}')[0]);OUT=_keep
T0=pd.date_range('2010-01-01',periods=5479);MM=T0.month.to_numpy()-1;WW=weights(T0.dayofyear.to_numpy())
Q=['max','min','sdmax','sdmin','skmax','skmin','lag','drop','dew','windlow','windhigh']
def held(k): return sum(map(ord,k))%5==0
def choose():
    P={os.path.basename(f)[:-5]:json.load(open(f)) for f in glob.glob(R+'/air/n/*.json')};S_=json.load(open(R+'/build/air_sets.json'))
    K=[k for k in sorted(P) if k in S_ and P[k]['cover']>=.85 and P[k]['jump'] is not None and P[k]['jump']<1.6 and (P[k]['cloudcover'] or 0)>=.7 and not held(k)]
    C=pd.read_pickle(R+'/air/cand2.pkl').set_index('ICAO');X=np.array([np.r_[np.array([np.roll(P[k]['all'][q],0 if P[k]['all']['lat']>=0 else 6) for q in Q]).ravel(),12*[P[k]['all']['peak']],12*[abs(P[k]['all']['lat'])]] for k in K],float)
    ok=np.isfinite(X).all(1);K=[k for k,o in zip(K,ok) if o];X=X[ok];X=(X-X.mean(0))/X.std(0);X=np.clip(X,-4,4)
    pick=[int(np.argmin((X**2).sum(1)))];d=((X-X[pick[0]])**2).sum(1)
    while len(pick)<min(NS,len(K)):
        i=int(np.argmax(d));pick.append(i);d=np.minimum(d,((X-X[i])**2).sum(1))
    print(len(K),'eligible; farthest left out',np.sqrt(d.max()/X.shape[1]).round(2),'typical',np.sqrt(np.median(d)/X.shape[1]).round(2));return [K[i] for i in pick]
def one(k):
    j=json.load(open(f'{R}/air/n/{k}.json'));n=j['all'];z=np.load(f'{R}/air/g/{k}.npz');sh=int(round((n['noon']-12)*2));d=T0;m=MM;W=WW
    def fold(v):
        f=np.roll(v.astype(float).ravel(),-sh)
        if sh>0:f[-sh:]=np.nan
        elif sh<0:f[:-sh]=np.nan
        return f.reshape(-1,48)
    x=fold(z['x']);x[~np.isfinite(x).all(1)]=np.nan;o={}
    for v in('dew','wind','cloud','rain'):
        o[v]=fold(z[v])
        if v!='rain': o[v][np.isnan(o[v]).sum(1)>12]=np.nan
    b={v:np.nanmean(o[v].reshape(-1,8,6),2) for v in o};b['rain']=np.nan_to_num(b['rain']);b['cloud']=np.nan_to_num(b['cloud'],nan=.5)
    tot=np.nansum(o['rain'],1);dep=np.nanmean(x-o['dew'],1);dep=np.where(np.isfinite(dep),dep,np.nanmean(dep));score=np.where(tot>1.2,20+tot,b['cloud'].mean(1)*6-dep*.2);rank=np.zeros(len(d));good=np.isfinite(x).all(1)
    for i in range(12): q=m==i;src=np.sort(score[q&good]);rank[q]=np.searchsorted(src,score[q],side='right')/len(src)
    mu=np.array([np.nanmean(x[m==i],0) for i in range(12)]);an=x-W@(AI@mu);sd=np.array([np.nanstd(an[m==i],0) for i in range(12)]);u=an/(W@sd);ok=np.isfinite(u).all(1)
    yc=pd.Series(ok).groupby(d.year).sum().sort_values(ascending=False,kind='stable');ok&=np.isin(d.year,list(yc.index[:NY_]))
    st=np.column_stack([u[:,47],u[:,36:].mean(1),u[:,24:34].mean(1),u[:,:12].mean(1),pd.Series(u.mean(1)).shift(1),pd.Series(u.mean(1)).rolling(7,min_periods=4).mean()]);st=np.vstack([np.full(6,np.nan),st[:-1]])
    ok&=np.isfinite(st).all(1)&np.isfinite(b['dew']).all(1)&np.isfinite(b['wind']).all(1);i=np.flatnonzero(ok)
    if len(i)<900: return k,None
    dm=np.array([np.nanmean(b['dew'][m==q]) for q in range(12)]);ds=np.array([np.nanstd(b['dew'][m==q].mean(1)) for q in range(12)]);wm=np.maximum(.05,np.array([np.nanmean(b['wind'][m==q],0) for q in range(12)]))
    u8=lambda v,f:np.clip(np.round(v*f),0,255).astype('uint8');pr=np.r_[rank[0],rank[:-1]]
    e=np.column_stack([u8(rank[i],255),u8(pr[i],255),np.clip(np.round((b['dew'][i]-dm[m[i],None])/ds[m[i],None]*25),-127,127).astype('int8').view('uint8'),u8(b['wind'][i]/wm[m[i]],50),u8(b['cloud'][i],250),u8(np.sqrt(b['rain'][i]),80)])
    N={q:np.array(n[q],float) for q in('max','min','sdmax','sdmin')};rng=(N['max']-N['min'])[:,None];p=(mu-N['min'][:,None])/rng;w=np.clip(p,0,1);q=sd/(w*N['sdmax'][:,None]+(1-w)*N['sdmin'][:,None])
    c8=lambda v:np.clip(np.round(v*20),-127,127).astype('int8')
    return k,(dict(key=k,n=len(i),profile=p.round(4).tolist(),scale=q.round(4).tolist()),c8(u[i]),c8(st[i]),d.dayofyear.to_numpy()[i],e,{a:n[a] for a in('max','min','sdmax','sdmin','skmax','skmin','lag','drop','lat','peak')})
if __name__=='__main__':
    meta=[];L=[];Z=[];D=[];X=[];src={};off=0
    with ProcessPoolExecutor(3) as p:
        for k,o in p.map(one,choose(),chunksize=4):
            if o is None: continue
            g,l,s,dy,e,n=o;g=dict(key=g['key'],start=off,**{a:g[a] for a in('n','profile','scale')});off+=g['n'];meta.append(g);L.append(l);Z.append(s);D.append(dy);X.append(e);src[k]=n
    D=np.concatenate(D).astype('<i2');open(OUT+'/library.bin','wb').write(D.tobytes()+np.vstack(Z).tobytes()+np.vstack(L).tobytes());open(OUT+'/weather.bin','wb').write(np.vstack(X).tobytes())
    json.dump(dict(days=off,cities=meta),open(OUT+'/library.json','w'),separators=(',',':'));json.dump(src,open(OUT+'/sources.json','w'),separators=(',',':'));print(len(meta),'places',off,'days')
