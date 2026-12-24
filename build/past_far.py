"""Older airport of a main city, up to 60 km away, where the present one is young."""
import json,numpy as np,pandas as pd,os
from past_gsod import H,P,one
from concurrent.futures import ProcessPoolExecutor
T=pd.read_csv('thin2.csv').set_index('k');J={}
for k,(la,lo) in P.items():
    if T.c70[k]>.6: continue
    d=np.hypot(H.la-la,(H.lo-lo)*np.cos(np.radians(la)))*111;m=H[H.BEGIN.notna()&H.END.notna()&(d>=6)&(d<60)&(H.END.str[:4].astype(float)-H.BEGIN.str[:4].astype(float)>8)].assign(d=d)
    m=m.dropna(subset=["BEGIN","END"])
    for i,b,e,dd,n in zip(m.id,m.BEGIN,m.END,m.d,m['STATION NAME']): J.setdefault(k,[]).append((i,int(str(b)[:4]),int(str(e)[:4]),round(float(dd),1),n))
json.dump(J,open('far.json','w'));print({k:[(x[4],x[1],x[2],x[3]) for x in v] for k,v in J.items()})
if __name__=='__main__':
    with ProcessPoolExecutor(12) as p: print(sum(p.map(one,[x[:3] for v in J.values() for x in v])))
