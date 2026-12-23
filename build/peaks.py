"""Each place's own strong wind days. usage: peaks.py ROOT [write]
Compares the levels the recorded daily peaks reach (gustreal.py) with the model's (gustrun.js, LEVELS=1) and writes numbers.peaks: levels and factors for wind and gust.
Airports that rarely report gusts take the gust factors that their own wind record and their neighbours suggest; that step is tested on airports that do report them."""
import sys,json,glob,pickle,os,numpy as np
R=sys.argv[1];M={k:v for f in glob.glob(R+'/build/wind/peak.[0-9]') for k,v in json.load(open(f)).items()};T=json.load(open(R+'/build/wind/realpeak.json'));G=pickle.load(open(R+'/build/wind/gust.pkl','rb'))['g']
C=json.load(open(R+'/v6/site/data/cities.json'))['cities'];A=json.load(open(R+'/v6/site/data/airports.json'));P={c['key']:(c['lat'],c['lon']) for c in C};P.update({a[0]:(a[4],a[5]) for a in A})
# Some airports (many in India) file gusts in the wrong unit. A yearly gust more than 2.3 times the strongest steady wind is not believed.
bad=lambda t:max(t['g'][3]/max(t['v'][3],1),t['g'][4]/max(t['v'][4],1))>2.3
def ratio(m,t):
    m,t=np.array(m),np.array(t);t[3]=min(t[3],1.15*t[4]);r=np.log(np.maximum(t,.5)/np.maximum(m,.5));r[3]=.7*(r[3]+r[4])/2+.3*r[2];return np.clip(r[:4],-.6,.6)
K=[k for k in M if k in P];n=len(K);V=np.full((n,4),np.nan);Y=np.full((n,4),np.nan)
for i,k in enumerate(K):
    t=T.get(k,{}).get('all')
    if t and t['v']: V[i]=ratio(M[k]['v'],t['v'])
    if t and t['g'] and k in G and not bad(t): Y[i]=ratio(M[k]['g'],t['g'])
la,lo=np.radians(np.array([P[k] for k in K])).T;X=np.c_[np.cos(la)*np.cos(lo),np.cos(la)*np.sin(lo),np.sin(la)]
def near(i,ok,F,L,own=False):
    D=6371*np.arccos(np.clip(X[ok]@X[i],-1,1));w=np.exp(-D/L)
    if not own: w[ok==i]=0
    return (w@F[ok]+.15*np.median(F[ok],0))/(w.sum()+.15)
okv=np.flatnonzero(np.isfinite(V).all(1));V2=V.copy()
for i in np.flatnonzero(~np.isfinite(V).all(1)): V2[i]=near(i,okv,V,250)
okg=np.flatnonzero(np.isfinite(Y).all(1));B=[np.polyfit(V2[okg,j],Y[okg,j],1) for j in range(4)];fit=lambda v:np.stack([np.polyval(B[j],v[...,j]) for j in range(4)],-1);E=np.full((n,4),np.nan);E[okg]=Y[okg]-fit(V2[okg])
pred=np.array([fit(V2[i])+near(i,okg,E,250) for i in range(n)]);e=lambda a:np.median(abs(np.exp(a[okg])-1),0).round(3)
print(n,'places; own wind',len(okv),'own gusts',len(okg));print('airports with gusts hidden, miss at 50/90/98/yearly: no correction',e(Y),'from wind and neighbours',e(Y-pred))
print('wind factors 5,50,95% at the yearly peak',np.exp(np.percentile(V2[:,3],[5,50,95])).round(2),'gust',np.exp(np.percentile(np.where(np.isfinite(Y),Y,pred)[:,3],[5,50,95])).round(2))
if len(sys.argv)>2:
    S=R+'/v6/site/data/'
    for i,k in enumerate(K):
        f=next(p for p in(S+f'city/{k}.json',S+f'air/{k}.json') if os.path.exists(p));j=json.load(open(f));lv=lambda a:np.maximum.accumulate(np.array(M[k][a][:4])+np.arange(4)*.05).round(1).tolist();y=Y[i] if np.isfinite(Y[i]).all() else pred[i]
        j['numbers']['peaks']=dict(wind=[lv('v'),np.exp(V2[i]).round(3).tolist()],gust=[lv('g'),np.exp(y).round(3).tolist()]);open(f,'w').write(json.dumps(j,separators=(',',':'),ensure_ascii=False))
    print('written')
