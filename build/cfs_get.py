"""Monthly temperature (2 m) and rain from NOAA's CFSv2 seasonal forecasts started in mid to late December, from NOAA's open data on AWS.
usage: cfs_get.py YEAR OUT.npz   YEAR is the year of the December start. Forty runs (14 to 23 December, four a day), January to September."""
import sys,re,threading,requests,numpy as np,eccodes as ec
from concurrent.futures import ThreadPoolExecutor
Y=int(sys.argv[1]);B='https://noaa-cfs-pds.s3.amazonaws.com';loc=threading.local()
def get(u,r=None):
    if not hasattr(loc,'s'): loc.s=requests.Session()
    for k in range(5):
        try:
            q=loc.s.get(u,headers={'Range':r} if r else {},timeout=40)
            if q.status_code in(200,206): return q.content
            if q.status_code==404: return None
        except requests.RequestException: pass
    return None
def field(b):
    h=ec.codes_new_from_message(b);v=ec.codes_get_values(h).astype('f4');s=(ec.codes_get(h,'Nj'),ec.codes_get(h,'Ni'));g=(ec.codes_get_array(h,'distinctLatitudes'),ec.codes_get_array(h,'distinctLongitudes'));ec.codes_release(h);return v.reshape(s),g
def one(a):
    d,c,m=a;f=f'{B}/cfs.{Y}12{d:02}/{c:02}/monthly_grib_01/flxf.01.{Y}12{d:02}{c:02}.{Y+1}{m:02}.avrg.grib.grb2';i=get(f+'.idx')
    if not i: return a,None
    L=i.decode().split('\n');o=[]
    for want in(':TMP:2 m above ground:',':PRATE:surface:'):
        k=next((k for k,l in enumerate(L) if want in l),None)
        if k is None: return a,None
        b=get(f,f"bytes={L[k].split(':')[1]}-{int(L[k+1].split(':')[1])-1}")
        if not b: return a,None
        o.append(field(b))
    return a,(o[0][0],o[1][0]*86400,o[0][1])
J=[(d,c,m) for d in range(14,24) for c in(0,6,12,18) for m in range(1,10)]
T=np.full((40,9,190,384),np.nan,'f4');P=T.copy();miss=0
with ThreadPoolExecutor(16) as p:
    for (d,c,m),r in p.map(one,J):
        if r is None: miss+=1;continue
        T[(d-14)*4+c//6,m-1],P[(d-14)*4+c//6,m-1],g=r
np.savez(sys.argv[2],t=T.mean((0,)) if 0 else np.nanmean(T,0),p=np.nanmean(P,0),ts=np.nanstd(T,0),ps=np.nanstd(P,0),n=np.isfinite(T[:,:,0,0]).sum(0),half=np.stack([np.nanmean(T[::2],0),np.nanmean(T[1::2],0)]),lat=g[0],lon=g[1]);print(Y,'missing',miss,flush=True)
