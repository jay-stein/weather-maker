import sys,pandas as pd,numpy as np;R=sys.argv[1]
S=pd.read_csv(R+'/code/stations.csv');S=S[S.page==1]
i=pd.read_csv(R+'/raw/g/ghcnd-inventory.txt',sep=r'\s+',names=['id','lat','lon','el','a','b'])
n=pd.read_fwf(R+'/raw/g/ghcnd-stations.txt',colspecs=[(0,11),(31,37),(41,71)],names=['id','elev','name']).set_index('id')
x=i[i.el=='TMAX'].merge(i[i.el=='TMIN'][['id','a','b']],on='id',suffixes=('','n'))
old=pd.read_csv(R+'/code/ghcn.csv').set_index('key').iloc[:19];rows=[(k,old.id[k],old.label[k]) for k in old.index]
for _,s in S.iterrows():
    if s.key in old.index or s.key=='cairo': continue
    d=np.hypot((x.lat-s.lat)*111,(x.lon-s.lon)*111*np.cos(np.radians(s.lat)));y=x[(d<40)&(x.b>=2015)&(x.bn>=2015)].assign(km=d)
    y['score']=np.minimum(y.b,2025)-np.maximum(y.a,y.an)-y.km*2
    if y.empty or (y.b-y.a).max()<20: print('none',s.key);continue
    y=y[y.score.notna()&y.id.notna()]
    if y.empty: print('none2',s.key);continue
    r=y.sort_values('score').iloc[-1];name=str(n.name.get(r.id,'')).strip().title();rows.append((s.key,r.id,name));print(s.key,r.id,r.a,r.b,round(r.km),name,end='; ')
pd.DataFrame(rows,columns=['key','id','label']).to_csv(R+'/code/ghcn.csv',index=False)
