"""How rain is bunched within a day, from hourly gauges at US airports. usage: hourrain.py ROOT KEYS... -> build/hourrain.json"""
import sys,subprocess,gzip,json,urllib.request,re,numpy as np,pandas as pd
R=sys.argv[1];C=pd.read_pickle(R+'/air/cand.pkl').set_index('ICAO')
from concurrent.futures import ThreadPoolExecutor
def one(k):
    H={}
    for y in (2012,2014,2016,2018,2020,2022):
        try:b=gzip.decompress(urllib.request.urlopen(f'https://noaa-isd-pds.s3.amazonaws.com/data/{y}/{C.loc[k].id}-{y}.gz',timeout=60).read()).decode('latin1')
        except Exception: continue
        for l in b.splitlines():
            if l[41:46]!='FM-15' or int(l[25:27])<45: continue
            m=re.search(r'AA101(\d{4})',l[105:])
            if m and m[1]!='9999': t=int((np.datetime64(f'{l[15:19]}-{l[19:21]}-{l[21:23]}T{l[23:25]}')-np.datetime64('2000-01-01T00')).astype(int)+round(C.loc[k].lo/15));H[t]=int(m[1])/10
    d={}
    for t,v in H.items(): d.setdefault(t//24,np.zeros(24))[t%24]=v
    D=np.array(list(d.values()));s=D.sum(1);q=s>=10;yr=len(D)/365.25
    return k,dict(n=int(q.sum()),share=round(float(np.median(D[q].max(1)/s[q])),3),hours=round(float(np.median((D[q]>0).sum(1))),1),top=np.round(np.sort(D.ravel())[::-1][:int(yr*5)][[int(yr*1)-1,int(yr*5)-1]],1).tolist())
with ThreadPoolExecutor(8) as p: o=dict(p.map(one,sys.argv[2:]))
json.dump(o,open(R+'/build/hourrain.json','w'));print(o)
