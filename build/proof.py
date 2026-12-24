"""The accuracy card: what the records say, what the finished model gives, and how far real odd and even years differ. usage: proof.py ROOT SITE RUNS"""
import sys,os,json,glob,warnings,numpy as np,pandas as pd;warnings.filterwarnings('ignore');from concurrent.futures import ProcessPoolExecutor
R,SITE,RUN=sys.argv[1:4];M={k:v for f in glob.glob(RUN+'.[0-9]') for k,v in json.load(open(f)).items()};DAYS=np.array([31,28.25,31,30,31,30,31,31,30,31,30,31])
def said(x,m):
    ok=np.isfinite(x).all(1);h,l=x.max(1),x.min(1);q=[ok&(m==i) for i in range(12)]
    if min(a.sum() for a in q)<20: return None
    n=lambda b:float(sum(DAYS[i]*b[q[i]].mean() for i in range(12)));half=lambda v,t:(n(v>t)+n(v>=t))/2    # many airports report whole degrees
    return dict(high=[h[a].mean() for a in q],low=[l[a].mean() for a in q],d30=half(h,30),d35=half(h,35),warm=half(l,20),frost=n(l<0)/2+n(l<=0)/2,p99=np.quantile(h[ok],.99),p01=np.quantile(l[ok],.01))
def one(k):
    d,key=k.split('/');f=f'{SITE}/data/{k}.json';c=json.load(open(f));n=c['numbers']
    if d=='city': z=np.load(f'{R}/data/w/{key}.npz');x=z['x'].astype(float);t=pd.date_range(str(z['start']),periods=len(x))
    else: x=np.load(f'{R}/air/g/{key}.npz')['x'].astype(float);t=pd.date_range('2010-01-01',periods=len(x))
    m=t.month.to_numpy()-1;y=t.year.to_numpy();a,o,e=said(x,m),said(np.where((y%2==1)[:,None],x,np.nan),m),said(np.where((y%2==0)[:,None],x,np.nan),m)
    if not a: c.pop('proof',None);json.dump(c,open(f,'w'),separators=(',',':'),ensure_ascii=False);return k,None
    r=lambda v:[round(float(q),1) for q in v] if isinstance(v,(list,np.ndarray)) else round(float(v),1);ok=np.isfinite(x).all(1);s=M[k];Q=['d30','d35','warm','frost','p99','p01']
    p=dict(real={q:r(a[q]) for q in['high','low']+Q},made={q:s[q] for q in['high','low']+Q+['rain','wet']},days=int(ok.sum()),years=int(sum(ok[y==v].sum()>=300 for v in np.unique(y))))
    p['real'].update(rain=round(sum(n['rain'])),wet=round(sum(n['wet']),1))
    if o and e: p['luck']={q:r(np.mean(np.abs(np.array(o[q])-e[q]))/2) for q in['high','low']+Q}
    c['proof']=p;json.dump(c,open(f,'w'),separators=(',',':'),ensure_ascii=False);g=lambda q:float(np.abs(np.array(p['real'][q])-p['made'][q]).mean())
    return k,dict(high=g('high'),low=g('low'),d30=g('d30'),d35=g('d35'),frost=g('frost'),p99=g('p99'),p01=g('p01'),rain=100*abs(s['rain']/max(1,p['real']['rain'])-1),days=p['days'],years=p['years'])
if __name__=='__main__':
    with ProcessPoolExecutor(4) as q: Z=dict(q.map(one,sorted(M),chunksize=16))
    D=pd.DataFrame({k:v for k,v in Z.items() if v}).T.astype(float);print(len(D),'cards; without',[k for k,v in Z.items() if not v][:9]);print(D.describe(percentiles=[.5,.9,.98]).round(2).to_string());D.to_csv(RUN+'.csv')
