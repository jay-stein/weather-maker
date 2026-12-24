"""Daily highs, lows, rain and snow depth of each GHCN-Daily station, raw but without readings that failed NOAA's checks. usage: grab.py USE.json OUTDIR"""
import sys,io,json,os,time,urllib.request,numpy as np,pyarrow as pa,pyarrow.csv as pc,pyarrow.compute as C
from concurrent.futures import ProcessPoolExecutor
O=sys.argv[2];N=['i','d','e','v','m','q','s','t'];E={'TMAX':0,'TMIN':1,'PRCP':2,'SNWD':3}
pa.set_cpu_count(1);pa.set_io_thread_count(1)
def one(i):
    f=f'{O}/{i}.npz'
    if os.path.exists(f): return 0
    for go in range(5):
        try:
            with urllib.request.urlopen(f'https://noaa-ghcn-pds.s3.amazonaws.com/csv.gz/by_station/{i}.csv.gz',timeout=60) as r: b=r.read()
            break
        except Exception as x:
            if go==4: return str(x)
            time.sleep(1+go)
    import gzip
    t=pc.read_csv(io.BytesIO(gzip.decompress(b)),read_options=pc.ReadOptions(column_names=N,use_threads=False),convert_options=pc.ConvertOptions(column_types={k:pa.string() for k in N if k!='v'}|{'v':pa.int32()},strings_can_be_null=True,include_columns=['d','e','v','q','s','t']))
    t=t.filter(C.and_(C.is_in(t['e'],pa.array(list(E))),C.is_null(t['q'])))
    if not len(t): return 'empty'
    d=t['d'].to_numpy();d=np.array([x[:4]+'-'+x[4:6]+'-'+x[6:] for x in d],dtype='datetime64[D]').astype('int32');e=t['e'].to_numpy(zero_copy_only=False);v=t['v'].to_numpy();s=t['s'].to_numpy(zero_copy_only=False);tm=np.array([int(x) if x else -1 for x in t['t'].to_pylist()],'int16')
    d0=int(d.min());n=int(d.max())-d0+1;a=np.full((4,n),-9999,'int16');h=np.full((4,n),-1,'int16');g=np.zeros((4,n),bool)
    for k,j in E.items():
        m=e==k;x=np.clip(v[m],-9998,32000);a[j,d[m]-d0]=x;h[j,d[m]-d0]=tm[m];g[j,d[m]-d0]=s[m]=='S'
    np.savez_compressed(f+'.tmp.npz',a=a,h=h,g=np.packbits(g,axis=1),d0=d0);os.rename(f+'.tmp.npz',f);return 0
if __name__=='__main__':
    U=json.load(open(sys.argv[1]));t0=time.time();bad=[]
    with ProcessPoolExecutor(int(sys.argv[3])) as p:
        for n,(i,r) in enumerate(zip(U,p.map(one,U,chunksize=4))):
            if r: bad.append((i,r))
            if n%200==0: print(n,round(time.time()-t0),len(bad),flush=True)
    print('done',len(bad),bad[:10])
