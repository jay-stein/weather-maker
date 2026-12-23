"""ERA5 1990-2019 climate on a quarter-degree grid at every airport and city: monthly rain (mm) and average cloud by 6 hours. usage: rainsun.py ROOT -> air/era.npz"""
import sys,numpy as np,pandas as pd,xarray as xr
from concurrent.futures import ThreadPoolExecutor
R=sys.argv[1];d=xr.open_zarr('https://storage.googleapis.com/weatherbench2/datasets/era5-hourly-climatology/1990-2019_6h_1440x721.zarr',consolidated=True,chunks=None)
C=pd.read_pickle(R+'/air/cand.pkl');S=pd.read_csv(R+'/code/stations.csv');K=list(C.ICAO)+list(S.key);la=np.r_[C.la,S.lat];lo=np.r_[C.lo,S.lon]%360
print(d.sizes,[v for v in d if 'precip' in v or 'cloud' in v or 'solar' in v],d['total_cloud_cover'].encoding.get('chunks'),d['total_cloud_cover'].dims)
lat=d.latitude.values;j=np.abs(lat[None]-la[:,None]).argmin(1);i=np.round(lo*4).astype(int)%1440;T=d['total_cloud_cover'].dims;o={}
for v in('total_precipitation_6hr','total_cloud_cover'):
    def rd(a):
        x=d[v].isel(dayofyear=slice(a,a+3)).transpose('dayofyear','hour','latitude','longitude').values;return x[:,:,j,i]
    with ThreadPoolExecutor(3) as p: o[v]=np.concatenate(list(p.map(rd,range(0,366,3))))
    print(v,o[v].shape,np.isnan(o[v]).mean(),flush=True)
m=pd.date_range('2020-01-01',periods=366).month.values-1;days=np.array([31,28.25,31,30,31,30,31,31,30,31,30,31])
r=np.array([o['total_precipitation_6hr'][m==k].mean(0).sum(0)*1000*days[k] for k in range(12)]).T;c=np.array([o['total_cloud_cover'][m==k].mean(0) for k in range(12)])
np.savez(R+'/air/era.npz',keys=np.array(K),rain=r,cloud=c.transpose(2,0,1),hour=d.hour.values)
