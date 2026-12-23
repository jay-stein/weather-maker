import sys;R,B,Y=sys.argv[1:4];sys.path.insert(0,R+'/pkg')
import numpy as np,pandas as pd,subprocess,os
from tempsim import validate as v
from concurrent.futures import ProcessPoolExecutor
S=pd.read_csv(R+'/code/stations.csv').set_index('key');HELD=['sydney','london','newyork','moscow']
C=sys.argv[4:] or list(S.index[S.page==1]);os.makedirs(B+'/sim',exist_ok=True)
def st(d):
    a=v.monthly_stats(d);D=v.daily(d)
    x={'p99':D['max'].quantile(.99),'p01':D['min'].quantile(.01),'hi':D['max'].max(),'lo':D['min'].min(),'step':v.half_hour_steps(d)['inside_sd'],'mid':v.half_hour_steps(d)['midnight_sd']}
    return a,x,v.profile(d)
def f(c):
    subprocess.run(['node',R+'/code/run_engine.js',B,B+'/sim',Y,c],check=True)
    s=np.fromfile(f'{B}/sim/{c}.f32','<f4').reshape(-1,48).astype(float);s=pd.DataFrame(s,index=pd.date_range('2001-01-01',periods=len(s)))
    z=np.load(f'{R}/data/w/{c}.npz');d=pd.DataFrame(z['x'].astype(float),index=pd.date_range(str(z['start']),periods=len(z['x'])))
    o,e=d.copy(),d.copy();o[d.index.year%2==0]=np.nan;e[d.index.year%2==1]=np.nan
    (a,x,p),(b,y,q),(g,w,r)=st(s),st(e),st(o);out=[]
    for n,(A,X,P) in(('sim',(a,x,p)),('real',(g,w,r))):
        t=(A-b).abs().mean();t['profile']=np.sqrt(((P-q)**2).mean().mean());
        for k in x:t[k]=X[k]
        t['falls']=A.big_falls.mean();t['rises']=A.big_rises.mean();out.append(t.rename((c,n)))
    t=out[0]*np.nan
    for k in y:t[k]=y[k]
    t['falls']=b.big_falls.mean();t['rises']=b.big_rises.mean();out.append(t.rename((c,'target')));return out
if __name__=='__main__':
    with ProcessPoolExecutor(4) as P: r=pd.DataFrame(sum(P.map(f,C),[]))
    r.index=pd.MultiIndex.from_tuples(r.index,names=['city','m']);r.to_pickle(B+'/res.pkl')
    cols=['mean','mean_max','mean_min','sd_max','sd_min','p99_max','p01_min','skew_max','lag1_max','sd_of_monthly_mean','profile','big_falls']
    h=r[r.index.get_level_values(0).isin(HELD)]
    print('HELD-OUT avg\n',h[cols].groupby('m').mean().loc[['sim','real']].round(3).to_string(),'\nALL avg\n',r[cols].groupby('m').mean().loc[['sim','real']].round(3).to_string())
    print(r[['p99','p01','hi','lo','step','mid','falls','rises']].unstack().loc[C].round(3)[['p99','p01','step','mid','falls']].to_string())
