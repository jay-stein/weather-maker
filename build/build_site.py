"""Assemble site/data from the measured numbers, history, projections and test results."""
import sys,json,shutil,subprocess,numpy as np,pandas as pd;R=sys.argv[1];sys.path.insert(0,R+'/pkg')
from tempsim import validate as v
from concurrent.futures import ProcessPoolExecutor
S=pd.read_csv(R+'/code/stations.csv').set_index('key');P=list(S.index[S.page==1])
J=lambda f:json.load(open(f'{R}/build/{f}.json'))
N,H,G,Z,X2=J('numbers'),J('history'),J('gmst'),J('zonal'),J('spread');TXT=json.load(open(R+'/code/climates.json'))
for l in open(R+'/code/descriptions.txt'): a,b=l.rstrip('\n').split('|');TXT[a]=dict(text=b)
CY=J('cycles');CYC=CY['cities']
REGION={a:r for r,l in {'Australia and the Pacific':'Australia,New Zealand,Fiji,New Caledonia,Papua New Guinea','Africa':'Egypt,Kenya,South Africa,Nigeria,Morocco,Algeria,Tunisia,Libya,Senegal,Ghana,Côte d’Ivoire,Ethiopia,Sudan,Uganda,Tanzania,Angola,DR Congo,Zambia,Zimbabwe,Madagascar,Namibia','Middle East and Central Asia':'United Arab Emirates,Iran,Iraq,Kuwait,Saudi Arabia,Qatar,Israel,Lebanon,Jordan,Türkiye,Azerbaijan,Oman,Uzbekistan,Kazakhstan,Afghanistan','South Asia':'India,Pakistan,Bangladesh,Sri Lanka,Nepal','South-East Asia':'Singapore,Thailand,Vietnam,Cambodia,Malaysia,Indonesia,Philippines,Myanmar','East Asia':'China,Japan,South Korea,Taiwan,Mongolia','North America':'United States,Canada','Latin America and the Caribbean':'Mexico,Brazil,Argentina,Peru,Chile,Cuba,Puerto Rico,Guatemala,Costa Rica,Panama,Colombia,Venezuela,Ecuador,Bolivia,Paraguay,Uruguay,Jamaica','Europe':'United Kingdom,France,Russia,Iceland,Spain,Germany,Finland,Italy,Sweden,Ireland,Portugal,Greece,Austria,Switzerland,Netherlands,Belgium,Denmark,Norway,Poland,Czechia,Hungary,Romania,Bulgaria,Serbia,Ukraine'}.items() for a in l.split(',')}
assert not set(S.country)-set(REGION),set(S.country)-set(REGION)
EDGE=np.r_[0,np.arange(1.5,70,2)]*.5144      # two-knot steps, so whole-knot reports fall evenly
def windbars(v): v=v[np.isfinite(v)];h=np.histogram(v,EDGE)[0]/len(v);return h
z=np.load(R+'/data/pattern.npz');ok=[i for i,m in enumerate(z['models']) if m!='MPI-ESM1-2-LR'];X=z['x'][ok];C=list(z['cities'])
T=pd.read_pickle(R+'/build/odd/res.pkl')
def k(D): 
    D=D.dropna();n=len(D)/365.25;return [round(float(q),2) for q in(D['mean'].mean(),(D['max']>=30).sum()/n,(D['max']>=35).sum()/n,(D['min']>=20).sum()/n,(D['min']<=0).sum()/n,D['max'].quantile(.99),D['min'].quantile(.01))]
def f(c):
    subprocess.run(['node',R+'/code/run_engine.js',R+'/build',R+'/build/sim','60',c],check=True)
    s=np.fromfile(f'{R}/build/sim/{c}.f32','<f4').reshape(-1,48).astype(float);s=pd.DataFrame(s,index=pd.date_range('2001-01-01',periods=len(s)))
    q=np.load(f'{R}/data/w/{c}.npz');d=pd.DataFrame(q['x'].astype(float),index=pd.date_range(str(q['start']),periods=len(q['x'])))
    w=np.fromfile(f'{R}/build/sim/{c}.wx','<f4').reshape(5,-1)[2];a,b=windbars(np.load(f'{R}/data/e/{c}.npz')['wind']),windbars(w);n=max(4,int(np.flatnonzero(np.maximum(a,b)>.002)[-1])+1)
    good=d.notna().all(axis=1).groupby(d.index.year).sum();y=good.index[good>=60]
    return k(v.daily(d)),k(v.daily(s)),dict(real=a[:n].round(4).tolist(),made=b[:n].round(4).tolist()),[int(y[0]),int(y[-1])],round(float(d.notna().all(axis=1).mean()),2)
