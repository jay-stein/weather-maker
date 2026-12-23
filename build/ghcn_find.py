import sys,pandas as pd,numpy as np;R=sys.argv[1]
S=pd.read_csv(R+'/code/stations.csv');S=S[S.page==1]
i=pd.read_csv(R+'/raw/g/ghcnd-inventory.txt',sep=r'\s+',names=['id','lat','lon','el','a','b'])
n=pd.read_fwf(R+'/raw/g/ghcnd-stations.txt',colspecs=[(0,11),(31,37),(41,71)],names=['id','elev','name']).set_index('id')
x=i[i.el=='TMAX'].merge(i[i.el=='TMIN'][['id','a','b']],on='id',suffixes=('','n'))
for _,s in S.iterrows():
    d=np.hypot((x.lat-s.lat)*111,(x.lon-s.lon)*111*np.cos(np.radians(s.lat)))
    y=x[d<40].assign(km=d[d<40].round(0));y=y[(y.b-y.a)>15].sort_values('b').tail(40)
    y['len']=y.b-y.a;y=y.sort_values(['len'],ascending=False).head(6)
    print('==',s.key);[print('  ',r.id,r.a,r.b,r.an,r.bn,r.km,n.loc[r.id,'elev'],n.loc[r.id,'name']) for r in y.itertuples()]
