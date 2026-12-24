"""Turn the airport measurements into page files. usage: air_build.py ROOT
 step 1 writes build/air_sets.json (everything but the practice run); then run air_pack.js, which adds the practice run and writes site/data/air/ICAO.json. Also writes site/data/airports.json."""
import sys,os,json,re,warnings,numpy as np,pandas as pd,airportsdata,pytz;warnings.filterwarnings('ignore')
from concurrent.futures import ProcessPoolExecutor
R=os.path.abspath(sys.argv[1]);sys.argv=['weibull.py',R];exec(open(R+'/code/weibull.py').read().split('def f(c)')[0])
C=pd.read_pickle(R+'/air/cand2.pkl').set_index('ICAO');S=pd.read_csv(R+'/code/stations.csv').set_index('key');N=json.load(open(R+'/build/numbers.json'));RA=json.load(open(R+'/air/rain.json'));CY=json.load(open(R+'/air/cycles.json'));SP=json.load(open(R+'/air/root/build/spread.json'))
z=np.load(R+'/air/root/data/pattern.npz');X=z['x'][[i for i,m in enumerate(z['models']) if m!='MPI-ESM1-2-LR']];PI={c:i for i,c in enumerate(z['cities'])};E=dict(np.load(R+'/air/era.npz'));EI={k:i for i,k in enumerate(E['keys'])};AD=airportsdata.load('ICAO')
# ---- sunshine: yearly share from ERA5 cloud, corrected towards the published hours of nearby cities ----
def dl(la):
    d=np.arange(15,365,30.4);dec=-.4091*np.cos(2*np.pi*(d+10)/365.25);return 24/np.pi*np.arccos(np.clip(-np.tan(np.radians(la))*np.tan(dec),-1,1))+.01
def cloud(k,lo): h=(E['hour']+lo/15)%24;w=np.clip(1-abs(h-12)/6.5,0,1);return (E['cloud'][EI[k]]*w).sum(1)/w.sum()
def feat(k,la,lo): d=dl(la);x=(cloud(k,lo)*d).sum()/d.sum();return [1,x,x*x,abs(la)/50,(la/50)**2]
F=np.array([feat(k,S.lat[k],S.lon[k]) for k in S.index]);y=np.array([(np.array(N[k]['sun'])*dl(S.lat[k])).sum()/dl(S.lat[k]).sum() for k in S.index]);B=np.linalg.lstsq(F,y,rcond=None)[0];RES=y-F@B
def sunyear(k,la,lo):
    d=np.hypot((S.lat.values-la)*111,((S.lon.values-lo+180)%360-180)*111*np.cos(np.radians(la)));w=np.exp(-d/600);return float(np.clip(np.dot(feat(k,la,lo),B)+(w@RES)/(w.sum()+.5),5,95))
G=np.array([.25,.5,1,2,4,8])
def sun(k,n,la,lo,cc):
    d=dl(la);t=sunyear(k,la,lo);L=np.array(n['sunby'],float)
    if cc>=.4 and np.isfinite(L).all():
        yr=(L*d).sum(1)/d.sum()      # rises with the power
        if yr[0]<t<yr[-1]: x=np.interp(t,yr,np.log(G));return [float(np.interp(x,np.log(G),L[:,m])) for m in range(12)],'reports'
    m=100*(1-cloud(k,lo));m=m*t/((m*d).sum()/d.sum());return np.clip(m,3,97).tolist(),'era5'
def bars(v): e=np.r_[0,np.arange(1.5,70,2)]*.5144;v=v[np.isfinite(v)];return np.histogram(v,e)[0]/max(1,len(v))
r3=lambda v:[round(float(x),3) for x in v]
def one(k):
    f=f'{R}/air/n/{k}.json'
    if not os.path.exists(f): return k,'not measured'
    try: w=np.load(f'{R}/air/g/{k}.npz')['wind'].astype('float32').ravel()
    except Exception: return k,'still being written'
    j=json.load(open(f));n=j['all'];c=C.loc[k];la,lo=float(c.la),float(c.lo)
    n8={q:r3(n[q]) for q in('max','min','sdmax','sdmin','skmax','skmin','lag','drop','dew','sddew','windlow','windhigh','windk')}
    n8['windlow']=[max(0,v) for v in n8['windlow']];n8['windhigh']=[max(.1,v) for v in n8['windhigh']];n8['lag']=[min(.95,max(0,v)) for v in n8['lag']]
    if not all(np.isfinite(v).all() for v in n8.values()): return k,'gaps'
    if j['jump'] is not None and j['jump']>3.5: return k,'jumps between years'
    s,ss=sun(k,n,la,lo,j['cloudcover'] or 0);n8.update(rain=RA[k]['rain'],wet=RA[k]['wet'],sun=r3(s),lat=round(la,3),peak=round(n['peak'],3),yearsd=round(n['yearsd'] if np.isfinite(n['yearsd']) else .4,3),noon=n['noon']%24)
    w=w[np.isfinite(w)];q=fit(w);h=bars(w);nb=max(4,int(np.flatnonzero(h>.002)[-1])+1)
    a=X[:,:,:,PI[k]];yv=a.mean((1,2));m=a.mean(0);P=SP[k];cy=CY[k]
    return k,dict(key=k,lat=round(la,3),lon=round(lo,3),period=j['years'],cover=j['cover'],wind=dict(real=[round(float(v),4) for v in h[:nb]],k=round(float(q['k']),2),a=round(float(q['a']),2)),
      cycles={u:{e:cy[u][e]['by'] for e in('max','min','rain')}|{'share':round(max([cy[u][e]['share'] for e in('max','min','rain') if any(cy[u][e]['by'])] or [0]),3)} for u in('nino','iod','nao')},cyclesource=cy['source'],numbers=n8,
      warm=dict(max=r3(m[0]),min=r3(m[1]),mean=round(float(yv.mean()),2),lo=round(float(np.quantile(yv,.1)),2),hi=round(float(np.quantile(yv,.9)),2)),spread=dict(max=P['max'],min=P['min']),rain=dict(year=P['rain'],month=P['rainmonth'],agree=P['agree']),
      top=j['top'],source=dict(rain=RA[k]['src'],km=RA[k].get('km'),sun=ss))