TR='''const fs=require('fs'),E=require(process.argv[1]+'/site/engine.js'),B=process.argv[1]+'/build',N=JSON.parse(fs.readFileSync(B+'/numbers.json')),R=f=>{const b=fs.readFileSync(B+'/'+f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)},L=E.openLibrary(JSON.parse(fs.readFileSync(B+'/library.json')),R('library.bin'),N,R('weather.bin')),c=process.argv[2],r=E.prepare(L,N[c],c),f=v=>v.map(x=>+x.toFixed(3));console.log(JSON.stringify({max:f(r.trimMax),min:f(r.trimMin),wet:r.wet}))'''
def tr(c): import os;return json.loads(subprocess.run(['node','-e',TR,os.path.abspath(R),c],check=True,capture_output=True,text=True).stdout)
if __name__=='__main__':
    import os;os.makedirs(R+'/build/sim',exist_ok=True)
    with ProcessPoolExecutor(4) as p: K=dict(zip(P,p.map(f,P)));Q=dict(zip(P,p.map(tr,P)))
    out=[];W=J('weibull')
    for c in P:
        a=X[:,:,:,C.index(c)];y=a.mean((1,2));m=a.mean(0)
        out.append(dict(key=c,name=S.name[c] if isinstance(S.name,pd.Series) else S['name'][c],country=S.country[c],lat=float(S.lat[c]),lon=float(S.lon[c]),region='Europe' if c=='istanbul' else 'East Asia' if c in('vladivostok','yakutsk','novosibirsk') else REGION[S.country[c]],period=K[c][3],cover=K[c][4],wind=dict(K[c][2],k=round(W[c]['real']['k'],2),a=round(W[c]['real']['a'],2),kmade=round(W[c]['sim']['k'],2)),cycles={q:{e:[round(x,3) for x in CYC[c][q][e]['by']] for e in('max','min','rain')}|{'share':round(max(CYC[c][q][e]['share'] for e in('max','min','rain') if any(CYC[c][q][e]['by'])) if any(any(CYC[c][q][e]['by']) for e in('max','min','rain')) else 0,3)} for q in('nino','iod','nao')},cyclesource=CYC[c]['source'],numbers=N[c],trim=Q[c],
          warm=dict(max=m[0].round(3).tolist(),min=m[1].round(3).tolist(),mean=round(float(y.mean()),2),lo=round(float(np.quantile(y,.1)),2),hi=round(float(np.quantile(y,.9)),2)),
          spread=dict(max=X2[c]['max'],min=X2[c]['min']),rain=dict(year=X2[c]['rain'],month=X2[c]['rainmonth'],agree=X2[c]['agree']),climate=TXT[c],history=H[c],check=dict(real=K[c][0],made=K[c][1],err=[round(float(T.loc[(c,'sim'),q]),2) for q in('mean_max','mean_min','p99_max')],yard=[round(float(T.loc[(c,'real'),q]),2) for q in('mean_max','mean_min','p99_max')]),unseen=c in('sydney','london','newyork','moscow')))
        
    # one small file per city, and a light index of them all
    shutil.rmtree(R+'/site/data/city',ignore_errors=True);os.makedirs(R+'/site/data/city');index=[]
    D=lambda o,f:json.dump(o,open(R+'/site/data/'+f,'w'),separators=(',',':'),ensure_ascii=False)
    for o in out:
        D(o,f"city/{o['key']}.json");r,m=o['check']['real'],o['check']['made'];index.append(dict(key=o['key'],name=o['name'],country=o['country'],region=o['region'],lat=o['lat'],lon=o['lon'],pace=o['warm']['mean'],unseen=o['unseen'],check=[r[1],m[1],r[5],m[5],r[6],m[6]],err=o['check']['err'],yard=o['check']['yard']))
    lib=json.load(open(R+'/build/library.json'));lk=[x['key'] for x in lib['cities']]
    used=['max','min','sdmax','sdmin','skmax','skmin','lag','drop','lat','peak']
    D(dict(cities=index,units=CY['units'],season=CY['season'],wind=[round(float(np.mean([W[c][q]['k'] for c in P])),2) for q in('real','sim')],library={q:{u:N[q][u] for u in used} for q in lk},libraryNames={q:S['name'][q] for q in lk},zonal=Z),'cities.json')
    for a in('library.json','gmst.json'): shutil.copy(f'{R}/build/{a}',f'{R}/site/data/{a}')
    import base64;json.dump({'base64':base64.b64encode(open(R+'/build/weather.bin','rb').read()).decode()},open(R+'/site/data/weather.json','w'));json.dump({'base64':base64.b64encode(open(R+'/build/library.bin','rb').read()).decode()},open(R+'/site/data/patterns.json','w'))
    # land outline for the map: longitude, latitude to one decimal, as an SVG path on a 360 by 140 sheet (80 N to 60 S)
    T=json.load(open(R+'/raw/map/package/land-110m.json'));sx,sy=T['transform']['scale'];tx,ty=T['transform']['translate'];arcs=[]
    for a in T['arcs']: q=np.cumsum(a,0);arcs.append([(x*sx+tx,y*sy+ty) for x,y in q])
    def ring(r):
        p=[]
        for i in r: a=arcs[i] if i>=0 else arcs[~i][::-1];p+=a[1:] if p else a
        return p
    path=''
    for g in T['objects']['land']['geometries']:
        for poly in g['arcs'] if g['type']=='MultiPolygon' else [g['arcs']]:
            for r in poly:
                p=ring(r)
                if max(y for _,y in p)<-60: continue
                x=np.unwrap([a for a,_ in p],period=360)      # pieces that cross the date line are drawn on both edges
                for off in (0,360,-360):
                    if off==0 or (x+off).min()<180-1e-6 and (x+off).max()>-180+1e-6 and (x.max()>180.01 or x.min()<-180.01): path+='M'+'L'.join(f'{a+off+180:.1f} {80-b:.1f}' for a,(_,b) in zip(x,p))+'Z'
    D(dict(path=path),'land.json');print('land',len(path))
