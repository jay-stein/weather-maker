"""Daily highs and lows from CMIP6 at every main city, SSP5-8.5: 99 quantiles for each month, 2015-34 and 2080-99, with the trend inside each period removed.
The change at each quantile is the climate models' own answer for hot days; hotcheck.py puts it on station records. usage: hotmodels.py ROOT [tasmin]"""
import sys;V=sys.argv[2] if len(sys.argv)>2 else 'tasmax';src=open(sys.argv[1]+'/code/daily.py').read().split('def f(j)')[0];exec(src)
QS=np.arange(1,100)/100
def f(m):
    try:
        c=C[(C.source_id==m)&(C.variable_id==V)];o=C[(C.source_id==m)&(C.variable_id==('tasmin' if V=='tasmax' else 'tasmax'))]
        mem=sorted(set(c.member_id)&set(o.member_id),key=lambda s:(len(s),s))[0]
        d=xr.open_zarr(c[c.member_id==mem].zstore.iloc[-1].replace('gs://','https://storage.googleapis.com/'),consolidated=True,decode_times=True)[V]
        t=d.time.dt.year.values;mo=d.time.dt.month.values
        la=xr.DataArray([int(abs(d.lat.values-x).argmin()) for x in S.lat],dims='c');lo=xr.DataArray([int(np.minimum(abs(d.lon.values-x%360),360-abs(d.lon.values-x%360)).argmin()) for x in S.lon],dims='c')
        out=[]
        for a,b in((2015,2034),(2080,2099)):
            i=np.flatnonzero((t>=a)&(t<=b));x=np.concatenate([d.isel(time=slice(k,min(k+1500,i[-1]+1))).load().isel(lat=la,lon=lo).values for k in range(i[0],i[-1]+1,1500)]);q=mo[i[0]:i[-1]+1];y=t[i[0]:i[-1]+1];r=np.zeros((12,99,len(S)))
            for k in range(12):
                z=x[q==k+1].astype(float);w=y[q==k+1]-y.mean();mean=z.mean(0);zz=z-mean;zz=zz-w[:,None]*(w@zz/(w@w));r[k]=np.quantile(zz+mean,QS,axis=0)
            out.append(r)
        np.save(R+f'/build/hot_{m}_{V}.npy',np.array(out,'f4'));return m,'ok'
    except Exception as x: return m,repr(x)[:200]
if __name__=='__main__':
    t0=time.time()
    from concurrent.futures import as_completed
    with ProcessPoolExecutor(3) as p:
        for u in as_completed([p.submit(f,m) for m in M]): print(*u.result(),round(time.time()-t0),flush=True)
