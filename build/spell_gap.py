import json,pickle,os,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore')
real=pickle.load(open('freak/real.pkl','rb'));K=json.load(open('freak/keys.json'));A={a[0]:a for a in json.load(open('v7/site/data/airports.json'))};L=json.load(open('air/long.json'))
TR=pd.date_range('1950-01-01','2025-12-31');G=pd.date_range('2010-01-01',periods=5479);j=TR.get_indexer(G);rows=[]
for k in K:
    f=f'air/g/{k}.npz'
    if not os.path.exists(f): continue
    x=np.load(f)['x'].astype(float);x=np.where(np.isfinite(x).mean(1)[:,None]>.95,x,np.nan);hi,lo=np.nanmax(x,1),np.nanmin(x,1);r=real[k][j];c=json.load(open(f'v7/site/data/air/{k}.json'));mm=np.argsort(-np.array(c['numbers']['max']))[:3]+1;s=np.isin(G.month,mm)
    q=np.isfinite(hi)&np.isfinite(r[:,0])&s
    if q.sum()<400: continue
    a,b=hi[q],r[q,0];S=lambda v:pd.Series(np.where(q,v,np.nan)).rolling(3).min()
    y=G.year;h3a,h3b=S(hi).groupby(y).max(),S(r[:,0]).groupby(y).max()
    m=np.fromfile(f'freak/d0/{k}.f32','f4').reshape(3,-1)[0];T=pd.date_range('2001-01-01',periods=len(m));msum=pd.Series(np.where(np.isin(T.month,mm),m,np.nan));h3m=msum.rolling(3).min().groupby(T.year).max()
    y5=lambda v:pd.Series(np.where(q,v,np.nan)).rolling(5).min().groupby(y).max().mean();rows.append(dict(k=k,c=A[k][3],km=L[k][1],mean=np.mean(a-b),p95=np.percentile(a,95)-np.percentile(b,95),hot1=pd.Series(np.where(q,hi,np.nan)).groupby(y).max().mean()-pd.Series(np.where(q,r[:,0],np.nan)).groupby(y).max().mean(),hot3=h3a.mean()-h3b.mean(),made1_vs_own=msum.groupby(T.year).max().mean()-pd.Series(np.where(q,hi,np.nan)).groupby(y).max().mean(),made3_vs_own=h3m.mean()-h3a.mean(),made5_vs_own=msum.rolling(5).min().groupby(T.year).max().mean()-y5(hi),lag=pd.Series(np.where(q,hi,np.nan)).autocorr(1),laggh=pd.Series(np.where(q,r[:,0],np.nan)).autocorr(1),lagm=msum.autocorr(1)))
d=pd.DataFrame(rows);print(len(d));print(d.iloc[:,2:].mean().round(3).to_string());print(d.iloc[:,2:].median().round(3).to_string());print(d.groupby('c')[['mean','hot1','hot3','made1_vs_own','made3_vs_own']].mean().round(2).to_string())
