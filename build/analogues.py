"""Climate twins: which place today has the climate another place is projected to have? Monthly highs, lows and rain are matched, months counted from midwinter. usage: analogues.py ROOT YEAR PATH city ..."""
import sys,json,glob,numpy as np
R,y,path=sys.argv[1],int(sys.argv[2]),sys.argv[3];G=json.load(open(R+'/site/data/gmst.json'))[path]['best'];w=lambda a,b:np.mean(G[a-2000:b-1999])
D={}
for c in json.load(open(R+'/site/data/cities.json'))['cities']: d=json.load(open(f"{R}/site/data/city/{c['key']}.json"));D[c['key']]=(c['name']+', '+c['country'],d)
A=json.load(open(R+'/build/air_sets.json'))
for r in json.load(open(R+'/site/data/airports.json')): D[r[0]]=(r[1]+', '+r[3],A[r[0]])
K=list(D)
def v(d,g): n=d['numbers'];s=0 if n['lat']>=0 else 6;f=lambda q:np.roll(q,s);p=np.array(n['rain'])*np.exp(np.array(d['rain']['month'])*g);return np.r_[f(np.array(n['max'])+np.array(d['warm']['max'])*g),f(np.array(n['min'])+np.array(d['warm']['min'])*g),6*np.sqrt(f(p)+5)/2]
X=np.array([v(D[k][1],w(2026,2026)-w(2010,2024)) for k in K]);la=np.array([D[k][1]['lat'] for k in K]);lo=np.array([D[k][1]['lon'] for k in K])
def gap(t): return np.sqrt(((X-t)**2).mean(1))
own=[]
for i in range(len(K)):
    g=gap(X[i]);g[np.hypot((la-la[i])*111,((lo-lo[i]+180)%360-180)*111*np.cos(np.radians(la[i])))<60]=9e9;own.append(g.min())
print('typical distance to closest other place today',np.median(own).round(2),'90%',np.quantile(own,.9).round(2))
for c in sys.argv[4:]:
    d=D[c][1];t=v(d,w(y,y)-w(2010,2024));g=gap(t);o=np.argsort(g)[:4];print(D[c][0],y,'| own today',g[K.index(c)].round(1),'|','; '.join(f'{D[K[i]][0]} {g[i]:.1f}' for i in o))
