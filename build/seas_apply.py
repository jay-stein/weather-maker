"""Writes data/outlook.json: how much warmer than their own average for the last eight years the December 2026 CFSv2 forecasts are, January to September 2027, in hundredths of a degree, for each place.
usage: seas_apply.py SITE SEAS   (the forecasts come from cfs_get.py)"""
import sys,json,glob,os,numpy as np
S,D=sys.argv[1:3];C=[np.load(f'{D}/c{y}.npz') for y in range(2018,2027)];la,lo=C[0]['lat'],C[0]['lon'];A=C[8]['t']-np.mean([c['t'] for c in C[:8]],0)
A=(np.roll(A,1,2)+A*2+np.roll(A,-1,2))/4;B=A.copy();B[:,1:-1]=(A[:,:-2]+2*A[:,1:-1]+A[:,2:])/4   # a light smoothing, about 100 km
o={}
for c in json.load(open(f'{S}/data/cities.json'))['cities']: o[c['key']]=(c['lat'],c['lon'])
for a in json.load(open(f'{S}/data/airports.json')): o[a[0]]=(a[4],a[5])
def at(y,x):
    i=int(np.clip(np.searchsorted(-la,-y)-1,0,len(la)-2));u=float(np.clip((la[i]-y)/(la[i]-la[i+1]),0,1));x=x%360;d=360/len(lo);j=int(x//d)%len(lo);v=x/d-int(x//d);k=(j+1)%len(lo)
    return (1-u)*((1-v)*B[:,i,j]+v*B[:,i,k])+u*((1-v)*B[:,i+1,j]+v*B[:,i+1,k])
out={k:[int(round(100*v)) for v in at(*p)] for k,p in o.items()}
json.dump(out,open(f'{S}/data/outlook.json','w'),separators=(',',':'));print(len(out),{k:out[k] for k in('perth','darwin','lima') if k in out},os.path.getsize(f'{S}/data/outlook.json'))
