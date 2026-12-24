"""Writes data/outlook.json: how much warmer than their own average for the eight years before the newest CFSv2 forecasts are, in hundredths of a degree, for each place and each month of the outlook year. Months not covered are null, and months already past keep the last forecast made for them.
usage: seas_apply.py SITE FORECASTS YEAR MONTH OUTLOOKYEAR   YEAR and MONTH are when the newest forecasts started. FORECASTS holds cYEAR.npz for that year and the eight before, all from the same month (cfs_get.py)."""
import sys,json,os,numpy as np
S,D=sys.argv[1:3];Y,M0,YO=map(int,sys.argv[3:6]);C=[np.load(f'{D}/c{y}.npz') for y in range(Y-8,Y+1)];la,lo=C[0]['lat'],C[0]['lon'];A=C[8]['t']-np.mean([c['t'] for c in C[:8]],0)
assert min(c['n'].min() for c in C)>=36,'too many forecast runs are missing'
A=(np.roll(A,1,2)+A*2+np.roll(A,-1,2))/4;B=A.copy();B[:,1:-1]=(A[:,:-2]+2*A[:,1:-1]+A[:,2:])/4   # a light smoothing, about 100 km
o={}
for c in json.load(open(f'{S}/data/cities.json'))['cities']: o[c['key']]=(c['lat'],c['lon'])
for a in json.load(open(f'{S}/data/airports.json')): o[a[0]]=(a[4],a[5])
def at(y,x):
    i=int(np.clip(np.searchsorted(-la,-y)-1,0,len(la)-2));u=float(np.clip((la[i]-y)/(la[i]-la[i+1]),0,1));x=x%360;d=360/len(lo);j=int(x//d)%len(lo);v=x/d-int(x//d);k=(j+1)%len(lo)
    return (1-u)*((1-v)*B[:,i,j]+v*B[:,i,k])+u*((1-v)*B[:,i+1,j]+v*B[:,i+1,k])
f=f'{S}/data/outlook.json';old=json.load(open(f));out={}
for k,p in o.items():
    v=(old.get(k) or [])+[None]*12;v=v[:12]
    for i,t in enumerate(at(*p)):
        n=(Y-YO)*12+M0+i   # which month of the outlook year, from 0
        if 0<=n<12: v[n]=int(round(100*t))
    out[k]=v
json.dump(out,open(f,'w'),separators=(',',':'));print(len(out),{k:out[k] for k in('perth','darwin','lima')},os.path.getsize(f))
