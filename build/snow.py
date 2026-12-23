"""Snow from the simulated rain, temperature and humidity, checked against station snow records. usage: snow.py ROOT
Rain or snow is decided by the wet-bulb temperature, fresh snow is denser when mild, the pack settles, and it melts with every degree above freezing."""
import sys,json,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore');R=sys.argv[1]
from concurrent.futures import ProcessPoolExecutor
G=pd.read_csv(R+'/code/ghcn.csv').set_index('key').id
def wetbulb(t,h): h=np.maximum(h,5);return t*np.arctan(.151977*np.sqrt(h+8.313659))+np.arctan(t+h)-np.arctan(h-1.676331)+.00391838*h**1.5*np.arctan(.023101*h)-4.686035
def rec(k):
    try: d=pd.read_csv(f'{R}/raw/g/d/{G[k]}.csv',dtype=str)
    except Exception: return None
    d.columns=[c.upper() for c in d.columns];d=d[d.ELEMENT.isin(['SNWD','SNOW'])&d.Q_FLAG.isna()&(d.DATE>='19910101')]
    if not len(d): return None
    p=d.assign(v=d.DATA_VALUE.astype(float)/10).pivot_table(index='DATE',columns='ELEMENT',values='v').reindex(columns=['SNWD','SNOW']);p.index=pd.to_datetime(p.index);m=p.index.month;o={}
    # winter years July to June; a missing depth in a winter with many depths counts as none only if the station writes zeros
    y=np.where(m>=7,p.index.year+1,p.index.year);s=p.SNWD
    if s.notna().sum()>1500:
        z=(s==0).sum();g=s.groupby(y);n=g.count();ok=n[n>=(300 if z>200 else 40)].index
        if len(ok)>=8: o['cover']=float(g.apply(lambda v:(v>=2.5).sum())[ok].mean());o['deep']=float(g.max()[ok].mean());o['ny']=len(ok)
    s=p.SNOW
    if s.notna().sum()>2500: g=s.groupby(y);n=g.count();ok=n[n>=300].index;o['fall']=float(g.sum()[ok].mean()) if len(ok)>=8 else None
    return o or None
def model(T,Q,H,P):     # arrays days x 48
    thr,dd,mx,tau,lo=P;t=T.ravel().astype(float);q=Q.ravel().astype(float);tw=wetbulb(t,H.ravel().astype(float));f=1/(1+np.exp((tw-thr)/.35));s=q*f;rho=np.clip(lo-51+51.25*np.exp(np.minimum(t,2)/2.59),50,220);melt=dd/48*np.maximum(t-0.0,0);k=np.exp(-.5/tau)
    n=len(t);W=0.;D=0.;out=np.zeros(n);S=s.tolist();RH=rho.tolist();ME=melt.tolist()
    for i in range(n):
        a=S[i]
        if a==0 and W==0: continue
        W+=a;D+=a/RH[i]*100          # cm
        if W>0:
            r=W/D*100;r2=mx-(mx-r)*k if r<mx else r;m=ME[i];W=W-m
            if W<=1e-3: W=0.;D=0.
            else: D=W/r2*100
        out[i]=D
    d=out.reshape(-1,48)[:,16];return dict(cover=float((d>=2.5).sum()/(len(d)/365.25)),deep=float(np.mean([v.max() for v in np.array_split(np.roll(d,-181),round(len(d)/365.25))])),fall=float(np.maximum(0,(s/rho*100).reshape(-1,48).sum(1)-(melt/rho*100).reshape(-1,48).sum(1)).sum()/(len(d)/365.25)))
def job(a):
    k,PS=a;o=rec(k)
    if not o: return k,None,None
    T=np.fromfile(f'{R}/build/sim/{k}.f32','<f4').reshape(-1,48);H,Q=np.fromfile(f'{R}/build/sim/{k}.wx','<f4').reshape(5,-1,48)[:2];n=365*20
    if np.quantile(T.min(1),.02)>1: return k,None,None
    return k,o,[model(T[:n],Q[:n],H[:n],P) for P in PS]
if __name__=='__main__':
    PS=[(.5,3,300,50,100),(1,3,300,100,100),(.5,3,300,100,120),(.5,2.5,300,100,120),(0,2.5,300,100,120)];K=[k for k in G.index if k in json.load(open(R+'/build/numbers.json'))]
    with ProcessPoolExecutor(2) as p: Z=[z for z in p.map(job,[(k,PS) for k in K]) if z[1]]
    json.dump(Z,open(R+'/build/snowtest.json','w'));print(len(Z),'places with snow records')
    for q in('cover','fall','deep'):
        L=[z for z in Z if z[1].get(q) is not None and max(z[1][q],z[2][0][q])>(3 if q!='deep' else 2)];o=np.array([z[1][q] for z in L]);print(q,len(L),'record mean',o.mean().round(1),[f"{P}: bias {np.mean([z[2][i][q] for z in L]-o):+.1f} miss {np.abs([z[2][i][q] for z in L]-o).mean():.1f}" for i,P in enumerate(PS)])
    for z in Z:
        if z[0] in('moscow','montreal','newyork','sapporo','toronto','chicago','boston','helsinki','oslo','anchorage','kyiv','berlin','london','tokyo','seoul','denver','reykjavik','stockholm'): print(z[0],{a:round(b) for a,b in z[1].items() if b is not None},{a:round(b) for a,b in z[2][1].items()})
