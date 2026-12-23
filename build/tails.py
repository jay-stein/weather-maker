"""How hot (and cold) is a 1-in-2, 1-in-20 and 1-in-50 year day, in long daily records and in the simulation? Past warming is taken out of the records first.
All levels are counted from the place's own mark for the hottest 5% of days, so different thermometers and sites can be compared. usage: tails.py ROOT -> build/tails.pkl"""
import sys,json,pickle,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore');R=sys.argv[1]
from math import gamma
from concurrent.futures import ProcessPoolExecutor
_s=open(R+'/code/history.py').read().split("    mo=p.index.month;hi=")[0].replace("def one(k):","def clean(k):");exec(_s+"    return p,label\n")
GM=json.load(open(R+'/build/gmst.json'));GW=np.array(GM['ssp245']['best'],float)      # from 2000
def world():
    return None
def gev(x):      # L-moments (Hosking); returns location, scale, shape k (k above 0 has a ceiling)
    x=np.sort(x);n=len(x);i=np.arange(n);b0=x.mean();b1=(i/(n-1)*x).mean();b2=(i*(i-1)/((n-1)*(n-2))*x).mean();l1,l2,t=b0,2*b1-b0,(6*b2-6*b1+b0)/(2*b1-b0)
    c=2/(3+t)-np.log(2)/np.log(3);k=7.859*c+2.9554*c*c;k=np.clip(k,-.3,.6);k=k if abs(k)>1e-3 else 1e-3;a=l2*k/((1-2**-k)*gamma(1+k));return l1-a*(1-gamma(1+k))/k,a,k
def level(g,T): m,a,k=g;return m+a/k*(1-(-np.log(1-1/T))**k)
def years(v,d,sign):     # one row a year: hottest day and the 5% mark; only years with nearly all days
    s=pd.Series(sign*v,index=d).dropna();g=s.groupby(s.index.year);o=pd.DataFrame(dict(top=g.max(),n=g.size(),m=g.mean(),p95=g.quantile(.95)));return o[o.n>=345]
def summ(y,shape=None):
    g=gev(y.top.to_numpy());p=y.p95.mean();return dict(n=len(y),p95=p,mean=y.top.mean()-p,sd=y.top.std(),**{f'T{t}':level(g,t)-p for t in(2,5,20,50)},k=g[2])
def rec(k):
    o={'key':k}
    p,label=clean(k)
    for c,s,q in(('TMAX',1,'hot'),('TMIN',-1,'cold')):
        y=years(p[c].to_numpy(),p.index,s);y=y[y.index<=2025]
        if len(y)<25 or label=='airport reports': o[q]=None
        else:
            # past warming: a smooth curve through the 5% mark, taken out so every year sits in the recent climate
            t=(y.index-y.index[0])/max(1,(y.index[-1]-y.index[0]));P=np.polyval(np.polyfit(t,y.p95,2),t);y['top']+=P[-1]-P;y['p95']+=P[-1]-P
            e=y[y.index%2==0];d=y[y.index%2==1];o[q]=dict(all=summ(y),even=summ(e),odd=summ(d),rows=y[['top','p95']])
        z=np.load(f'{R}/data/w/{k}.npz');x=z['x'].astype(float);D=pd.date_range(str(z['start']),periods=len(x));v=np.where(np.isfinite(x).all(1),x.max(1) if s>0 else x.min(1),np.nan);y=years(v,D,s);o[q+'15']=summ(y) if len(y)>=10 else None
        x=np.fromfile(f'{R}/build/sim/{k}.f32','<f4').reshape(-1,48);o[q+'sim']=summ(years(x.max(1) if s>0 else x.min(1),pd.date_range('2001-01-01',periods=len(x)),s))
    return o
if __name__=='__main__':
    K=[k for k in S.index[S.page==1]]
    with ProcessPoolExecutor(3) as p: O=list(p.map(rec,K,chunksize=4))
    pickle.dump(O,open(R+'/build/tails.pkl','wb'))
    for q in('hot','cold'):
        U=[o for o in O if o[q] and o[q]['all']['n']>=40 and o[q+'15']];print(q,len(U),'places, median years',np.median([o[q]['all']['n'] for o in U]))
        for a in('mean','sd','T5','T20','T50','k'):
            r=np.array([o[q]['all'][a] for o in U]);f=lambda v:f'{np.mean(v-r):+.2f} / {np.abs(v-r).mean():.2f}';print(' ',a,'record',r.mean().round(2),'| bias/miss: sim',f(np.array([o[q+'sim'][a] for o in U])),'| 15 yr reports',f(np.array([o[q+'15'][a] for o in U])),'| odd v even years',round(np.mean([abs(o[q]['odd'][a]-o[q]['even'][a]) for o in U]),2))
