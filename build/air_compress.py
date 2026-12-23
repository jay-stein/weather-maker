"""How few numbers can hold a city's climate? Profiles from odd years are squeezed to k values each (principal components learnt from OTHER airports),
unpacked, simulated, and compared with the even years. usage: air_compress.py ROOT make|score N"""
import sys,json,pickle,numpy as np,pandas as pd,glob
R,mode=sys.argv[1:3];n=int(sys.argv[3]) if len(sys.argv)>3 else 200
T=pickle.load(open(R+'/air/truth.pkl','rb'));C=pd.read_pickle(R+'/air/cand.pkl').set_index('ICAO');RA=json.load(open(R+'/air/rain.json'));L=json.load(open(R+'/build/library.json'));S=pd.read_csv(R+'/code/stations.csv').set_index('key')
lib=S.loc[[c['key'] for c in L['cities']]]
P={k:json.load(open(f'{R}/air/n/{k}.json')) for k in T}
far=lambda k:np.hypot((lib.lat-C.la[k])*111,(lib.lon-C.lo[k])*111*np.cos(np.radians(C.la[k]))).min()>100
good=[k for k in sorted(T) if P[k]['cover']>=.8 and P[k]['jump']<2.5];test=[k for k in good if far(k)];rng=np.random.default_rng(5);test=sorted(rng.permutation(test)[:n]);train=[k for k in good if k not in set(test)]
Q=['max','min','sdmax','sdmin','skmax','skmin','lag','drop','dew','sddew','windlow','windhigh','windk'];one=['lat','peak','yearsd']
f={'sdmax':np.log,'sdmin':np.log,'sddew':np.log,'windlow':lambda v:np.log(np.maximum(v,.1)),'windhigh':lambda v:np.log(np.maximum(v,.1)),'windk':np.log};g={k:np.exp for k in f}
def vec(k,w):
    d=P[k][w];return np.r_[[f.get(q,lambda v:v)(np.array(d[q],float)) for q in Q]].ravel().tolist()+np.log(np.array(RA[k]['rain'])+2).tolist()+np.sqrt(RA[k]['wet']).tolist()+list(d['sunby'][2])+[d[o] for o in one]
def unvec(v,k):
    v=np.array(v);d={q:np.round(g.get(q,lambda u:u)(v[i*12:i*12+12]),3).tolist() for i,q in enumerate(Q)};d.update({o:float(x) for o,x in zip(one,v[-3:])});d['noon']=P[k]['odd']['noon']
    d['max']=np.maximum(d['max'],np.array(d['min'])+1).tolist();d['lag']=np.clip(d['lag'],0,.95).tolist();d['yearsd']=max(0,d['yearsd']);return d
V0={k:vec(k,'odd') for k in good};bad=[k for k in good if not np.isfinite(V0[k]).all()];print('left out, gaps in odd years:',len(bad));test=[k for k in test if k not in bad];train=[k for k in train if k not in bad]
X=np.array([V0[k] for k in train]);mu,sd=X.mean(0),X.std(0);wt=np.ones(X.shape[1]);wt[:24]=4      # averages of days and nights matter most
U,s,V=np.linalg.svd((X-mu)/sd*wt,full_matrices=False);print(len(good),'good airports,',len(test),'tested,',len(train),'to learn from;',X.shape[1],'numbers each; variance held by',{k:round(float((s[:k]**2).sum()/(s**2).sum()),3) for k in(3,5,10,20,40,80)})
sets={}
for k in test:
    v=np.array(vec(k,'odd'));z=(v-mu)/sd*wt;sets[k+'|all']=unvec(v,k)
    for m in(5,10,20,40,80): sets[f'{k}|{m}']=unvec((V[:m].T@(V[:m]@z))/wt*sd+mu,k)
    b=mu.copy();b[:24]=v[:24];b[-3]=v[-3];sets[k+'|avg']=unvec(b,k)     # only the 24 monthly averages; everything else the world's usual
if mode=='make': json.dump(sets,open('/tmp/sets.json','w'));print(len(sets))
else:
    sys.path.insert(0,R+'/code');import air_truth as A
    W={};[W.update(json.load(open(q))) for q in glob.glob('/tmp/sets.out.*')];rows=[]
    M=lambda n:pd.date_range('2001-01-01',periods=n).month.to_numpy()-1
    def cmp(a,b): return dict(high=np.abs(a['max']-b['max']).mean(),low=np.abs(a['min']-b['min']).mean(),day=np.sqrt(((a['prof']-b['prof'])**2).mean()),spread=abs(a['sdmax']-b['sdmax']),hot=abs(a['p99']-b['p99']),cold=abs(a['p01']-b['p01']),hwd=a['hw']-b['hw'],hw=abs(a['hw']-b['hw']),cw=abs(a['cw']-b['cw']),hwmean=a['hw'],hwtrue=b['hw'],jumps=a['jumps'],jumpstrue=b['jumps'])
    for q,(hi,lo,p) in W.items():
        k,m=q.split('|');hi,lo=np.array(hi),np.array(lo);t=T[k];gap=np.resize(np.unpackbits(t['gap'])[:5479].astype(bool),len(hi));hi[gap]=np.nan;lo[gap]=np.nan
        a=A.summary(hi,lo,M(len(hi)),th=t['th'],tc=t['tc']);a['prof']=np.array(p);rows.append(dict(m=m,k=k,**cmp(a,t['even'])))
    for k in test: rows.append(dict(m='real odd years',k=k,**cmp(T[k]['odd'],T[k]['even'])))
    D=pd.DataFrame(rows);D.to_pickle(R+'/air/compress.pkl');print(D.drop(columns='k').groupby('m').mean().loc[['5','10','20','40','80','all','avg','real odd years']].round(2).to_string())
