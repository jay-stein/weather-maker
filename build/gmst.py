"""Global warming by year (deg C above 1850-1900) to 2150: a two-layer energy balance model driven by the
CMIP6/RCMIP forcing for each SSP, tuned so that it lands on the IPCC AR6 assessed values and 5-95% ranges."""
import sys,os,json,numpy as np,pandas as pd,fair.SSPs as P
from scipy.optimize import least_squares
c=pd.read_csv(os.path.dirname(P.__file__)+'/data/rcmip-radiative-forcing-annual-means-5-1-0-ssp-only.csv')
c=c[(c.Variable=='Effective Radiative Forcing')&(c.Region=='World')].set_index('Scenario')
yrs=np.arange(1750,2151);SC=['ssp126','ssp245','ssp370','ssp585']
F={s:c.loc[s,[str(y) for y in yrs]].astype(float).interpolate().to_numpy() for s in SC}
def run(f,lam,gam,C,Cd,k):
    T=D=0;o=[]
    for x in f:
        for _ in range(4):
            h=gam*(T-D);T+=(k*x-lam*T-h)/C/4;D+=h/Cd/4
        o.append(T)
    o=np.array(o);return o-o[(yrs>=1850)&(yrs<=1900)].mean()
W=[(2021,2040),(2041,2060),(2081,2100)]
# IPCC AR6 WGI SPM Table SPM.1: best, low, high
A={'ssp126':[(1.5,1.2,1.8),(1.7,1.3,2.2),(1.8,1.3,2.4)],'ssp245':[(1.5,1.2,1.8),(2.0,1.6,2.5),(2.7,2.1,3.5)],
   'ssp370':[(1.5,1.2,1.8),(2.1,1.7,2.6),(3.6,2.8,4.6)],'ssp585':[(1.6,1.3,1.9),(2.4,1.9,3.0),(4.4,3.3,5.7)]}
out={'years':[2000,2150]}
G={}
for j,n in enumerate(('best','low','high')):
    def res(p):
        r=[]
        for s in SC:
            t=run(F[s],p[0],p[1],8.,p[2],p[3]);r+=[t[(yrs>=a)&(yrs<=b)].mean()-A[s][i][j] for i,(a,b) in enumerate(W)]
        if j==0: r.append(2*(t[(yrs>=2011)&(yrs<=2020)].mean()-1.09))
        return r
    q=least_squares(res,[1.2,.7,100,.9],bounds=([.4,.3,40,.5],[2.6,1.6,300,1.5]))
    G[n]={s:run(F[s],q.x[0],q.x[1],8.,q.x[2],q.x[3]) for s in SC};print(n,q.x.round(2),'worst misfit',abs(np.array(res(q.x))).max().round(2),'ECS~',round(3.93/q.x[0]*q.x[3],1))
k=yrs>=2000
for s in SC:
    b=G['best'][s];print(s,{y:[round(float(G[n][s][yrs==y][0]),2) for n in('low','best','high')] for y in(2024,2050,2100,2150)})
    out[s]={n:G[n][s][k].round(3).tolist() for n in G}
json.dump(out,open(sys.argv[1]+'/build/gmst.json','w'),separators=(',',':'))
