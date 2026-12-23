"""Rain at each airport: usual monthly total and days with rain, from the best nearby GHCN gauge, checked against ERA5; ERA5 itself where there is no good gauge.
Also fits, on the 190 cities with published normals, how to correct ERA5 (it rains too often and slightly too much). usage: air_rain.py ROOT -> air/rain.json"""
import sys,json,pickle,numpy as np,pandas as pd
R=sys.argv[1];C=pd.read_pickle(R+'/air/cand.pkl').set_index('ICAO');L,M=pickle.load(open(R+'/air/gauges.pkl','rb'));z=np.load(R+'/air/era.npz');K={k:i for i,k in enumerate(z['keys'])};N=json.load(open(R+'/build/numbers.json'))
DAYS=np.array([31,28.25,31,30,31,30,31,31,30,31,30,31])
def gauge(i):
    a=M.get(i)
    if a is None or not len(a): return None
    a=a[(a[:,1]==2)&(a[:,0]>=1991*12)&(a[:,2]>=25)]
    if not len(a): return None
    m=(a[:,0]%12).astype(int);n=np.bincount(m,minlength=12)
    if n.min()<8: return None
    syn=a[:,5].sum()/a[:,2].sum()
    mm=np.array([(a[m==q,3]/a[m==q,2]).mean() for q in range(12)])*DAYS;wet=np.array([(a[m==q,4]/a[m==q,2]).mean() for q in range(12)])*DAYS
    return mm,wet,int(n.min()),syn
def era(k): i=K[k];return z['rain'][i].astype(float)
# rain days from monthly totals: the cities' own relation, wet = a*mm^b, by month
X=[];Y=[]
for k in N:
    X+=list(N[k]['rain']);Y+=list(N[k]['wet'])
X,Y=np.array(X),np.array(Y);q=X>3;b=np.polyfit(np.log(X[q]),np.log(np.maximum(Y[q],.2)),1);print('wet days = %.2f * mm^%.2f'%(np.exp(b[1]),b[0]),'typical miss',np.median(abs(np.exp(np.polyval(b,np.log(X[q])))-Y[q])).round(2))
O={};why={}
for k,r in C.iterrows():
    e=era(k);best=None
    for i,d in L[k]['rain']:
        g=gauge(i)
        if g is None: continue
        ratio=(g[0].sum()+30)/(e.sum()+30);c=np.corrcoef(g[0],e)[0,1] if e.std()>3 and g[0].std()>3 else 1
        score=d+25*(g[3]>.3)+(60 if not .4<ratio<2.5 else 0)+(15 if c<.3 else 0)
        if best is None or score<best[0]: best=(score,i,d,g,ratio,c)
    if best and best[0]<60:
        mm,w=best[3][0],best[3][1];O[k]=dict(rain=mm,wet=w,src='gauge',id=best[1],km=round(best[2],1),years=best[3][2])
    else:
        mm=e;O[k]=dict(rain=mm,wet=np.where(mm>1,np.exp(np.polyval(b,np.log(np.maximum(mm,1)))),mm*.2),src='era5')
    O[k]['rain']=np.round(O[k]['rain'],1).tolist();O[k]['wet']=np.round(np.minimum(O[k]['wet'],28),2).tolist()
s=pd.Series({k:v['src'] for k,v in O.items()});print(s.value_counts().to_dict(),'no gauge by country',C.cc[s=='era5'].value_counts().head(12).to_dict())
# how good is it? the same choice made for the cities, against their own numbers
S=pd.read_csv(R+'/code/stations.csv',dtype={'usaf':str,'wban':str}).set_index('key');I=dict(zip(C.id,C.index));e1=[];e2=[]
for k in S.index:
    a=I.get(S.usaf[k]+'-'+S.wban[k])
    if a: t=sum(N[k]['rain']);e1.append((abs(np.log((sum(O[a]['rain'])+20)/(t+20))),O[a]['src'],k));e2.append(abs(np.log((era(a).sum()+20)/(t+20))))
print(len(e1),'cities: typical miss of yearly rain, chosen %.0f%%, era5 alone %.0f%%'%(100*np.median([x[0] for x in e1]),100*np.median(e2)),sorted(e1)[-8:])
json.dump(O,open(R+'/air/rain.json','w'))
