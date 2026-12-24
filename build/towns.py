"""Picks random Australian towns with long Bureau of Meteorology daily records (through NOAA GHCN-Daily), away from the page's own places, for testing "Describe a place".
usage: towns.py SITE GHCNDIR OUT [count] [seed]   GHCNDIR holds ghcnd-stations.txt and ghcnd-inventory.txt. Writes OUT/towns.json and OUT/ID.npz (days from 1995 to 2024: high, low, rain)."""
import sys,json,os,subprocess,numpy as np,pandas as pd
S,G,O=sys.argv[1:4];N=int(sys.argv[4]) if len(sys.argv)>4 else 20;SEED=int(sys.argv[5]) if len(sys.argv)>5 else 2026;os.makedirs(O,exist_ok=True)
P=np.array([[r[1],r[2]] for r in json.load(open(S+'/data/borrow.json'))]);D=pd.date_range('1995-01-01','2024-12-31');inv={}
for l in open(G+'/ghcnd-inventory.txt'):
    if l.startswith('ASN') and l[31:35] in('TMAX','TMIN','PRCP'): inv.setdefault(l[:11],{})[l[31:35]]=(int(l[36:40]),int(l[41:45]))
name={l[:11]:(float(l[12:20]),float(l[21:30]),float(l[31:37]),l[41:71].strip()) for l in open(G+'/ghcnd-stations.txt') if l.startswith('ASN')}
km=lambda a,p:6371*np.arccos(np.clip(np.sin(np.radians(a[0]))*np.sin(np.radians(p[:,0]))+np.cos(np.radians(a[0]))*np.cos(np.radians(p[:,0]))*np.cos(np.radians(a[1]-p[:,1])),-1,1))
ok=[i for i in sorted(inv) if len(inv[i])==3 and all(a<=1995 and b>=2024 for a,b in inv[i].values()) and -44<name[i][0]<-10 and 112<name[i][1]<154 and km(name[i],P).min()>=25]
print(len(ok),'stations with long records, 25 km or more from every place on the page');ok=[ok[i] for i in np.random.default_rng(SEED).permutation(len(ok))];T=[]
for i in ok:
    if len(T)==N: break
    f=f'{G}/{i}.csv'
    if not os.path.exists(f): subprocess.run(['curl','-sSf','--max-time','120','-o',f,f'https://noaa-ghcn-pds.s3.amazonaws.com/csv/by_station/{i}.csv'],check=True)
    d=pd.read_csv(f,usecols=[1,2,3,5],names=['d','e','v','q'],header=0,dtype={'q':str});d=d[d.q.isna()&d.e.isin(['TMAX','TMIN','PRCP'])];d['d']=pd.to_datetime(d.d.astype(str));t=d.pivot_table(index='d',columns='e',values='v').reindex(D)/10
    full=[float((t.TMAX.notna()&t.TMIN.notna())[D.year%2==k].mean()) for k in(0,1)]
    if min(full)<.85 or t.PRCP.notna().mean()<.7: print('  skipped, too many gaps:',name[i][3],np.round(full,2));continue
    if any(km(name[i],np.array([[x['lat'],x['lon']]]))[0]<40 for x in T): continue
    a=name[i];T.append(dict(id=i,name=a[3].title(),lat=a[0],lon=a[1],height=a[2],near=round(float(km(a,P).min()))));np.savez(f'{O}/{i}.npz',high=t.TMAX,low=t.TMIN,rain=t.PRCP);print(T[-1],np.round(full,2),flush=True)
json.dump(T,open(O+'/towns.json','w'),indent=1)
