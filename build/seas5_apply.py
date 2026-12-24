"""Adds the European Centre's SEAS5 runs to the season-ahead report. Run after season_data.py. usage: seas5_apply.py SITE SEAS5DIR YEAR
SEAS5DIR holds eYEAR.npz from seas5_runs.py for the start YEAR and the eight years before. Each run is compared with the average of those eight years' forecasts.
Adds 51 temperatures (tenths of a degree) and 51 rains (percent, halved) to each place's bytes in data/season/, and writes data/europe.json for places within 27 degrees of the equator:
three monthly temperature leans (hundredths of a degree) and the season's rain lean (percent). Running it twice is safe."""
import sys,json,os,numpy as np
S,E,Y=sys.argv[1],sys.argv[2],int(sys.argv[3]);C=[np.load(f'{E}/e{y}.npz') for y in range(Y-8,Y+1)];la,lo=C[0]['lat'],C[0]['lon']
T=C[8]['t']-np.mean([c['t'].mean(0) for c in C[:8]],0);P0=np.mean([c['p'].mean((0,1)) for c in C[:8]],0);P=C[8]['p'].mean(1);n=len(T);assert n==51
def at(F,y,x):
    i=int(np.clip(np.floor(la[0]-y),0,178));u=float(np.clip(la[0]-y-i,0,1));q=(x-lo[0])%360;j=int(q)%360;v=q-int(q);k=(j+1)%360;return (1-u)*((1-v)*F[...,i,j]+v*F[...,i,k])+u*((1-v)*F[...,i+1,j]+v*F[...,i+1,k])
o={c['key']:(c['lat'],c['lon']) for c in json.load(open(S+'/data/cities.json'))['cities']};o.update({a[0]:(a[4],a[5]) for a in json.load(open(S+'/data/airports.json')) if a[0] not in o})
m=json.load(open(S+'/data/season/meta.json'));BASE=790;out={}
for f in range(0,len(m['keys']),64):
    p=f'{S}/data/season/p{f//64}.bin';b=open(p,'rb').read();R=[]
    for i,k in enumerate(m['keys'][f:f+64]):
        t=at(T,*o[k]);r=at(P,*o[k])/max(at(P0,*o[k]),.02);R.append(b[i*m['size']:i*m['size']+BASE]+np.clip(np.round(t.mean(1)*10),-127,127).astype('i1').tobytes()+np.clip(np.round(r*50),0,255).astype('u1').tobytes())
        if abs(o[k][0])<27: out[k]=[int(round(100*v)) for v in t.mean(0)]+[int(round(100*np.clip(r.mean()-1,-.6,1)))]
    open(p,'wb').write(b''.join(R))
m['size']=BASE+2*n;m['europe']={'runs':n,'start':f'1 November {Y}'};json.dump(m,open(S+'/data/season/meta.json','w'),separators=(',',':'));json.dump(out,open(S+'/data/europe.json','w'),separators=(',',':'))
print(m['size'],len(out),os.path.getsize(S+'/data/europe.json'),{k:out.get(k) for k in('singapore','darwin','nairobi','lima','bogota')})
