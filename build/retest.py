"""One test of the finished model, every part at once, on years and places it has not seen.
Airports that were never in the library are rebuilt with every number taken from odd years only (temperature, wind, gusts, thunder, directions, rare extremes and rain gauges),
run once with the finished engine, and set beside the even years. The yardstick is how well the real odd years match the real even years.
usage: retest.py ROOT SITE DIR prep N | rain | tail | peaks | score     (retest.sh runs the steps in order)"""
import sys,os,json,glob,pickle,warnings,numpy as np,pandas as pd;warnings.filterwarnings('ignore');from concurrent.futures import ProcessPoolExecutor
R,SITE,D,STEP=sys.argv[1:5];A=D+'/data/air/';J=lambda f:json.load(open(f));DAYS=np.array([31,28.25,31,30,31,30,31,31,30,31,30,31]);T=pd.date_range('2010-01-01',periods=5479);YY=T.year.to_numpy();MM=T.month.to_numpy()-1;ODD=YY%2==1
save=lambda k,o:json.dump(o,open(A+k+'.json','w'),separators=(',',':'))
def gauge(a,odd):       # monthly rain and wet days from odd or even years of a gauge
    a=a[(a[:,1]==2)&(a[:,0]>=1991*12)&(a[:,2]>=25)];a=a[(a[:,0]//12).astype(int)%2==(1 if odd else 0)]
    if not len(a): return None
    m=(a[:,0]%12).astype(int)
    if np.bincount(m,minlength=12).min()<5: return None
    return [[float((a[m==q,c]/a[m==q,2]).mean()*DAYS[q]) for q in range(12)] for c in(3,4)]
if STEP=='prep':
    N=int(sys.argv[5]);os.makedirs(A,exist_ok=True)
    used={f.rsplit('-',1)[0] for f in os.listdir(SITE+'/data/days')};K=[f[:-5] for f in sorted(os.listdir(SITE+'/data/air')) if sum(map(ord,f[:-5]))%5==0 and f[:-5] not in used and os.path.exists(f'{R}/air/w/{f[:-5]}.npz')]
    K=[k for k in K if (lambda j:j['cover']>=.85 and (j['jump'] or 9)<1.6 and all(np.isfinite(np.array(j[h][q],float)).all() for h in('odd','even') for q in('max','min','sdmax','sdmin','lag')))(J(f'{R}/air/n/{k}.json'))];print(len(K),'airports outside the library could be tested')
    K=sorted(np.random.default_rng(11).permutation(K)[:N].tolist());json.dump(K,open(D+'/keys.json','w'));RN=J(R+'/air/rain.json');_,G=pickle.load(open(R+'/air/gauges.pkl','rb'));Z=pickle.load(open(R+'/build/rainpool.pkl','rb'));HV=dict(zip(Z['K'],Z['H']));SH=J(R+'/air/shapes.json');S=J('/tmp/numodd.json');rain={}
    for k in K:
        c=J(f'{SITE}/data/air/{k}.json');n=c['numbers'];o=J(f'{R}/air/n/{k}.json')['odd']
        for q in o:
            if q in n and q not in('sun',) and np.isfinite(np.array(o[q],float)).all(): n[q]=o[q]
        r=RN.get(k,{});a=G.get(r.get('id')) if r.get('src')=='gauge' else None;u=gauge(a,1) if a is not None else None;v=gauge(a,0) if a is not None else None
        if u and v: n['rain'],n['wet']=[np.round(x,2).tolist() for x in u];rain[k]=[u,v]
        if k in HV: n['heavy']=round(float(HV[k]),3)
        n['shape']=SH[k]['odd'] if k in SH else n['shape'];n['gust']=S[k]['gust'];n['stormhour']=S[k]['stormhour'];[n.pop(q,None) for q in('near','tail','peaks')];c['trim']={};save(k,c)
    json.dump(rain,open(D+'/rain.json','w'));print(len(K),'picked, with a rain gauge',len(rain))
if STEP=='tail':        # rare heat and cold from the odd years of long records, pooled
    sys.argv=['x',R,D,D+'/run/t'];exec(open(R+'/code/tailfit.py').read().split("if __name__")[0]);Z=J(R+'/build/tailtest.json');n=0
    for k in J(D+'/keys.json'):
        if k not in Z['half'] or k not in M: continue
        T={k:{q:[v[0] for v in Z['half'][k][q]] for q in('hot','cold')}};c=J(A+k+'.json');c['numbers']['tail']=fit(k);save(k,c);n+=1
    print(n,'with rare extremes from odd years')
if STEP=='peaks':
    M={k:v for f in glob.glob(D+'/run/peak.[0-9]') for k,v in J(f).items()};T=J(R+'/build/wind/realpeak.json');n=0
    def ratio(m,t): m,t=np.array(m),np.array(t);t[3]=min(t[3],1.15*t[4]);r=np.log(np.maximum(t,.5)/np.maximum(m,.5));r[3]=.7*(r[3]+r[4])/2+.3*r[2];return np.clip(r[:4],-.6,.6)
    for k in M:
        t=T.get(k,{}).get('odd');c=J(A+k+'.json')
        if not t or not t['v'] or not t['g']: continue
        lv=lambda a:np.maximum.accumulate(np.array(M[k][a][:4])+np.arange(4)*.05).round(1).tolist();c['numbers']['peaks']=dict(wind=[lv('v'),np.exp(ratio(M[k]['v'],t['v'])).round(3).tolist()],gust=[lv('g'),np.exp(ratio(M[k]['g'],t['g'])).round(3).tolist()]);save(k,c);n+=1
    print(n,'with windiest days from odd years')

def lv(v,p): return float(np.nanpercentile(v,p)) if np.isfinite(v).sum()>50 else np.nan
def fall(x,w,c):        # days a year when temperature drops c or more within w half hours
    y=x.reshape(-1);y0=pd.Series(y).rolling(w+1,min_periods=2).max().to_numpy()-y;d=np.nanmax(np.where(np.isfinite(y0),y0,-9).reshape(-1,48),1);ok=np.isfinite(x).mean(1)>.9;return 365.25*(d[ok]>=c).mean()
def spell(b): b=np.r_[0,b.astype(int),0];d=np.diff(b);s,e=np.flatnonzero(d==1),np.flatnonzero(d==-1);return ((e-s)>=3).sum()/max(len(b),1)*365.25
def temps(x,m,th,tc):
    ok=np.isfinite(x).all(1);h=np.where(ok,x.max(1),np.nan);l=np.where(ok,x.min(1),np.nan);mm=lambda v:np.array([np.nanmean(v[m==i]) for i in range(12)]);A=mm(h);a=h-A[m];q=np.isfinite(a[1:])&np.isfinite(a[:-1])
    n=lambda b:sum(DAYS[i]*np.nanmean(np.where(ok,b,np.nan)[m==i]) for i in range(12));p=np.array([np.nanmean(x[m==i],0) for i in range(12)]);p=p-p.mean(1,keepdims=True)
    return dict(high=A,low=mm(l),shape=p.ravel(),spread=np.array([np.nanstd(h[m==i]) for i in range(12)]),memory=np.corrcoef(a[1:][q],a[:-1][q])[0,1],d30=n(h>30),d35=n(h>35),warm=n(l>20),frost=n(l<0),p99=np.nanpercentile(h,99),p01=np.nanpercentile(l,1),waves=spell(np.nan_to_num(h,nan=-99)>th)/ok.mean(),fall=fall(x,2,5),rise=fall(-x,2,5))
def rose(d,v,m):      # reports come in steps of 10 degrees, so simulated directions are rounded the same way first
    x=np.where((v>1.5)&np.isfinite(d),d,np.nan);o=np.zeros((4,8,8))
    s=np.round(np.nan_to_num(x,nan=-90)/45);se=((m+1)%12)//3
    for a in range(4):
        for b in range(8): c=s[se==a][:,b*6:b*6+6].ravel();c=c[c>=0]%8;o[a,b]=np.bincount(c.astype(int),minlength=8)/max(len(c),1)
    return o.ravel()
def one(k):
    try:
        g=np.load(f'{R}/air/g/{k}.npz');x=g['x'].astype(float);x[~np.isfinite(x).all(1)]=np.nan;c=J(f'{SITE}/data/air/{k}.json');sh=0;th,tc=np.nanpercentile(np.nanmax(x[ODD],1),95),0;r=lambda q:np.fromfile(f'{D}/out/{k}.{q}','<f4').reshape(-1,48).astype(float);v=r('values');sm=pd.date_range('2001-01-01',periods=len(v)).month.to_numpy()-1
        o=[temps(v,sm,th,tc),temps(x[ODD],MM[ODD],th,tc),temps(x[~ODD],MM[~ODD],th,tc)]
        w=np.load(f'{R}/air/w/{k}.npz');gu,di,tt,se=(w[q].reshape(-1,48).astype(float) for q in('gust','dir','thunder','seen'));gu=gu/2;di=np.where(di<36,di*10,np.nan);wi=g['wind'].astype(float);obs=np.isfinite(wi).mean(1)>.6
        def windy(v,g,q): a=np.nanmax(np.where(np.isfinite(v[q]),v[q],-1),1);return dict(windmean=np.nanmean(v[q]),wind99=np.nanpercentile(a,99),gust99=np.nanpercentile(np.nanmax(np.where(np.isfinite(g[q]),g[q],-1),1),99))
        al=np.ones(len(v),bool);many=(gu>wi).sum()>400;W=[windy(r('wind'),r('gust'),al),windy(wi,np.fmax(gu,wi),ODD&obs),windy(wi,np.fmax(gu,wi),~ODD&obs)]
        for a,b in zip(o,W): a.update(b); a['gust99']=a['gust99'] if many else np.nan
        full=(se.reshape(-1,8,6).any(2).sum(1)>=6);td=tt.max(1)>0;f=lambda b,q,m:sum(DAYS[i]*b[q&(m==i)].mean() for i in range(12));t=[f(r('thunder').max(1)>0,al,sm),f(td,full&ODD,MM),f(td,full&~ODD,MM)] if full.mean()>.7 and td[full].mean()*365>2 else [np.nan]*3
        di=di if np.isfinite(di).mean()>.05 else None
        for a,b in zip(o,t): a['thunder']=b
        if os.path.exists(f'{D}/data/wind/{k}.bin') and di is not None:
            z=[rose(np.round(r('direction')/10)*10,r('wind'),sm),rose(di,wi,np.where(ODD,MM,99)),rose(di,wi,np.where(ODD,99,MM))]
            for a,b in zip(o,z): a['rose']=b
        rn=RAIN.get(k);rr=r('rain').sum(1)
        if rn:
            s=[[sum(rr[sm==i])/(sm==i).sum()*DAYS[i] for i in range(12)],[(rr[sm==i]>=1).mean()*DAYS[i] for i in range(12)]]
            for a,b in zip(o,[s,rn[0],rn[1]]): a['rain'],a['wet']=np.array(b[0]),np.array(b[1]);a['rainyear']=sum(b[0])
        return k,o
    except Exception as e: return k,repr(e)[:200]
if STEP=='score':
    K=J(D+'/keys.json');RAIN=J(D+'/rain.json')
    with ProcessPoolExecutor(4) as p: Z=dict(p.map(one,K,chunksize=4))
    bad={k:v for k,v in Z.items() if isinstance(v,str)};Z={k:v for k,v in Z.items() if k not in bad};print(len(Z),'airports scored; failed',len(bad),list(bad.items())[:3]);pickle.dump(Z,open(D+'/scores.pkl','wb'))
    rows=[]
    NAMES=[('high','Average monthly highs, °C'),('low','Average monthly lows, °C'),('shape','Usual day, half hour by half hour, °C'),('spread','Day-to-day spread of highs, °C'),('memory','Likeness of one day to the next'),('p99','Hottest 1% of days, °C'),('p01','Coldest 1% of nights, °C'),('d30','Days above 30 °C'),('d35','Days above 35 °C'),('warm','Nights above 20 °C'),('frost','Frosts'),('waves','Heatwaves a year'),('fall','Days that cool 5 °C in an hour'),('rise','Days that warm 5 °C in an hour'),('rainyear','Rain in a year, %'),('rain','Rain in a month, mm'),('wet','Wet days in a month'),('windmean','Average wind, %'),('wind99','Windiest 1% of days, %'),('gust99','Strongest 1% of gusts, %'),('thunder','Thunder days'),('rose','Wind direction, % of the time')]
    for q,nm in NAMES:
        e=[];o=[];b=[];z=[]
        for k,(s,a,v) in Z.items():
            if q not in s or q not in v: continue
            s,a,v=(np.atleast_1d(np.asarray(t[q],float)) for t in(s,a,v))
            if not (np.isfinite(s).all() and np.isfinite(a).all() and np.isfinite(v).all()): continue
            if q in('d30','d35','warm','frost') and max(s[0],a[0],v[0])<2: continue
            if '%' in nm.split(',')[-1] and q!='rose': s,a,v=100*s/v,100*a/v,100*v/v
            c=25/4 if q=='rose' else 1
            if q=='rose': f=lambda t:100*np.abs(t-v).reshape(-1,8).sum(1).mean()/2
            else: f=lambda t:np.abs(t-v).mean()
            e.append(f(s));o.append(f(a));b.append((s-v).mean());z.append(v.mean())
        rows.append(dict(what=nm,places=len(e),usual=np.mean(z),lean=np.mean(b),miss=np.median(e),chance=np.median(o),worst=np.percentile(e,90),worstchance=np.percentile(o,90)))
    X=pd.DataFrame(rows);X.to_csv(D+'/table.csv',index=False);pd.set_option('display.width',200);print(X.round(2).to_string())
