"""Seasonal runs from the European Centre's SEAS5 model, for testing against NOAA's CFSv2. usage: seas5_runs.py START_MONTH FIRST_LEAD_MONTH OUT FIRSTYEAR LASTYEAR
Reads Planette's open copy of the Copernicus archive on AWS (1 degree, daily; 25 runs a month to 2016, 51 since). Saves OUT/eYEAR.npz (YEAR is when the runs started):
t (deg C) and p (mm a day) for three whole months from FIRST_LEAD_MONTH (0 is the start month), run by run, and sst for the three months averaged over the runs."""
import sys,os,datetime as D,warnings,numpy as np,icechunk as ic,zarr;warnings.filterwarnings('ignore')
M0,L0,OUT,Y0,Y1=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3],int(sys.argv[4]),int(sys.argv[5]);os.makedirs(OUT,exist_ok=True)
def store(p): return zarr.open_group(ic.Repository.open(ic.s3_storage(bucket='planette-c3s-seasonal-forecasts',prefix=f'seas5_ic/{p}',region='us-east-2',anonymous=True)).readonly_session('main').store,mode='r')['single/1platx1plon']
G={}
for y in range(Y0,Y1+1):
    p='hindcast' if y<2017 else 'forecast'
    if p not in G: g=store(p);b=D.date.fromisoformat(g['init_time'].attrs['units'].split('since ')[1][:10]);G[p]=g,{(b+D.timedelta(int(v))).isoformat():i for i,v in enumerate(g['init_time'][:])}
    g,when=G[p];s=D.date(y,M0,1);i=when.get(s.isoformat())
    if i is None: print(y,'missing');continue
    e=[(D.date(y+(M0-1+L0+k)//12,(M0-1+L0+k)%12+1,1)-s).days for k in range(4)];out={}   # lead 1 is the first day
    for v,n in(('t2m','t'),('pr','p'),('sst','sst')):
        a=g[v][:51,i,e[0]:e[3]];a=np.stack([a[:,e[k]-e[0]:e[k+1]-e[0]].mean(1) for k in range(3)],1);a=a-273.15 if n!='p' else a*86400;ok=np.isfinite(a).any((1,2,3));a=a[ok].astype('f4');out[n]=a if n!='sst' else (a.mean(0) if len(a) else a)
    np.savez(f'{OUT}/e{y}.npz',lat=g['lat'][:],lon=g['lon'][:],**out);print(y,out['t'].shape,out['p'].shape,round(float(out['t'].mean()),2),flush=True)
