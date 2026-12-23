"""Downpours: how heavy is the wettest day of a usual year, and a 1-in-20 and 1-in-50 year day? From long gauges, pooled over similar and nearby places, and turned into two numbers for each place.
Sizes are counted in usual wet days (yearly rain / days with 1 mm or more), so gauges near a place can stand in for it. usage: rainpool.py ROOT [write SITE]"""
import sys,json,pickle,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore');R=sys.argv[1];from math import gamma
LEN=np.array([31,28.25,31,30,31,30,31,31,30,31,30,31.])
def gev(x,lo=-.35,hi=.25):      # L-moments; k below 0 is a heavy tail, usual for rain. Pulled towards -0.1, as in global studies of daily rain
    x=np.sort(np.asarray(x,float));n=len(x);i=np.arange(n);b0=x.mean();b1=(i/(n-1)*x).mean();b2=(i*(i-1)/((n-1)*(n-2))*x).mean();l1,l2,t=b0,2*b1-b0,(6*b2-6*b1+b0)/(2*b1-b0)
    c=2/(3+t)-np.log(2)/np.log(3);k=7.859*c+2.9554*c*c;w=n/(n+60);k=np.clip(w*k+(1-w)*-.1,lo,hi);k=k if abs(k)>1e-3 else 1e-3;a=l2*k/((1-2**-k)*gamma(1+k));return l1-a*(1-gamma(1+k))/k,a,k
def level(g,T): m,a,k=g;return m+a/k*(1-(-np.log(1-1/T))**k)
def sizes(o): u=o.rain.sum()/max(1,o.wet.sum());g=gev(o.top/u);return [float((o.top/u).mean()),level(g,20),level(g,50)]
def model(rain,wet,H,Ts=(2.33,20,50)):    # yearly wettest day the engine makes, in usual wet days: every wet day is a Weibull draw with power H
    rain,wet=np.maximum(np.array(rain,float),1e-3),np.maximum(np.array(wet,float),1e-3);p=np.minimum(.97,wet/LEN);n=p*LEN;us=rain/n;le=np.minimum(1,us/2);sc=(us-le)/gamma(1+H);u=rain.sum()/wet.sum();x=np.exp(np.linspace(np.log(u*.3),np.log(u*80),700))
    e=(np.maximum(x[:,None]-le,0)/sc)**(1/H);F=np.exp((n*np.log1p(-np.minimum(np.exp(-e),1-1e-12))).sum(1));return [float(np.interp(1-1/T,F,x))/u for T in Ts],float(((x[1:]+x[:-1])/2*np.diff(F)).sum()/u)
