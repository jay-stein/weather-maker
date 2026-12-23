"""Monthly climate-cycle indices from ERA5, 1959-2022: Nino3.4 (El Nino), the Indian Ocean Dipole and the North Atlantic Oscillation;
and ERA5 monthly anomalies of daily warmth and rain are read separately in response.py."""
import sys,numpy as np,pandas as pd,xarray as xr
from concurrent.futures import ThreadPoolExecutor
R=sys.argv[1];U='https://storage.googleapis.com/weatherbench2/datasets/era5/1959-2023_01_10-6h-64x32_equiangular_conservative.zarr'
d=xr.open_zarr(U,consolidated=True,chunks=None);n=93500
def rd(a): v,i=a;return d[v].isel(time=slice(i,i+1100)).values.astype('float32')
def full(v):
    with ThreadPoolExecutor(12) as p: return np.concatenate(list(p.map(rd,[(v,i) for i in range(0,n,1100)])))
t=pd.DatetimeIndex(d.time.values[:n]);mo=t.year*12+t.month-1;lon=d.longitude.values;lat=d.latitude.values;o={}
for v in('mean_sea_level_pressure','sea_surface_temperature','2m_temperature','total_precipitation_6hr'):
    x=full(v)[:n];u=np.unique(mo)[:-1] if (mo==mo.max()).sum()<112 else np.unique(mo);o[v]=np.array([x[mo==m].mean(0) for m in u]);print(v,o[v].shape,np.isnan(x).mean().round(2))
print(lat.round(1),lon[:4]);np.savez(R+'/data/era5_monthly.npz',months=u,lat=lat,lon=lon,**{k.replace('2m','t2m'):v for k,v in o.items()})
