"""Local warming per 1C of global warming, by city and month, from CMIP6 (ssp245 and ssp585, 2015-2099)."""
import sys,numpy as np,pandas as pd,xarray as xr,time
from concurrent.futures import ProcessPoolExecutor
R=sys.argv[1]
S=pd.read_csv(R+'/code/stations.csv').set_index('key')
MODELS=['ACCESS-CM2','BCC-CSM2-MR','CNRM-ESM2-1','CanESM5','EC-Earth3-Veg-LR','FGOALS-g3','GFDL-ESM4','GISS-E2-1-G','INM-CM5-0','IPSL-CM6A-LR','MIROC6','MPI-ESM1-2-LR','MRI-ESM2-0','UKESM1-0-LL']
C=pd.read_csv(R+'/pangeo.csv',usecols=['source_id','experiment_id','member_id','table_id','variable_id','zstore'])
C=C[(C.table_id=='Amon')&C.source_id.isin(MODELS)&C.experiment_id.isin(['ssp245','ssp585'])]
def one(m):
    try:
        rows=[]
        for e in('ssp245','ssp585'):
            c=C[(C.source_id==m)&(C.experiment_id==e)]
            mem=set.intersection(*[set(c[c.variable_id==v].member_id) for v in('tas','tasmax','tasmin')])
            mem=sorted(mem,key=lambda s:(len(s),s))[0]
            out={}
            for v in('tas','tasmax','tasmin'):
                z=c[(c.variable_id==v)&(c.member_id==mem)].zstore.iloc[-1].replace('gs://','https://storage.googleapis.com/')
                d=xr.open_zarr(z,consolidated=True,decode_times=False)[v]
                d=d.isel(time=slice(0,85*12)).load()
                if v=='tas':
                    w=np.cos(np.radians(d.lat));g=d.weighted(w).mean(('lat','lon')).values.reshape(-1,12).mean(1)
                else:
                    d=xr.concat([d.isel(lon=-1).assign_coords(lon=d.lon[-1]-360),d,d.isel(lon=0).assign_coords(lon=d.lon[0]+360)],'lon')
                    p=d.interp(lat=xr.DataArray(S.lat.values,dims='c'),lon=xr.DataArray(S.lon.values%360,dims='c')).values
                    out[v]=p.reshape(-1,12,len(S))
            rows.append((g,out))
        G=np.concatenate([r[0] for r in rows]);res={}
        for v in('tasmax','tasmin'):
            Y=np.concatenate([r[1][v] for r in rows]);x=G-G.mean();res[v]=np.tensordot(x,Y-Y.mean(0),(0,0))/(x@x)   # 12 x city
        # curvature: slope in ssp585's last 40 years vs first 45
        g,o=rows[1];Y=(o['tasmax']+o['tasmin']).mean(1)/2;s=lambda k:np.polyfit(g[k],Y[k],1)[0]
        return m,res,(s(slice(0,45)),s(slice(45,85)),g[-20:].mean()-g[:20].mean())
    except Exception as x: return m,repr(x),None
if __name__=='__main__':
    t=time.time();A={}
    with ProcessPoolExecutor(5) as p:
        for m,r,q in p.map(one,MODELS):
            if q is None: print('FAIL',m,r[:300]);continue
            A[m]=(r,q);print(m,round(q[2],2),round(time.time()-t),flush=True)
    X=np.array([[A[m][0][v] for v in('tasmax','tasmin')] for m in A]) # model,var,month,city
    np.savez(R+'/data/pattern.npz',x=X,models=list(A),cities=S.index.to_list())
    a=X.mean((1,2));print(pd.DataFrame({'mean':a.mean(0),'lo':np.quantile(a,.1,0),'hi':np.quantile(a,.9,0),'early':np.mean([A[m][1][0] for m in A],0),'late':np.mean([A[m][1][1] for m in A],0)},index=S.index).round(2).to_string())
