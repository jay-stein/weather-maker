"""Monthly rainfall normals from GHCN-Daily, and rainfall change per 1C of world warming from CMIP6."""
import sys,json;exec(open(sys.argv[1]+'/code/pattern.py').read().split('def one')[0])
S=S[S.page==1]
G=pd.read_csv(R+'/code/ghcn.csv').set_index('key').id
inv=pd.read_csv(R+'/raw/g/ghcnd-inventory.txt',sep=r'\s+',names=['id','lat','lon','el','a','b']);inv=inv[(inv.el=='PRCP')&(inv.b>=2005)&(inv.a<=1995)]
import subprocess,os
out={}
def norm(i):
    f=f'{R}/raw/g/d/{i}.csv'
    if not os.path.exists(f): subprocess.run(['curl','-sSf','-o',f,f'https://noaa-ghcn-pds.s3.amazonaws.com/csv/by_station/{i}.csv'],check=True)
    d=pd.read_csv(f,dtype=str);d.columns=[c.upper() for c in d.columns];d=d[(d.ELEMENT=='PRCP')&d.Q_FLAG.isna()];t=pd.to_datetime(d.DATE);v=d.DATA_VALUE.astype(float)/10
    k=(t.dt.year>=1981)&(t.dt.year<=2024);t,v=t[k],v[k]
    g=v.groupby([t.dt.year,t.dt.month]).agg(['sum','count']);g=g[g['count']>=25];n=g.groupby(level=1)['sum'].agg(['mean','count'])
    w=(v>=1).groupby([t.dt.year,t.dt.month]).sum()[g.index];n['wet']=w.groupby(level=1).mean();u=v[v>=1];n.attrs['cv']=float(u.std()/u.mean())
    return n
def pick(k):
    c=inv.assign(km=np.hypot((inv.lat-S.lat[k])*111,(inv.lon-S.lon[k])*111*np.cos(np.radians(S.lat[k]))));c=c[c.km<45].sort_values('km')
    ids=([G[k]] if k in G and G[k] in set(inv.id) else [])+list(c.id[:8]);best=None
    for i in dict.fromkeys(ids):
        try:n=norm(i)
        except Exception as e: continue
        if len(n)==12 and n['count'].min()>=5 and (best is None or n['count'].min()>=1.6*best[1]['count'].min()): best=(i,n)
        if best and best[1]['count'].min()>=20: break
    if not best: return k,None,ids[:5]
    return k,dict(id=best[0],mm=best[1]['mean'].round(1).tolist(),wet=best[1]['wet'].round(1).tolist(),cv=round(best[1].attrs['cv'],2),years=int(best[1]['count'].min())),ids
if __name__=='__main__':
    with ProcessPoolExecutor(8) as p:
        for k,r,ids in p.map(pick,S.index):
            if r: out[k]=r;print(k,r['years'],round(sum(r['mm'])),round(sum(r['wet'])),end='; ')
            else: print('\nNONE',k,ids)
    json.dump(out,open(R+'/build/rain.json','w'))
