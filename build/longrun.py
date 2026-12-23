"""World and city warming in CMIP6 runs that continue to 2300 (ssp126, ssp585)."""
import sys;exec(open(sys.argv[1]+'/code/pattern.py').read().split('def one')[0])
C=pd.read_csv(R+'/pangeo.csv',usecols=['source_id','experiment_id','member_id','table_id','variable_id','zstore']);C=C[C.table_id=='Amon']
J=[(m,e,r) for m,r in(('ACCESS-CM2','r1i1p1f1'),('ACCESS-ESM1-5','r1i1p1f1'),('CanESM5','r1i1p1f1'),('UKESM1-0-LL','r4i1p1f2'),('GISS-E2-1-G','r2i1p1f2'),('GISS-E2-1-H','r1i1p1f2'),('CESM2-WACCM','r1i1p1f1'),('IPSL-CM6A-LR','r1i1p1f1'),('MRI-ESM2-0','r1i1p1f1')) for e in('ssp126','ssp585')]
S=S[S.page==1]
def f(j):
    m,e,r=j;c=C[(C.source_id==m)&(C.experiment_id==e)&(C.member_id==r)&(C.variable_id=='tas')]
    try:
        d=xr.open_zarr(c.zstore.iloc[-1].replace('gs://','https://storage.googleapis.com/'),consolidated=True,decode_times=False).tas
        if d.sizes['time']<136*12: return j,None,None
        d=d.isel(time=slice(0,136*12)).load();g=d.weighted(np.cos(np.radians(d.lat))).mean(('lat','lon')).values.reshape(-1,12).mean(1)
        d=xr.concat([d.isel(lon=-1).assign_coords(lon=d.lon[-1]-360),d,d.isel(lon=0).assign_coords(lon=d.lon[0]+360)],'lon')
        return j,g,d.interp(lat=xr.DataArray(S.lat.values,dims='c'),lon=xr.DataArray(S.lon.values%360,dims='c')).values.reshape(-1,12,len(S)).mean(1)
    except Exception as x: print(j,repr(x)[:200]);return j,None,None
if __name__=='__main__':
    G={};Y={}
    with ProcessPoolExecutor(4) as p:
        for j,g,y in p.map(f,J):
            if g is not None: G[j[:2]]=g;Y[j[:2]]=y
    np.savez(R+'/data/longrun.npz',k=np.array(['|'.join(k) for k in G]),g=np.array(list(G.values())),y=np.array(list(Y.values())),cities=S.index.to_list())
    for k in G: g=G[k]-G[k][:20].mean();print(k,'2081-2100',g[66:86].mean().round(2),'2131-2150',g[116:136].mean().round(2),'later/earlier',(g[116:136].mean()/g[66:86].mean()).round(2))
    ks=[k for k in G if k[1]=='ssp585'];a=lambda k,s:(Y[k][s].mean(0)-Y[k][:20].mean(0))/(G[k][s].mean()-G[k][:20].mean())
    print(pd.DataFrame({'to 2100':np.mean([a(k,slice(66,86)) for k in ks],0),'to 2150':np.mean([a(k,slice(116,136)) for k in ks],0)},index=S.index).round(2).T.to_string())
