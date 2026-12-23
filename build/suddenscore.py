"""Sudden cool changes on hidden (even) years, before and after, with what else moved. usage: suddenscore.py ROOT KEYS.json DIR..."""
import sys,json,numpy as np;D_=sys.argv[3:];KF=sys.argv[2];sys.argv=['x',sys.argv[1],'/tmp/x'];exec(open('code/suddenreal.py').read().split("if __name__")[0]);from collections import OrderedDict
def st(x,m):
    x=x[:,:].copy();ok=np.isfinite(x).mean(1)>.9;h=np.where(ok,np.nanmax(np.where(np.isfinite(x),x,-99),1),np.nan);l=np.where(ok,np.nanmin(np.where(np.isfinite(x),x,99),1),np.nan)
    f2=lambda w:np.nanmax(np.c_[np.full(len(x),-9.),(x.ravel()[np.maximum(np.arange(x.size)-w,0)]-x.ravel()).reshape(-1,48)[:,15:]],1)[ok];u2=lambda w:np.nanmax(np.c_[np.full(len(x),-9.),(x.ravel()-x.ravel()[np.maximum(np.arange(x.size)-w,0)]).reshape(-1,48)],1)[ok];g=-np.diff(h);g=g[np.isfinite(g)];a=lambda v:v-np.array([np.nanmean(v[m==i]) for i in range(12)])[m];ah=a(h);q=np.isfinite(ah[1:])&np.isfinite(ah[:-1]);c=lambda v,t:365*(v>=t-.01).mean()
    w=np.isin(m,[11,0,1]) if np.nanmean(h[np.isin(m,[11,0,1])])>np.nanmean(h[np.isin(m,[5,6,7])]) else np.isin(m,[5,6,7]);f3=f2(3);S=f2(3) if 0 else np.nanmax(np.c_[np.full(len(x),-9.),(x.ravel()[np.maximum(np.arange(x.size)-3,0)]-x.ravel()).reshape(-1,48)[:,15:]],1)[ok&w]
    hot=ah>np.nanquantile(ah,.9);run=hot[1:]&hot[:-1]
    return OrderedDict([('5C in 1h',c(f2(2),5)),('8C in 1h',c(f2(2),8)),('8C in 3h',c(f2(6),8)),('summer 5C/90min',90/365*c(S,5)),('max falls 6',c(g,6)),('max falls 10',c(g,10)),('max rises 6',c(-g,6)),('5C up in 1h',c(u2(2),5)),('7C up in 1h',c(u2(2),7)),('8C up in 3h',c(u2(6),8)),('steepest climb',np.mean([np.diff(np.nanmean(x[m==i],0)[8:32]).max()*2 for i in range(12)])),('mean max',np.nanmean(h)),('mean min',np.nanmean(l)),('sd max',np.nanstd(ah)),('sd min',np.nanstd(a(l))),('lag',np.corrcoef(ah[1:][q],ah[:-1][q])[0,1]),('skew',np.nanmean(ah**3)/np.nanstd(ah)**3),('hot p99.7',np.nanquantile(h,.997)),('hot pairs',365*run.mean())])
def one(k):
    x,y,m=grid(k);ts=pd.date_range('2001-01-01',periods=5113);out=[st(x[y%2==1],m[y%2==1]),st(x[y%2==0],m[y%2==0])]+[st(np.fromfile(f'{d}/{k}.t','<f4').reshape(-1,48)[:5113].astype(float),ts.month.to_numpy()-1) for d in D_];return out
if __name__=='__main__':
    K=json.load(open(KF))
    with ProcessPoolExecutor(4) as p: Z=np.array([[list(o.values()) for o in r] for r in p.map(one,K,chunksize=4)])
    nm=list(st(*(lambda x,y,m:(x,m))(*grid(K[0]))).keys());E=Z[:,1];print(len(K),'places. mean of hidden years | then for real odd years and each run: mean, typical miss, correlation')
    for j,n in enumerate(nm): print(n.ljust(16),f'{E[:,j].mean():7.2f} |',' | '.join(f'{Z[:,i,j].mean():7.2f} {np.abs(Z[:,i,j]-E[:,j]).mean():6.2f} {np.corrcoef(Z[:,i,j],E[:,j])[0,1]:5.2f}' for i in [0]+list(range(2,Z.shape[1]))))
