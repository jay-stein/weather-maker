import sys,numpy as np,pandas as pd,xarray as xr,json
from concurrent.futures import ProcessPoolExecutor
sys.argv=[sys.argv[0],sys.argv[1]];exec(open(sys.argv[1]+'/code/pattern.py').read().split('def one')[0])
M=[m for m in MODELS if m!='MPI-ESM1-2-LR'];LAT=np.arange(-87.5,90,5)
def z(m):
    c=C[(C.source_id==m)&(C.experiment_id=='ssp585')&(C.variable_id=='tas')].sort_values('member_id',key=lambda s:s.str.len())
    d=xr.open_zarr(c.zstore.iloc[0].replace('gs://','https://storage.googleapis.com/'),consolidated=True,decode_times=False).tas.isel(time=slice(0,1020)).load()
    g=d.weighted(np.cos(np.radians(d.lat))).mean(('lat','lon')).values.reshape(-1,12).mean(1);y=d.mean('lon').interp(lat=LAT,kwargs=dict(fill_value='extrapolate')).values.reshape(-1,12,len(LAT)).mean(1)
    x=g-g.mean();return x@(y-y.mean(0))/(x@x)
if __name__=='__main__':
    with ProcessPoolExecutor(4) as p: a=np.array(list(p.map(z,M)))
    json.dump(dict(lat=LAT.tolist(),mean=a.mean(0).round(2).tolist(),lo=np.quantile(a,.1,0).round(2).tolist(),hi=np.quantile(a,.9,0).round(2).tolist()),open(R+'/build/zonal.json','w'));print(dict(zip(LAT,a.mean(0).round(2))))
