"""Does a bigger library help? Airports kept out of every library: odd-year profile, simulated, against even years. usage: lib_test.py ROOT make N | score name ..."""
import sys,json,glob,pickle,numpy as np,pandas as pd
R=sys.argv[1];sys.path.insert(0,R+'/code');import air_truth as A
P=lambda k:json.load(open(f'{R}/air/n/{k}.json'));held=lambda k:sum(map(ord,k))%5==0
if sys.argv[2]=='make':
    S=json.load(open(R+'/build/air_sets.json'));T=pickle.load(open(R+'/air/truth.pkl','rb'));C=pd.read_pickle(R+'/air/cand2.pkl').set_index('ICAO');L=pd.read_csv(R+'/code/stations.csv');L=L[L.lib==1];K=[]
    for k in sorted(S):
        if not held(k) or k not in T: continue
        j=P(k)
        if j['cover']>=.8 and (j['jump'] or 9)<1.6 and np.hypot((L.lat-C.la[k])*111,(L.lon-C.lo[k])*111*np.cos(np.radians(C.la[k]))).min()>80: K.append(k)
    # half at random, half the most unusual climates, so the rare kinds are seen too
    rng=np.random.default_rng(3);n=int(sys.argv[3]);q=['max','min','sdmax','sdmin','skmax','skmin','lag','drop','sddew','sun'];X=np.array([np.r_[[np.roll(S[k]['numbers'][a],0 if S[k]['numbers']['lat']>=0 else 6) for a in q]].ravel() for k in K]);X=(X-X.mean(0))/X.std(0);odd=(X**2).mean(1);o=np.argsort(-odd)
    pick=[K[i] for i in o[:len(K)//4]];pick=sorted(rng.permutation(pick)[:n//2]);rest=sorted(rng.permutation([k for k in K if k not in pick])[:n-n//2]);out={}
    for t,l in(('odd',pick),('any',rest)):
        for k in l:
            d=P(k)['odd']
            if all(np.isfinite(np.array(d[a],float)).all() for a in q[:8]): out[k+'|'+t]={a:d[a] for a in q[:8]+['lat','peak','yearsd','noon']}
    json.dump(out,open('/tmp/lt.json','w'));print(len(K),'could be tested,',len(out),'picked')
else:
    T=pickle.load(open(R+'/air/truth.pkl','rb'));rows=[]
    M=lambda n:pd.date_range('2001-01-01',periods=n).month.to_numpy()-1
    def cmp(a,b): return dict(high=np.abs(a['max']-b['max']).mean(),low=np.abs(a['min']-b['min']).mean(),day=np.sqrt(((a['prof']-b['prof'])**2).mean()),shape=np.sqrt((((a['prof']-a['prof'].mean(1,keepdims=True))-(b['prof']-b['prof'].mean(1,keepdims=True)))**2).mean()),hot=abs(a['p99']-b['p99']),cold=abs(a['p01']-b['p01']),lag=abs(a['lag']-b['lag']),hw=abs(a['hw']-b['hw']),cw=abs(a['cw']-b['cw']),hwbias=a['hw']-b['hw'],cwbias=a['cw']-b['cw'],long=abs(a['long']-b['long']),jump=abs(a['jumps']-b['jumps']),jumpbias=a['jumps']-b['jumps'])
    ks=set()
    for m in sys.argv[3:]:
        for f in glob.glob(f'/tmp/{m}.out.*'):
            for q,(hi,lo,p) in json.load(open(f)).items():
                k,t=q.split('|');ks.add((k,t));hi,lo=np.array(hi),np.array(lo);t0=T[k];gap=np.resize(np.unpackbits(t0['gap'])[:5479].astype(bool),len(hi));hi[gap]=np.nan;lo[gap]=np.nan;a=A.summary(hi,lo,M(len(hi)),th=t0['th'],tc=t0['tc']);a['prof']=np.array(p);rows.append(dict(set=t,m=m,**cmp(a,t0['even'])))
    for k,t in ks: rows.append(dict(set=t,m='~real',**cmp(T[k]['odd'],T[k]['even'])))
    pd.set_option('display.width',220);print(pd.DataFrame(rows).groupby(['set','m']).mean().round(2).to_string())
