import sys,json,pickle,numpy as np,pandas as pd
D=sys.argv[1];real=pickle.load(open('freak/real.pkl','rb'));K=json.load(open('freak/keys.json'));A={a[0]:a for a in json.load(open('v7/site/data/airports.json'))}
TR=pd.date_range('1950-01-01','2025-12-31');o=[]
for k in K:
    c=json.load(open(f'v7/site/data/air/{k}.json'));p=c['period'];q=(TR.year>=p[0])&(TR.year<=p[1])
    s=np.fromfile(f'{D}/{k}.f32','f4').reshape(3,-1);r=real[k][q];mm=np.argsort(-np.array(c['numbers']['max']))[:3]+1;T=pd.date_range('2001-01-01',periods=s.shape[1]);a=s[0][np.isin(T.month,mm)];b=r[np.isin(TR[q].month,mm),0];b=b[np.isfinite(b)]
    if len(b)<500: continue
    P=[5,25,50,75,90,95,98,99,99.7];o.append([k,A[k][3],abs(A[k][4]),*(np.percentile(a,P)-np.percentile(b,P))])
d=pd.DataFrame(o,columns=['k','c','lat','p5','p25','p50','p75','p90','p95','p98','p99','p99.7']);print(len(d));print(d.iloc[:,3:].mean().round(2).to_string());print(d.groupby('c').agg({**{x:'mean' for x in d.columns[3:]},'k':'count'}).round(2).query('k>=4').to_string())
