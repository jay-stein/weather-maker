"""Everything the season-ahead report shows from NOAA's CFSv2 forecasts, run by run. usage: cfs_runs.py YEAR MONTH LASTDAY OUT.npz
Forty runs: four a day over the ten days up to LASTDAY. Temperature, rain and sea surface for the nine months after MONTH. Sunshine, soil water, moisture in the air, pressure and the height of the 500 hPa surface for the first three.
Saves the average of the runs for each, and every run for temperature and rain (as anomalies are worked out later) and for the ocean indices."""
import sys,threading,requests,numpy as np,eccodes as ec
from concurrent.futures import ThreadPoolExecutor
Y,M0,D1=map(int,sys.argv[1:4]);D0=D1-9;B='https://noaa-cfs-pds.s3.amazonaws.com';loc=threading.local();got=[0]
FLX={'t':':TMP:2 m above ground:','p':':PRATE:surface:','sst':':TMP:surface:'};MORE={'sun':':DSWRF:surface:','soil':':SOILM:0-2 m below ground:','moist':':PWAT:entire atmosphere'};PGB={'mslp':':PRMSL:mean sea level:','z500':':HGT:500 mb:'}
def get(u,r=None):
    if not hasattr(loc,'s'): loc.s=requests.Session()
    for k in range(5):
        try:
            q=loc.s.get(u,headers={'Range':r} if r else {},timeout=40)
            if q.status_code in(200,206): got[0]+=len(q.content);return q.content
            if q.status_code==404: return None
        except requests.RequestException: pass
def field(b):
    h=ec.codes_new_from_message(b);v=ec.codes_get_values(h).astype('f4').reshape(ec.codes_get(h,'Nj'),ec.codes_get(h,'Ni'));g=(ec.codes_get_array(h,'distinctLatitudes'),ec.codes_get_array(h,'distinctLongitudes'));ec.codes_release(h);return v,g
def one(a):
    d,c,m=a;k=M0-1+m;out={}
    for kind,want in(('flxf',{**FLX,**(MORE if m<=3 else {})}),('pgbf',PGB if m<=3 else {})):
        if not want: continue
        f=f'{B}/cfs.{Y}{M0:02}{d:02}/{c:02}/monthly_grib_01/{kind}.01.{Y}{M0:02}{d:02}{c:02}.{Y+k//12}{k%12+1:02}.avrg.grib.grb2';i=get(f+'.idx')
        if not i: return a,None
        L=i.decode().split('\n')
        for n,w in want.items():
            k0=next((j for j,l in enumerate(L) if w in l),None)
            if k0 is None: return a,None
            s=int(L[k0].split(':')[1]);e=int(L[k0+1].split(':')[1])-1 if k0+1<len(L) and L[k0+1] else '';b=get(f,f'bytes={s}-{e}')
            if not b: return a,None
            out[n]=field(b)
    return a,out
J=[(d,c,m) for m in range(1,10) for d in range(D0,D1+1) for c in(0,6,12,18)];X={};G={};miss=0
with ThreadPoolExecutor(20) as p:
    for (d,c,m),r in p.map(one,J):
        if r is None: miss+=1;continue
        for n,(v,g) in r.items():
            if n not in X: X[n]=np.full((40,9 if n in FLX else 3)+v.shape,np.nan,'f4');G[n]=g
            X[n][(d-D0)*4+c//6,m-1]=v
la,lo=G['sst'];box=lambda s,n,w,e:np.nanmean(X['sst'][:,:,(la>=s)&(la<=n)][...,(lo>=w)&(lo<=e)],(2,3))
idx=dict(nino=box(-5,5,190,240)-box(-20,20,0,360),nino_raw=box(-5,5,190,240),dipole=box(-10,10,50,70)-box(-10,0,90,110))
o={n+'_mean':np.nanmean(v,0) for n,v in X.items()};o.update(idx);o['t_runs']=X['t'].astype('f2');o['p_runs']=(X['p']*86400).astype('f4');o['read']=got[0];o['values']=sum(int(np.isfinite(v).sum()) for v in X.values())
for n,(a,b) in G.items(): o[n+'_lat'],o[n+'_lon']=a,b
np.savez_compressed(sys.argv[4],**o) if 0 else np.savez(sys.argv[4],**o);print(Y,'missing',miss,'read MB',got[0]//1000000,'values',o['values'],{n:v.shape for n,v in X.items()},flush=True)
