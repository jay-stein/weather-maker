"""Are the odds right? Counts how often real years beat the level the page calls 1 in N. usage: freak_score.py ROOT real.pkl SIM_PREFIX PARTS"""
import sys,json,pickle,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore')
R,F,O,P=sys.argv[1:5];real=pickle.load(open(F,'rb'));S={};[S.update(json.load(open(f'{O}.{i}'))) for i in range(int(P))]
T=pd.date_range('1950-01-01','2025-12-31');Y=T.year.to_numpy();W=[(1951,1980),(1995,2024)];N=[2,5,10,20,50,100]
def yearly(x):
    o={};ok=np.isfinite(x);d=pd.DataFrame(x,columns=['hi','lo','rain'])
    for r in(1,2,3,5,7):
        for n,s in(('hot',d.hi.rolling(r).min()),('cold',d.lo.rolling(r).max()),('wet',d.rain.rolling(r).sum())):
            q=ok[:,{'hot':0,'cold':1,'wet':2}[n]];g=s.groupby(Y);v=g.min() if n=='cold' else g.max();c=pd.Series(q).groupby(Y).sum();o[f'{n}{r}']=v.where(c>=(345 if n!='wet' else 350))
    return o
D={k:yearly(real[k]) for k in S}
def beat(ev,shift=False,sel=None):
    out=[]
    for i,(a,b) in enumerate(W):
        c=np.zeros(len(N));e=np.zeros(len(N));bias=[]
        for k in(sel or S):
            m=np.array(S[k][i][ev]);x=D[k][ev].loc[a:b].dropna().to_numpy()
            if len(x)<18 or abs(m).max()>900: continue
            s=-1 if ev[:4]=='cold' else 1;z=np.quantile(s*m,[1-1/n for n in N])
            both=np.concatenate([D[k][ev].loc[p:q].dropna().to_numpy() for p,q in W])
            if shift:   # take off the usual gap between the gauge and the page, both periods together, to test the shape and the change alone
                gap=np.median(both)-np.median(np.concatenate([S[k][0][ev],S[k][1][ev]]));z=z+s*gap if ev[:3]!='wet' else z*(np.median(both)/np.median(np.concatenate([S[k][0][ev],S[k][1][ev]])))
            c+=(s*x[:,None]>z).sum(0);e+=len(x)/np.array(N);bias.append(np.median(x)-np.median(m))
        out.append((c/e,np.mean(bias),len(bias)))
    return out
print('real count / claimed count for 1 in',N)
for ev in('hot1','hot3','hot5','cold1','cold3','wet1','wet3'):
    for sh in(False,True):
        for w,(r,b,n) in zip(W,beat(ev,sh)): print(f'{ev:6}{"gap off" if sh else "as is":8}{w[0]}-{w[1]} places {n}',' '.join(f'{v:.2f}' for v in r),f'gap {b:+.2f}')