if __name__=='__main__':
    K=list(C.index[~C.dup]);out={};no={}
    with ProcessPoolExecutor(4) as p:
        for k,o in p.map(one,K,chunksize=16):
            if isinstance(o,str): no[k]=o
            else: out[k]=o
    print(len(out),'airports;',pd.Series(no).value_counts().to_dict())
    # one airport for each spot: of any two within 6 km, keep the better record
    ks=sorted(out,key=lambda k:-out[k]['cover']);keep=[];la=[];lo=[]
    for k in ks:
        a,b=out[k]['lat'],out[k]['lon']
        if la and (np.hypot((np.array(la)-a)*111,(np.array(lo)-b)*111*np.cos(np.radians(a)))<6).any(): continue
        keep.append(k);la.append(a);lo.append(b)
    print('kept',len(keep))
    CN=dict(pytz.country_names);CN.update(GB='United Kingdom',KR='South Korea',KP='North Korea',TR='Türkiye',CI='Côte d’Ivoire',CD='DR Congo',CG='Congo',XK='Kosovo',VI='US Virgin Islands',FM='Micronesia',MM='Myanmar',CZ='Czechia',MO='Macau',RE='Réunion',CW='Curaçao',PS='Palestinian territories',FK='Falkland Islands',SX='Sint Maarten',BQ='Caribbean Netherlands')
    def name(k):
        a=AD.get(k,{});ap=(a.get('name') or C.loc[k,'STATION NAME'].title()).strip();c=re.sub(r'\s*\(.*?\)','',(a.get('city') or '')).strip().split('/')[0].strip();sh=re.sub(r"\s*\b(International|Regional|Municipal|County|Airport|Airfield|Aerodrome|Air Base|Intl|Memorial|Field)\b",'',ap).strip(' -/,') or ap
        return c or sh,a.get('subd') or '',CN.get(C.cc[k],C.cc[k]),ap,sh
    I={k:name(k) for k in keep};own={(s['name'],s.country) for _,s in S.iterrows()};cnt=pd.Series([I[k][0]+'|'+(I[k][1] if I[k][2] in('United States','Canada','Australia') else '')+'|'+I[k][2] for k in keep]).value_counts();rows=[]
    for k in sorted(keep):
        c,sub,co,ap,sh=I[k];st=sub if co in('United States','Canada','Australia') else '';label=c
        if (cnt[c+'|'+st+'|'+co]>1 or (c,co) in own) and sh.lower()!=c.lower():
            q=re.sub(r'^'+re.escape(c)+r'\b[\s\-/,–]*','',sh).strip() or sh;label=f'{c} ({q})'
        rows.append([k,label,st,co,round(out[k]['lat'],2),round(out[k]['lon'],2),out[k]['warm']['mean'],ap])
    json.dump(rows,open(R+'/site/data/airports.json','w'),separators=(',',':'),ensure_ascii=False);json.dump({k:out[k] for k in keep},open(R+'/build/air_sets.json','w'),separators=(',',':'),ensure_ascii=False)
    print(rows[:4],len({r[3] for r in rows}),'countries',os.path.getsize(R+'/site/data/airports.json')//1000,'kB');src=pd.Series([out[k]['source']['sun'] for k in keep]).value_counts();print(src.to_dict(),pd.Series([out[k]['source']['rain'] for k in keep]).value_counts().to_dict())
    d=pd.Series([r[1]+r[2]+r[3] for r in rows]).value_counts();print('same label',d[d>1].head(8).to_dict())
    # climate of every place this year, for the twins: highs and lows in half degrees, rain as 3*sqrt(mm+5), months from midwinter
    import base64;GM=json.load(open(R+'/site/data/gmst.json'))['ssp245']['best'];keys=[];V=[]
    full={c['key']:json.load(open(f"{R}/site/data/city/{c['key']}.json")) for c in json.load(open(R+'/site/data/cities.json'))['cities']}|{k:out[k] for k in keep}
    for k,o in full.items():
        g=GM[26]-np.mean(GM[o['period'][0]-2000:o['period'][1]-1999]);n=o['numbers'];rl=lambda v:np.roll(v,0 if n['lat']>=0 else 6)
        V.append(np.r_[2*rl(np.array(n['max'])+np.array(o['warm']['max'])*g),2*rl(np.array(n['min'])+np.array(o['warm']['min'])*g),3*np.sqrt(rl(np.array(n['rain'])*np.exp(np.array(o['rain']['month'])*g))+5)]);keys.append(k)
    V=np.clip(np.round(V),-127,127).astype('int8');json.dump(dict(keys=keys,base64=base64.b64encode(V.tobytes()).decode()),open(R+'/site/data/twins.json','w'));print('twins',V.shape)
