"""Warming at every place since 1950, from Berkeley Earth's monthly land temperatures (1 degree grid, CC BY 4.0). usage: since.py ROOT GRID.nc SITE [write]
Adds `since` to each place's file: one number a year, 1950 to 2024, hundredths of a degree against the 1951-1980 average. Also compares it with the cities' own long station records."""
import sys,json,glob,numpy as np,netCDF4
R,F,SITE=sys.argv[1:4];d=netCDF4.Dataset(F);t=d['time'][:].filled();q=(t>=1950)&(t<2025);A=np.ma.filled(d['temperature'][q].astype(float),np.nan).reshape(75,12,180,360)
la,lo=d['latitude'][:].filled(),d['longitude'][:].filled();have=np.isfinite(A).all(1);Y=np.where(have,np.nanmean(A,1),np.nan);full=np.isfinite(Y).all(0)
def at(a,o):
    j=np.interp(a,la,np.arange(180));i=(o-lo[0])%360;s=w=0
    for y in(int(j),min(int(j)+1,179)):
        for x in(int(i)%360,(int(i)+1)%360):
            k=(1-abs(j-y))*(1-min(abs(i-x),360-abs(i-x)))
            if full[y,x] and k>0: s=s+k*Y[:,y,x];w+=k
    if w>.05: return s/w,0
    gy,gx=np.where(full);D=np.hypot((la[gy]-a),((lo[gx]-o+180)%360-180)*np.cos(np.radians(a)));b=D.argmin();return Y[:,gy[b],gx[b]],D[b]*111
far=[];C=[];n=0;W=[];yrs=np.arange(1950,2025)
for f in sorted(glob.glob(SITE+'/data/city/*.json')+glob.glob(SITE+'/data/air/*.json')):
    j=json.load(open(f));v,km=at(j['lat'],j['lon']);v=v-v[1:31].mean()
    if km>400: j.pop('since',None);far.append((j['key'],round(km)))
    else:
        j['since']=[int(round(x*100)) for x in v];W.append(v[-10:].mean());far+= [(j['key'],round(km))] if km>120 else []
        h=j.get('history')
        if h and h['years']:
            y=np.array(h['years']);m=(np.array(h['tmax'],float)+np.array(h['tmin'],float))/2;e=(y>=1951)&(y<=1980);l=(y>=2015)&(y<=2024)
            if e.sum()>=20 and l.sum()>=8: k=(y>=1950)&(y<=2024);u=v[y[k]-1950];C.append((j['name'],m[l].mean()-m[e].mean(),v[-10:].mean(),np.corrcoef(u,m[k])[0,1]))
    if 'write' in sys.argv: json.dump(j,open(f,'w'),separators=(',',':'),ensure_ascii=False)
    n+=1
print(n,'warming 2015-24 against 1951-80:',np.percentile(W,[1,25,50,75,99]).round(2),'none or far',len(far),far[:20])
a=np.array([c[1:] for c in C],float);print(len(C),'stations: average warming',a[:,0].mean().round(2),'grid',a[:,1].mean().round(2),'typical gap',np.median(abs(a[:,0]-a[:,1])).round(2),'median corr',np.median(a[:,2]).round(2));print([c for c in C if c[0] in('Perth','Sydney','Brisbane','New York','Tokyo','Phoenix','Darwin')])
