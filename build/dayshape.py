"""The usual shape of a day, by month, squeezed to K numbers. Works in sun time, on a scale where 0 is the average low and 1 the average high. usage: dayshape.py ROOT K -> build/dayshape.json {mean, basis}, air/shapes.json {key: {all, odd}}"""
import sys,os,json,glob,warnings,numpy as np,pandas as pd;warnings.filterwarnings('ignore')
from concurrent.futures import ProcessPoolExecutor
R,K=sys.argv[1],int(sys.argv[2]);T=pd.date_range('2010-01-01',periods=5479)
def pr(x,m,sh):
    f=np.roll(x.ravel(),-sh)
    if sh>0:f[-sh:]=np.nan
    elif sh<0:f[:-sh]=np.nan
    y=f.reshape(-1,48);y[~np.isfinite(y).all(1)]=np.nan
    o=[]
    for i in range(12):
        q=y[m==i];lo,hi=np.nanmean(q.min(1)),np.nanmean(q.max(1));o.append((np.nanmean(q,0)-lo)/max(.5,hi-lo))
    return np.array(o)
def air(k):
    j=json.load(open(f'{R}/air/n/{k}.json'));x=np.load(f'{R}/air/g/{k}.npz')['x'].astype(float);sh=int(round((j['all']['noon']-12)*2));m=T.month.to_numpy()-1;odd=T.year.to_numpy()%2==1;z=x.copy();z[~odd]=np.nan
    return k,pr(x,m,sh),pr(z,m,sh)
def city(k):
    z=np.load(f'{R}/data/w/{k}.npz');x=z['x'].astype(float);n=json.load(open(f'{R}/build/numbers.json'))[k];return k,pr(x,pd.date_range(str(z['start']),periods=len(x)).month.to_numpy()-1,int(round((n['noon']-12)*2))),None
if __name__=='__main__':
    KS=[os.path.basename(f)[:-5] for f in glob.glob(R+'/air/n/*.json')];S=pd.read_csv(R+'/code/stations.csv').key
    with ProcessPoolExecutor(4) as p: P=list(p.map(air,KS,chunksize=16));C=list(p.map(city,S))
    A=np.concatenate([a for _,a,_ in P]);A=A[np.isfinite(A).all(1)&(np.abs(A).max(1)<2)];mu=A.mean(0);w,V=np.linalg.eigh(np.cov((A-mu).T));V=V[:,::-1].T;w=w[::-1]
    o=[json.load(open(f'{R}/air/n/{k}.json'))['cover'] for k in KS]
    for q in(1,2,3,4,5,6,8,10):
        e=[np.sqrt(np.mean((mu+((b-mu)@V[:q].T)@V[:q]-c)**2)) for (_,c,b),v in zip(P,o) if v>.8 and np.isfinite(b).all()];print(q,'numbers a month: miss of all-year shape from odd years',round(float(np.mean(e)),4))
    B=V[:K];json.dump(dict(mean=mu.round(4).tolist(),basis=B.round(4).tolist()),open(R+'/build/dayshape.json','w'))
    f=lambda a:((a-mu)@B.T).round(3).tolist() if a is not None and np.isfinite(a).all() else None
    json.dump({k:dict(all=f(a),odd=f(b)) for k,a,b in P+C},open(R+'/air/shapes.json','w'))
