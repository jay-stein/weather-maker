"""Yearly world and city warming in four scenarios (to test pattern scaling), and monthly rainfall change (ssp585)."""
import sys;exec(open(sys.argv[1]+'/code/pattern.py').read().split('def one')[0])
C=pd.read_csv(R+'/pangeo.csv',usecols=['source_id','experiment_id','member_id','table_id','variable_id','zstore']);C=C[C.table_id=='Amon'];S=S[S.page==1]
M=[m for m in MODELS if m!='MPI-ESM1-2-LR']
def at(d):
    d=xr.concat([d.isel(lon=-1).assign_coords(lon=d.lon[-1]-360),d,d.isel(lon=0).assign_coords(lon=d.lon[0]+360)],'lon')
    return d.interp(lat=xr.DataArray(S.lat.values,dims='c'),lon=xr.DataArray(S.lon.values%360,dims='c')).values.reshape(-1,12,len(S))
def f(j):
    m,e,v=j
    try:
        c=C[(C.source_id==m)&(C.experiment_id==e)&(C.variable_id==v)].copy();c['l']=c.member_id.str.len();c=c.sort_values(['l','member_id'])
        d=xr.open_zarr(c.zstore.iloc[0].replace('gs://','https://storage.googleapis.com/'),consolidated=True,decode_times=False)[v].isel(time=slice(0,1020)).load()
        g=d.weighted(np.cos(np.radians(d.lat))).mean(('lat','lon')).values.reshape(-1,12).mean(1) if v=='tas' else None
        y=at(d);return j,g,y.mean(1) if v=='tas' else np.array([y[:20].mean(0),y[65:85].mean(0)])*86400
    except Exception as x: return j,None,repr(x)[:150]
if __name__=='__main__':
    J=[(m,e,'tas') for m in M for e in('ssp126','ssp245','ssp370','ssp585')]+[(m,'ssp585','pr') for m in M];o={}
    with ProcessPoolExecutor(4) as p:
        for j,g,y in p.map(f,J):
            if isinstance(y,str): print(j,y);continue
            o['|'.join(j)]=y
            if g is not None:o['|'.join(j)+'|g']=g
    np.savez(R+'/data/scen.npz',cities=np.array(S.index),**o);print(len(o))