if __name__=='__main__':
    LK=json.load(open(R+'/air/longrain.json'));Y=pickle.load(open(R+'/air/rainyears.pkl','rb'));S=R+'/v6/site/data/';P=[('air',a[0],a[4],a[5]) for a in json.load(open(S+'airports.json'))]+[('city',c['key'],c['lat'],c['lon']) for c in json.load(open(S+'cities.json'))['cities']]
    N={k:json.load(open(f'{S}{d}/{k}.json'))['numbers'] for d,k,_,_ in P};K=[p[1] for p in P];la,lo=np.array([p[2] for p in P]),np.array([p[3] for p in P])
    T={a:np.full((len(K),3),np.nan) for a in('all','odd','even')};own=np.zeros(len(K),bool)
    for i,k in enumerate(K):
        o=Y.get(LK.get(k,[None])[0]);
        if o is None or len(o[0])<40 or o[0].wet.sum()<300: continue
        o=o[0];own[i]=True;T['all'][i]=sizes(o);T['odd'][i]=sizes(o[o.index%2==1]);T['even'][i]=sizes(o[o.index%2==0])
    print(own.sum(),'places with 40+ years')
    F=[]
    for k in K:
        n=N[k];r,w=np.array(n['rain'],float),np.array(n['wet'],float);m=lambda a:np.roll(np.array(n[a],float),0 if n['lat']>=0 else 6);t=(m('max')+m('min'))/2;s=r/r.sum()
        F.append([np.log(r.sum()+5),np.log(w.sum()+1),np.log((r.sum()+5)/(w.sum()+1)),abs(n['lat']),t.mean(),t.max()-t.min(),float((s**2).sum()),float((m('max')-m('min')).mean()),float((s*(np.array(n['dew']))).sum()),float((s*(np.array(n['max']))).sum()),float(np.mean(n['sdmax']))])
    F=np.array(F);la_,lo_=np.radians(la),np.radians(lo)
    def pool(Yv,skip=8):
        L=np.log(Yv);ok=np.isfinite(L);Z=(F-F.mean(0))/F.std(0);X=np.column_stack([np.ones(len(Z)),Z,Z**2,Z[:,1]*Z[:,2],Z[:,2]*Z[:,8],Z[:,3]*Z[:,8]]);A=X[ok];b=np.linalg.solve(A.T@A+np.eye(A.shape[1]),A.T@L[ok]);p=X@b;r=L-p;j=np.flatnonzero(ok);out=p.copy()
        for i in range(len(L)):
            d=6371*2*np.arcsin(np.sqrt(np.sin((la_[j]-la_[i])/2)**2+np.cos(la_[j])*np.cos(la_[i])*np.sin((lo_[j]-lo_[i])/2)**2));w=np.exp(-d/200);w[d<skip]=0;out[i]+=(w@r[j])/(w.sum()+2)
        return np.exp(out)
    E=T['even'];now=np.array([(lambda a:[a[1],a[0][1],a[0][2]])(model(N[k]['rain'],N[k]['wet'],1.4)) for k in K]);US=np.array([k[0]=='K' and k.isupper() for k in K]);rel=lambda v,q:f"{100*np.mean((v-E)[q]/E[q],0).round(3)} | {100*np.mean(np.abs(v-E)[q]/E[q],0).round(3)}"
    B={a:np.column_stack([pool(T[a][:,j]) for j in range(3)]) for a in('odd','all')}
    W=np.array([.8,.5,.35]);mix=lambda a:np.where(np.isfinite(T[a]),np.exp(W*np.log(np.where(np.isfinite(T[a]),T[a],1))+(1-W)*np.log(B[a])),B[a])
    for nm,q in(('all',own),('outside the US',own&~US)):
        print(nm,q.sum(),'typical size',E[q].mean(0).round(1),'\n  percent bias | miss, against hidden even years: usual yearly wettest day, 1 in 20, 1 in 50')
        for a,v in(('power 1.4 everywhere',now),('real odd years',T['odd']),('pool only',B['odd']),('own + pool',mix('odd'))): print('   ',a.ljust(22),rel(v,q))
    # the power for each place that fits the usual yearly wettest day and the 1-in-20-year day best together
    G=np.linspace(.75,2.6,38);H=[];M=[]
    TG=mix('odd')
    for i,k in enumerate(K):
        c=np.array([(lambda a:[a[1],a[0][1],a[0][2]])(model(N[k]['rain'],N[k]['wet'],h)) for h in G]);h=float(np.interp(np.log(TG[i,0]*TG[i,1]),np.log(c[:,0]*c[:,1]),G));H.append(h);M.append([np.interp(h,G,c[:,j]) for j in range(3)])
    H=np.array(H);M=np.array(M);print('fitted power',np.percentile(H,[2,25,50,75,98]).round(2))
    for nm,q in(('all',own),('outside the US',own&~US)): print('    power by place',nm,rel(M,q))
    if 'write' in sys.argv:       # from all the years
        TG=mix('all');SITE=sys.argv[sys.argv.index('write')+1]
        for i,(d,k,_,_) in enumerate(P):
            c=[model(N[k]['rain'],N[k]['wet'],h) for h in G];h=float(np.interp(np.log(TG[i,0]*TG[i,1]),[np.log(q[1]*q[0][1]) for q in c],G));f=f'{SITE}/data/{d}/{k}.json';o=json.load(open(f));o['numbers']['heavy']=round(h,3);json.dump(o,open(f,'w'),separators=(',',':'),ensure_ascii=False)
    pickle.dump(dict(K=K,H=H,M=M,T=T,B=B,mixall=mix('all'),mixodd=TG),open(R+'/build/rainpool.pkl','wb'))
