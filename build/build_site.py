"""Assemble site/data from the measured numbers, history, projections and test results."""
import sys,json,shutil,subprocess,numpy as np,pandas as pd;R=sys.argv[1];sys.path.insert(0,R+'/pkg')
from tempsim import validate as v
from concurrent.futures import ProcessPoolExecutor
S=pd.read_csv(R+'/code/stations.csv').set_index('key');P=list(S.index[S.page==1])
J=lambda f:json.load(open(f'{R}/build/{f}.json'))
N,H,G,Z,X2=J('numbers'),J('history'),J('gmst'),J('zonal'),J('spread');TXT=json.load(open(R+'/code/climates.json'))
z=np.load(R+'/data/pattern.npz');ok=[i for i,m in enumerate(z['models']) if m!='MPI-ESM1-2-LR'];X=z['x'][ok];C=list(z['cities'])
T=pd.read_pickle(R+'/build/odd/res.pkl')
def k(D): 
    D=D.dropna();n=len(D)/365.25;return [round(float(q),2) for q in(D['mean'].mean(),(D['max']>=30).sum()/n,(D['max']>=35).sum()/n,(D['min']>=20).sum()/n,(D['min']<=0).sum()/n,D['max'].quantile(.99),D['min'].quantile(.01))]
def f(c):
    subprocess.run(['node',R+'/code/run_engine.js',R+'/build',R+'/build/sim','60',c],check=True)
    s=np.fromfile(f'{R}/build/sim/{c}.f32','<f4').reshape(-1,48).astype(float);s=pd.DataFrame(s,index=pd.date_range('2001-01-01',periods=len(s)))
    q=np.load(f'{R}/data/w/{c}.npz');d=pd.DataFrame(q['x'].astype(float),index=pd.date_range(str(q['start']),periods=len(q['x'])))
    return k(v.daily(d)),k(v.daily(s))
TR='''const fs=require('fs'),E=require(process.argv[1]+'/site/engine.js'),B=process.argv[1]+'/build',N=JSON.parse(fs.readFileSync(B+'/numbers.json')),R=f=>{const b=fs.readFileSync(B+'/'+f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)},L=E.openLibrary(JSON.parse(fs.readFileSync(B+'/library.json')),R('library.bin'),N,R('weather.bin')),c=process.argv[2],r=E.prepare(L,N[c],c),f=v=>v.map(x=>+x.toFixed(3));console.log(JSON.stringify({max:f(r.trimMax),min:f(r.trimMin),wet:r.wet}))'''
def tr(c): import os;return json.loads(subprocess.run(['node','-e',TR,os.path.abspath(R),c],check=True,capture_output=True,text=True).stdout)
if __name__=='__main__':
    import os;os.makedirs(R+'/build/sim',exist_ok=True)
    with ProcessPoolExecutor(4) as p: K=dict(zip(P,p.map(f,P)));Q=dict(zip(P,p.map(tr,P)))
    out=[]
    for c in P:
        a=X[:,:,:,C.index(c)];y=a.mean((1,2));m=a.mean(0)
        per=[2003,2012] if c=='johannesburg' else [2010,2024]
        out.append(dict(key=c,name=S.name[c] if isinstance(S.name,pd.Series) else S['name'][c],country=S.country[c],lat=float(S.lat[c]),lon=float(S.lon[c]),period=per,numbers=N[c],trim=Q[c],
          warm=dict(max=m[0].round(3).tolist(),min=m[1].round(3).tolist(),mean=round(float(y.mean()),2),lo=round(float(np.quantile(y,.1)),2),hi=round(float(np.quantile(y,.9)),2)),
          spread=dict(max=X2[c]['max'],min=X2[c]['min']),rain=dict(year=X2[c]['rain'],month=X2[c]['rainmonth'],agree=X2[c]['agree']),climate=TXT[c],history=H[c],check=dict(real=K[c][0],made=K[c][1],err=[round(float(T.loc[(c,'sim'),q]),2) for q in('mean_max','mean_min','p99_max')],yard=[round(float(T.loc[(c,'real'),q]),2) for q in('mean_max','mean_min','p99_max')]),unseen=c in('sydney','london','newyork','moscow')))
        print(c,K[c],out[-1]['warm']['mean'])
    lib=json.load(open(R+'/build/library.json'));lk=[x['key'] for x in lib['cities']]
    used=['max','min','sdmax','sdmin','skmax','skmin','lag','drop','lat','peak']
    json.dump(dict(cities=out,library={q:{u:N[q][u] for u in used} for q in lk},libraryNames={q:S['name'][q] for q in lk},zonal=Z),open(R+'/site/data/cities.json','w'),separators=(',',':'),ensure_ascii=False)
    for a in('library.json','gmst.json'): shutil.copy(f'{R}/build/{a}',f'{R}/site/data/{a}')
    import base64;json.dump({'base64':base64.b64encode(open(R+'/build/weather.bin','rb').read()).decode()},open(R+'/site/data/weather.json','w'));json.dump({'base64':base64.b64encode(open(R+'/build/library.bin','rb').read()).decode()},open(R+'/site/data/patterns.json','w'))
