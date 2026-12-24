"""Daily highs, lows and rain from long GHCN-Daily records near the page's places, for testing "How freak was that?". One place in each 3 degree box. usage: freak_real.py ROOT SITE OUT.pkl"""
import sys,io,json,pickle,time,urllib.request,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore');R,S,O=sys.argv[1:4]
from concurrent.futures import ProcessPoolExecutor
L=json.load(open(R+'/air/long.json'));Y=pickle.load(open(R+'/air/longyears.pkl','rb'));A={a[0]:a for a in json.load(open(S+'/data/airports.json'))};T=pd.date_range('1950-01-01','2025-12-31')
def get(j):
    k,i=j
    for go in range(4):
        try:
            with urllib.request.urlopen(f'https://noaa-ghcn-pds.s3.amazonaws.com/csv.gz/by_station/{i}.csv.gz',timeout=60) as f: b=f.read()
            break
        except Exception:
            if go==3: return k,None
            time.sleep(1+go)
    d=pd.read_csv(io.BytesIO(b),compression='gzip',header=None,usecols=[1,2,3,5,6],names=['d','e','v','q','s'],dtype=str);d=d[d.q.isna()&d.e.isin(['TMAX','TMIN','PRCP'])&(d.d>='1950')&~((d.e=='PRCP')&(d.s=='S'))]
    d['v']=d.v.astype(float)/10;p=d.drop_duplicates(['d','e']).pivot(index='d',columns='e',values='v');p.index=pd.to_datetime(p.index,format='%Y%m%d');p=p.reindex(index=T,columns=['TMAX','TMIN','PRCP'])
    for c in('TMAX','TMIN'):   # the same screening for impossible readings as longtails.py
        g=p[c].groupby(p.index.month);med=g.transform('median');iq=(g.transform('quantile',.75)-g.transform('quantile',.25))/1.35;near=p[c].rolling(5,center=True,min_periods=2).median()
        p.loc[(p[c]<=1.5)&(med>9),c]=np.nan;p.loc[((p[c]-med).abs()>5.5*iq.clip(lower=1))|(((p[c]-near).abs()>4.5*iq.clip(lower=1))&((p[c]-med).abs()>3.5*iq.clip(lower=1))),c]=np.nan
    p.loc[p.TMIN>p.TMAX,['TMAX','TMIN']]=np.nan;return k,p.to_numpy('float32')
if __name__=='__main__':
    box={}
    for k,(i,km) in L.items():
        if i not in Y or km>12 or k not in A: continue
        y=Y[i]['hot'].index;n0,n1=((y>=1951)&(y<=1980)).sum(),((y>=1995)&(y<=2024)).sum()
        if n0>=22 and n1>=22: b=(int(A[k][4]//3),int(A[k][5]//3));box.setdefault(b,[]).append((n0+n1,k,i))
    J=[max(v)[1:] for v in box.values()];print(len(J),'places',flush=True);out={}
    with ProcessPoolExecutor(8) as p:
        for k,v in p.map(get,J,chunksize=4):
            if v is not None: out[k]=v
    pickle.dump(out,open(O,'wb'));c=pd.Series([A[k][3] for k in out]).value_counts();print(len(out),c.head(12).to_dict())
