"""Does wind follow a Weibull curve? Fits recorded and simulated half-hourly wind, city by city.
usage: weibull.py ROOT [city ...]. Speeds under 1.6 m/s (about 3 knots, which many airports report as calm) count only as 'light', not by value."""
import sys,subprocess,json,os,numpy as np,pandas as pd
from scipy.optimize import minimize
from concurrent.futures import ProcessPoolExecutor
R=sys.argv[1];S=pd.read_csv(R+'/code/stations.csv').set_index('key');P=sys.argv[2:] or list(S.index);O=R+'/build/sim';CUT=1.6
def fit(v):
    v=v[np.isfinite(v)];h=np.histogram(v[v>=CUT],np.arange(CUT,60,.25));c=h[0].astype(float);e=h[1];n0=(v<CUT).sum()   # likelihood of the counts in quarter-m/s bins
    def L(p):
        k,a=np.exp(p);F=1-np.exp(-(e/a)**k);q=np.maximum(np.diff(F),1e-12);return -(n0*np.log(max(F[0],1e-12))+(c*np.log(q)).sum())/len(v)
    r=minimize(L,[np.log(2),np.log(max(v.mean(),.5)*1.13)],method='Nelder-Mead');k,a=np.exp(r.x);g=np.arange(2,20,.5);F=1-np.exp(-(g/a)**k);D=np.searchsorted(np.sort(v),g-.0)/len(v)
    # recorded speeds come in whole knots, so compare half-way between steps, smoothed over one step
    s=np.sort(v+np.random.default_rng(1).uniform(-.26,.26,len(v)));D=np.searchsorted(s,g)/len(v)
    return dict(k=k,a=a,light=float((v<CUT).mean()),lightfit=float(1-np.exp(-(CUT/a)**k)),gap=float(abs(D-F).max()),mean=float(v.mean()),p99=float(np.quantile(v,.99)),p99fit=float(a*np.log(100)**(1/k)),sd=float(v.std()),top=float(np.quantile(v,.9998)))
def f(c):
    if not os.environ.get('KEEP'): subprocess.run(['node',R+'/code/run_engine.js',R+'/build',O,'15',c],check=True)
    W=np.fromfile(f'{O}/{c}.wx','<f4').reshape(5,-1,48)[2].ravel();r=np.load(f'{R}/data/e/{c}.npz')['wind'].ravel();r=r[np.isfinite(r)]
    j=lambda W:[round(float(np.nanmean(abs(np.diff(W)))),2)]
    q=np.r_[.1,.25,.5,.75,.9,.95,.99,.999];return c,fit(r),fit(W),float(abs(np.quantile(W,q)-np.quantile(r,q)).mean())
if __name__=='__main__':
    os.makedirs(O,exist_ok=True);out={}
    with ProcessPoolExecutor(4) as p:
        for c,a,b,g in p.map(f,P): out[c]=dict(real=a,sim=b,gap=g)
    json.dump(out,open(R+'/build/weibull.json','w'))
    A=pd.DataFrame({c:o['real'] for c,o in out.items()}).T;B=pd.DataFrame({c:o['sim'] for c,o in out.items()}).T
    pd.set_option('display.width',250,'display.max_columns',20);print('recorded\n',A.describe().round(3),'\nsimulated\n',B.describe().round(3));print('k: corr',A.k.corr(B.k).round(2),'mean diff',(B.k-A.k).mean().round(2),'abs',(B.k-A.k).abs().mean().round(2),'quantile gap m/s',round(np.mean([o['gap'] for o in out.values()]),2))
