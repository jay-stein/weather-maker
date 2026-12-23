"""One gust number for each place. usage: gustfit.py ROOT OUT.json [odd]
Airports mostly report a gust only when it beats the average wind by a set step, so quiet gusts are missing. The step from average wind to gust is taken as
lognormal, median g * b * wind, and unreported gusts count as 'below the step' (a censored fit). Places that rarely report gusts lean on their neighbours."""
import sys;GOUT=sys.argv[2];ODD_=len(sys.argv)>3;sys.argv=[sys.argv[0],sys.argv[1],'/tmp/wb0','1'];exec(open('code/windbank.py').read().split("if __name__")[0])
from scipy.special import log_ndtr
from scipy.optimize import minimize,minimize_scalar
def table(k):
    try:
        d=load(k);keep=(YY%2==1) if ODD_ else np.ones(5479,bool);u,g,t,s=(d[a][keep].ravel() for a in('wind','gust','thunder','seen'));q=(s>0)&(u>=7)&(t==0);u,g=u[q],g[q];r=g>u;e=(g-u)[r]
        hard=u>=11;fl=float(np.percentile(e,4)) if len(e)>20 else 5.
        # counts by wind bin and step size, so the fit is quick
        ub=np.clip(((u-7)//1).astype(int),0,14);H=np.histogram2d(ub[r],np.maximum(e,fl),bins=[np.arange(16)-.5,np.r_[0,np.arange(.5,20.5,.5),99]])[0];N=np.bincount(ub[~r],minlength=15)
        th=(s>0)&(d['thunder'][keep].ravel()>0);uu,gg=d['wind'][keep].ravel(),d['gust'][keep].ravel();tt=th&(gg>uu)&(uu>3);st=np.c_[uu[tt],gg[tt]-uu[tt]]
        return k,fl,H,N,len(e),float(r[hard].mean()) if hard.sum()>=15 else None,d['j']['numbers']['lat'],st
    except Exception as ex: return k,None,repr(ex)
SE=np.r_[.25,np.arange(.75,20,.5),20.5];UB=np.arange(15)+7.5
def nll(g,b0,s,fl,H,N):
    mu=np.log(g*b0*UB);lp=-.5*((np.log(SE)[None]-mu[:,None])/s)**2-np.log(s);return -(H*lp).sum()-(N*log_ndtr((np.log(fl)-mu)/s)).sum()
if __name__=='__main__':
    KS=os.environ['ONLY'].split() if os.environ.get('ONLY') else sorted(f[:-4] for f in os.listdir(R+'/air/w') if 'tmp' not in f)
    with ProcessPoolExecutor(4) as p: L=[a for a in p.map(table,KS,chunksize=8) if a[1] is not None]
    good=[a for a in L if a[4]>=150 and a[5] is not None and a[5]>.5];print(len(L),'places,',len(good),'report gusts well')
    rng=np.random.default_rng(0);G=[good[i] for i in rng.permutation(len(good))[:250]];g=np.ones(len(G));th=np.array([.42,.35])
    for it in range(6):
        for i,a in enumerate(G):
            w=1/max(1,(a[2].sum()+a[3].sum())/2000);g[i]=np.exp(minimize_scalar(lambda x:nll(np.exp(x),th[0],th[1],a[1],a[2],a[3])*w+x*x/(2*.15**2),bounds=(-1,1),method='bounded').x)
        f=lambda t:sum(nll(g[i],t[0],abs(t[1]),a[1],a[2],a[3])/(a[2].sum()+a[3].sum()) for i,a in enumerate(G));th=minimize(f,th,method='Nelder-Mead',options=dict(maxiter=150)).x
    print('step share, scatter',th.round(3));o={}
    for a in good:
        w=1/max(1,(a[2].sum()+a[3].sum())/2000);o[a[0]]=float(np.exp(minimize_scalar(lambda x:nll(np.exp(x),th[0],th[1],a[1],a[2],a[3])*w+x*x/(2*.15**2),bounds=(-1,1),method='bounded').x))
    v=np.array(list(o.values()));print('place factors 5,50,95%',np.percentile(v,[5,50,95]).round(2));S=np.vstack([a[7] for a in good]);print('gust step in thunder over usual',np.median(S[:,1]/(th[0]*S[:,0])).round(2),len(S))
    pickle.dump(dict(theta=th.tolist(),g=o,med=float(np.median(v))),open(GOUT,'wb'))
