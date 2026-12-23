"""What each airport's records say, for odd and even years apart. usage: air_truth.py ROOT -> air/truth.pkl (skips airports already there)"""
import sys,os,json,glob,pickle,warnings,numpy as np,pandas as pd;warnings.filterwarnings('ignore')
from concurrent.futures import ProcessPoolExecutor
R=sys.argv[1];t=pd.date_range('2010-01-01',periods=5479);M=t.month.to_numpy()-1;ODD=t.year.to_numpy()%2==1
def spells(b):
    b=np.r_[False,b,False].astype(int);d=np.diff(b);s=np.flatnonzero(d==1);e=np.flatnonzero(d==-1);return e-s
def summary(hi,lo,m,prof=None,x=None,th=None,tc=None):
    ok=np.isfinite(hi);y=ok.sum()/365.25;mm=lambda v:np.array([np.nanmean(v[m==i]) for i in range(12)]);A,B=mm(hi),mm(lo);a,b=hi-A[m],lo-B[m]
    r=a[1:]*a[:-1];d=np.diff(hi);w,c=spells(hi>th),spells(lo<tc)
    return dict(max=A,min=B,sdmax=np.nanstd(a),sdmin=np.nanstd(b),p99=np.nanquantile(hi,.99),p01=np.nanquantile(lo,.01),a99=np.nanquantile(a,.99),b01=np.nanquantile(b,.01),lag=np.nanmean(r)/np.nanvar(a),hw=(w>=3).sum()/y,cw=(c>=3).sum()/y,hwlen=w[w>=3].mean() if (w>=3).any() else np.nan,long=(w>=5).sum()/y,jumps=np.mean(np.abs(d[np.isfinite(d)])>=8)*365)
def one(k):
    x=np.load(f'{R}/air/g/{k}.npz')['x'].astype('float32');x[~np.isfinite(x).all(1)]=np.nan;hi,lo=x.max(1),x.min(1);o={}
    # heatwave limits: the warmest 5% of days and coldest 5% of nights in odd years
    th,tc=np.nanquantile(hi[ODD],.95),np.nanquantile(lo[ODD],.05);o['th'],o['tc'],o['gap']=th,tc,np.packbits(~np.isfinite(hi))
    for n,q in(('odd',ODD),('even',~ODD),('all',np.ones(5479,bool))):
        h,l=np.where(q,hi,np.nan),np.where(q,lo,np.nan);o[n]=summary(h,l,M,th=th,tc=tc);o[n]['prof']=np.array([np.nanmean(x[q&(M==i)],0) for i in range(12)]).round(2)
    return k,o
if __name__=='__main__':
    f=R+'/air/truth.pkl';T=pickle.load(open(f,'rb')) if os.path.exists(f) else {};K=[os.path.splitext(os.path.basename(g))[0] for g in glob.glob(R+'/air/n/*.json')]
    K=[k for k in K if k not in T and os.path.exists(f'{R}/air/g/{k}.npz')]
    with ProcessPoolExecutor(4) as p:
        for k,o in p.map(one,K,chunksize=8): T[k]=o
    pickle.dump(T,open(f,'wb'));print(len(T),'airports')
