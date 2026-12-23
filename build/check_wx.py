"""Simulated against measured humidity, rain, wind and sunshine, and how they move together with temperature."""
import sys,subprocess,numpy as np,pandas as pd,json,os
from concurrent.futures import ProcessPoolExecutor
R=sys.argv[1];S=pd.read_csv(R+'/code/stations.csv').set_index('key');P=sys.argv[2:] or list(S.index[S.page==1]);N=json.load(open(R+'/build/numbers.json'));O=R+'/build/sim';os.makedirs(O,exist_ok=True)
def an(v,m): return v-pd.Series(v).groupby(m).transform('mean').to_numpy()
def f(c):
    if not os.environ.get('KEEP'): subprocess.run(['node',R+'/code/run_engine.js',R+'/build',O,'40',c],check=True)
    T=np.fromfile(f'{O}/{c}.f32','<f4').reshape(-1,48);H,Q,W,G,C=np.fromfile(f'{O}/{c}.wx','<f4').reshape(5,-1,48);m=pd.date_range('2001-01-01',periods=len(T)).month.to_numpy();n=N[c]
    w=np.load(f'{R}/data/w/{c}.npz');e=np.load(f'{R}/data/e/{c}.npz');x=w['x'];M=pd.date_range(str(w['start']),periods=len(x)).month.to_numpy()
    rh=np.minimum(100,100*np.exp(17.625*e['dew']/(243.04+e['dew'])-17.625*x/(243.04+x)))
    r=Q.sum(1);yr=len(T)/365.25;wet=r>=1;rr=np.nansum(e['rain'],1);k=np.array(n['wet'])/30.4;q=np.array([np.quantile(rr[M==i+1],1-k[i]) for i in range(12)]);rwet=(rr>np.maximum(q[M-1],.3))
    co=lambda a,b:round(float(np.corrcoef(np.nan_to_num(a),np.nan_to_num(b))[0,1]),2)
    d=lambda T,H,W,C,m,wet:[round(float(an(T.max(1),m)[wet].mean()),1),round(float(np.nanmean(H[wet])-np.nanmean(H[~wet]))),co(an(T.max(1),m),an(np.nanmean(C[:,20:32],1),m)),co(an(T.max(1),m),an(np.nanmean(H,1),m)),round(float(wet[1:][wet[:-1]].mean()/wet.mean()),2)]
    ok=np.isfinite(x).all(1)&np.isfinite(rh).all(1)
    return c,dict(mm=(round(r.sum()/yr),round(sum(n['rain']))),wet=(round(wet.sum()/yr),round(sum(n['wet']))),rainmonth_err=round(float(np.abs(np.array([r[m==i+1].sum()/yr for i in range(12)])-n['rain']).mean()),1),rh=(round(float(H.mean())),round(float(np.nanmean(rh)))),rh15=(round(float(H[:,30].mean())),round(float(np.nanmean(rh[:,30])))),wind=(round(float(W.mean()),1),round(float(np.nanmean(e['wind'])),1)),w99=(round(float(np.quantile(W,.99)),1),round(float(np.nanquantile(e['wind'],.99)),1)),max1d=round(float(r.reshape(-1).max())),sun=round(float(((1-C)*(G>0)).sum()/2/yr))),d(T,H,W,C,m,wet),d(x[ok],rh[ok],e['wind'][ok],e['cloud'][ok],M[ok],rwet[ok])
if __name__=='__main__':
    A=[];B=[]
    with ProcessPoolExecutor(2) as p:
        for c,a,b,g in p.map(f,P): print(c,a,'\n     sim ',b,'\n     real',g);A.append(b);B.append(g)
    print('wet-day max anomaly, wet-dry humidity, corr(max,cloud), corr(max,humidity), wet persistence ratio');print('sim',np.mean(A,0).round(2),'real',np.mean(B,0).round(2),'mean abs diff',np.abs(np.array(A)-np.array(B)).mean(0).round(2))
