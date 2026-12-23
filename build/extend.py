"""After 2100 most models stop. Bend the simple-model extension towards the seven CMIP6 models that ran on to 2150
(SSP1-2.6 and SSP5-8.5). SSP3-7.0 has no long runs: it uses the SSP5-8.5 correction; SSP2-4.5 uses the average of the two."""
import sys,json,numpy as np
R=sys.argv[1];z=np.load(R+'/data/longrun.npz');G=json.load(open(R+'/build/gmst.json'));k=[str(a) for a in z['k']]
def growth(g): b=g[:20].mean();return (g[116:136].mean()-b)/(g[66:86].mean()-b)
M={e:float(np.median([growth(z['g'][i]) for i,q in enumerate(k) if q.endswith(e) and np.isfinite(z['g'][i]).all()])) for e in('ssp126','ssp585')}
print('models',M,[growth(z['g'][i]).round(2) for i,q in enumerate(k) if q.endswith('ssp585') and np.isfinite(z['g'][i]).all()])
add={}
for n in('low','best','high'):
    for e in('ssp126','ssp585','ssp370','ssp245'):
        t=np.array(G[e][n]);u=t[15:];d=u[66:86].mean()-u[:20].mean()
        if e in M: add[e]=M[e]-growth(u)
        f=add[e] if e in M else add['ssp585'] if e=='ssp370' else (add['ssp126']+add['ssp585'])/2
        y=np.arange(2000,2151);t=t+f*d*np.clip((y-2095)/45,0,None)
        G[e][n]=t.round(3).tolist();print(n,e,'add',round(f*d,2),'2100',t[100].round(2),'2150',t[150].round(2))
json.dump(G,open(R+'/build/gmst.json','w'),separators=(',',':'))
