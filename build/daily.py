"""Change in day-to-day spread and in hot and cold tails, by city and month, from CMIP6 daily max/min (ssp585)."""
import sys;exec(open(sys.argv[1]+'/code/pattern.py').read().split('def one')[0])
import cftime,time,warnings;warnings.filterwarnings('ignore')
C=pd.read_csv(R+'/pangeo.csv',usecols=['source_id','experiment_id','member_id','table_id','variable_id','zstore'])
A=C[(C.table_id=='Amon')&(C.experiment_id=='ssp585')&(C.variable_id=='tas')];C=C[(C.table_id=='day')&(C.experiment_id=='ssp585')]
S=S[S.page==1]
M=['ACCESS-CM2','BCC-CSM2-MR','CanESM5','CNRM-ESM2-1','EC-Earth3-Veg-LR','FGOALS-g3','GFDL-ESM4','INM-CM5-0','IPSL-CM6A-LR','KACE-1-0-G','MIROC6','MRI-ESM2-0','NorESM2-LM','CMCC-ESM2']
def f(j):
    m,v=j
    try:
        c=C[(C.source_id==m)&(C.variable_id==v)];o=C[(C.source_id==m)&(C.variable_id==('tasmin' if v=='tasmax' else 'tasmax'))]
        mem=sorted(set(c.member_id)&set(o.member_id),key=lambda s:(len(s),s))[0]
        d=xr.open_zarr(c[c.member_id==mem].zstore.iloc[-1].replace('gs://','https://storage.googleapis.com/'),consolidated=True,decode_times=True)[v]
        t=d.time.dt.year.values;mo=d.time.dt.month.values
        la=xr.DataArray([int(abs(d.lat.values-x).argmin()) for x in S.lat],dims='c');lo=xr.DataArray([int(np.minimum(abs(d.lon.values-x%360),360-abs(d.lon.values-x%360)).argmin()) for x in S.lon],dims='c')
        out=[]
        for a,b in((2015,2034),(2080,2099)):
            i=np.flatnonzero((t>=a)&(t<=b));x=np.concatenate([d.isel(time=slice(k,min(k+1500,i[-1]+1))).load().isel(lat=la,lon=lo).values for k in range(i[0],i[-1]+1,1500)]);q=mo[i[0]:i[-1]+1];y=t[i[0]:i[-1]+1]
            r=np.zeros((12,3,len(S)))
            for k in range(12):
                z=x[q==k+1].astype(float);w=y[q==k+1]-y.mean();mean=z.mean(0);z=z-mean;z=z-w[:,None]*(w@z/(w@w))   # take out the trend inside the 20 years
                r[k,0]=mean;r[k,1]=z.std(0);r[k,2]=np.quantile(z,.98 if v=='tasmax' else .02,axis=0)
            out.append(r)
        return j,np.array(out)
    except Exception as x: return j,repr(x)[:200]
if __name__=='__main__':
    t0=time.time();D={}
    if len(sys.argv)>2: M=sys.argv[2:]
    from concurrent.futures import as_completed
    with ProcessPoolExecutor(2 if len(M)>1 else 1) as p:
        for u in as_completed([p.submit(f,(m,v)) for m in M for v in('tasmax','tasmin')]):
            j,o=u.result();print(j,o if isinstance(o,str) else 'ok',round(time.time()-t0),flush=True)
            if not isinstance(o,str): np.save(R+'/build/day_'+'_'.join(j)+'.npy',o)
