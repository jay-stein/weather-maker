"""Do January to March averages vary from year to year as much in the made-up weather as in real records, and how often have recent seasons really beaten 1991-2020? usage: season_spread.py ROOT OUT   (after season_spread.js)"""
import sys,json,pickle,glob,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore')
from math import erf
R,O=sys.argv[1:3];real=pickle.load(open(R+'/freak/real.pkl','rb'));M={};[M.update(json.load(open(f))) for f in glob.glob(O+'.[0-3]')];T=pd.date_range('1950-01-01','2025-12-31');q=T.month<=3;out=[]
for k,(a,b) in M.items():
    if k not in real: continue
    d=pd.DataFrame(real[k],index=T,columns=['hi','lo','rain'])[q];d['t']=(d.hi+d.lo)/2;g=d.groupby(d.index.year);t=g.t.mean().where(g.t.count()>=80);r=(g.rain.mean()*90).where(g.rain.count()>=80);t,r=t.loc[1991:],r.loc[1991:]
    base=t.loc[1991:2020];rb=r.loc[1991:2020]
    if base.count()<25: continue
    z=t.dropna();sd=np.std(z-np.polyval(np.polyfit(z.index,z,1),z.index),ddof=2);A,B=np.array(a['t']),np.array(b['t'])
    late=t.loc[2016:2024].dropna();p=.5*(1+erf((B.mean()-A.mean())/A.std(ddof=1)/2**.5))
    out.append(dict(sd=sd,made=A.std(ddof=1),chance=min(.95,max(.05,p)),came=(late>base.mean()).mean() if len(late)>=6 else np.nan,rcv=np.std(np.cbrt(rb.dropna()),ddof=1) if rb.count()>=25 and rb.mean()>30 else np.nan,rmade=np.std(np.cbrt(a['r']),ddof=1)))
z=pd.DataFrame(out);print(len(z),'places; made/real spread: temperature',(z.made/z.sd).median(),'rain',(z.rmade/z.rcv).median());y=z.dropna(subset=['came']);print('2016-2024 beat the 1991-2020 average: claimed',y.chance.mean(),'came',y.came.mean());print(y.groupby(pd.cut(y.chance,[0,.6,.7,.8,.9,1]),observed=True)[['chance','came']].agg(['mean','size']).round(2))
