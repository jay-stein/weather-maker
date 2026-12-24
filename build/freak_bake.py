"""Writes `freak` into each place's file: the usual size and spread of its yearly extremes, for "How freak was that?". usage: freak_bake.py ROOT SITE years.pkl list|write [SIM PARTS]
Rules (tested on hidden years by freak_test.py): yearly extremes follow a generalised extreme value curve. The middle comes from the place's own long record, the spread from its record and others within a few hundred km,
and the shape is one number for each kind of event, worldwide. How strongly heat and cold follow local warming comes from every long record within reach. Rain grows by one worldwide rate."""
import sys,json,glob,os,re,pickle,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore');from math import gamma
from collections import Counter
R,V,F,MODE=sys.argv[1:5];real=pickle.load(open(F,'rb'));Y=np.arange(1950,2026);RUNS=(1,2,3,4,5,7);KIND=('hot','cold','wet');RATE=.055;BASE={'hot':.8,'cold':1.75};HEAVIER={'hot':.03,'cold':0,'wet':.03};OWN={'hot':.5,'cold':.8,'wet':.5}
E=[[1950,.2],[1960,.22],[1970,.27],[1980,.4],[1990,.55],[2000,.7],[2010,.94],[2020,1.2],[2025,1.335]];world=np.interp(Y,*zip(*E))
C={os.path.basename(f)[:-5]:json.load(open(f)) for f in glob.glob(V+'/data/air/*.json')+glob.glob(V+'/data/city/*.json')};PATH={os.path.basename(f)[:-5]:f for f in glob.glob(V+'/data/air/*.json')+glob.glob(V+'/data/city/*.json')}
AI={a[0]:(a[4],a[5]) for a in json.load(open(V+'/data/airports.json'))}|{c['key']:(c['lat'],c['lon']) for c in json.load(open(V+'/data/cities.json'))['cities']}
L=json.load(open(R+'/air/long.json'));W=json.load(open(R+'/air/longrain.json'));G=pd.read_csv(R+'/code/ghcn.csv').set_index('key').id
KS=sorted(k for k in C if k in AI);la,lo=np.array([AI[k] for k in KS]).T
def dist(a,o): a,o=np.radians(a),np.radians(o);p,q=np.radians(la),np.radians(lo);return 6371*np.arccos(np.clip(np.sin(a)*np.sin(p)+np.cos(a)*np.cos(p)*np.cos(o-q),-1,1))
DI=np.array([dist(*AI[k]) for k in KS])
for k in KS:   # the main cities: their own long record, or that of an airport close by
    if not k.islower(): continue
    g=G.get(k)
    if isinstance(g,str) and g in real and 'hot1' in real[g]: L[k]=[g,None]
    else:
        i=KS.index(k);n=[KS[j] for j in np.argsort(DI[i])[1:6] if DI[i][j]<20 and KS[j] in L]
        if n: L[k]=[L[n[0]][0],round(float(DI[i][KS.index(n[0])]),1)]
def smooth(s):
    s=np.append(np.array(s)/100,s[-1]/100)[:76];o=[]
    for i in range(76): j=np.arange(max(0,i-15),min(76,i+16));o.append(np.polyval(np.polyfit(j,s[j],1),i))
    return np.array(o)
def ref(k,v): p=C[k]['period'];return v-v[(Y>=p[0])&(Y<=p[1])].mean()
H={k:ref(k,smooth(C[k]['since'])) if C[k].get('since') else ref(k,world)*C[k]['warm']['mean'] for k in KS}
def rec(k,ev):
    d=(W if ev[:3]=='wet' else L).get(k);o=real.get(d[0]) if d else None;return None if o is None else o.get(ev)
def lm(v): v=np.sort(v);n=len(v);j=np.arange(n);b0=v.mean();b1=(j*v).sum()/n/(n-1);b2=(j*(j-1)*v).sum()/n/(n-1)/(n-2);l2=2*b1-b0;return b0,l2,(6*b2-6*b1+b0)/l2
def shape(t3): c=2/(3+t3)-np.log(2)/np.log(3);return 7.859*c+2.9554*c*c
ix={k:i for i,k in enumerate(KS)}
def slopes(e,years=Y>0):   # deg C of extreme for each deg C of local warming, place by place
    n=np.zeros(len(KS));d=np.zeros(len(KS));seen=set()
    for k in KS:
        x=rec(k,e+'3')
        if x is None or L[k][0] in seen: continue
        q=np.isfinite(x)&years
        if q.sum()<22 or np.ptp(Y[q])<40: continue
        seen.add(L[k][0]);g=H[k][q];y=x[q];g=g-g.mean();n[ix[k]]=(g*(y-y.mean())).sum();d[ix[k]]=(g*g).sum()
    w=np.exp(-(DI/600)**2)/np.maximum(1,(DI<250)@(d>0).astype(float))[None,:];t=1.5*np.median(d[d>0]);return dict(zip(KS,np.clip((w@n+t*BASE[e])/(w@d+t),.2,3)))
def adjusted(k,ev,SL):
    x=rec(k,ev)
    if x is None: return None
    e=ev[:-1]
    if e=='wet': return x*np.exp(-RATE*ref(k,world))
    x=x-H[k]*SL[e][k];return -x if e=='cold' else x
def curves(ev,SL,years=Y>0,least=25):   # {place: [middle, spread, years used]}, shape
    e=ev[:-1];o={}
    for k in KS:
        x=adjusted(k,ev,SL)
        if x is None: continue
        v=x[np.isfinite(x)&years]
        if len(v)>=least and np.ptp(v)>0: o[k]=(*lm(v),len(v))
    K=list(o);m,s,t,n=np.array([o[k] for k in K]).T;rel=s/m if e=='wet' else s;I=[ix[k] for k in K];w=np.exp(-(DI[np.ix_(I,I)]/250)**2);np.fill_diagonal(w,0);near=(w@rel+np.median(rel))/(w.sum(1)+1);r=OWN[e]*rel+(1-OWN[e])*near;return {k:[m[i],r[i]*(m[i] if e=='wet' else 1),int(n[i])] for i,k in enumerate(K)},shape(t.mean())-HEAVIER[e]
if __name__=='__main__':
    SL={e:slopes(e) for e in('hot','cold')};A={};SH={}
    for e in KIND:
        for r in RUNS: A[e+str(r)],SH[e+str(r)]=curves(e+str(r),SL)
    print('shapes',{k:round(v,3) for k,v in SH.items()});none=[k for k in KS if any(k not in A[q] for q in A)];print(len(KS),'places; no long temperature record',sum(k not in A['hot1'] for k in KS),'no long gauge',sum(k not in A['wet1'] for k in KS))
    for k in('perth','london','paris','portland','PDX','KPDX','darwin','sydney'):
        if k in SL['hot']: print(k,L.get(k),'slopes',round(SL['hot'][k],2),round(SL['cold'][k],2),{q:[round(float(z),1) for z in A[q][k]] for q in('hot1','hot3','cold1','wet1') if k in A[q]})
    if MODE=='list':
        extra=[k for k in json.load(open(R+'/freak/keys.json')) if k not in none];json.dump(none+extra,open(R+'/freak/need.json','w'));print(len(none),'to simulate, and',len(extra),'to learn the gap from')
    if MODE=='write':
        SIM={};[SIM.update(json.load(open(f'{sys.argv[5]}.{i}'))) for i in range(int(sys.argv[6]))];GAP={}
        def model(k,ev):
            v=np.array(SIM[k][0][ev],float);return lm(-v if ev[0]=='c' else v)[:2]
        # where a place has no long record: what the page's own weather makes, moved by its usual gap from the records at places that have both
        for ev in A:
            z=[(A[ev][k],model(k,ev)) for k in SIM if k in A[ev]];wet=ev[0]=='w'
            d=np.array([(a[0]/m[0]-1)*m[0]/m[1] if wet else (a[0]-m[0])/m[1] for a,m in z]);r=np.array([a[1]/m[1] for a,m in z]);GAP[ev]=(float(np.median(d)),float(np.median(r)));print(ev,'gap',round(np.median(d),2),'+-',round(1.48*np.median(abs(d-np.median(d))),2),'spread ratio',round(np.median(r),2),'+-',round(1.48*np.median(abs(r-np.median(r))),2),len(z))
        f=lambda v:float(f'{v:.4g}')
        for k in KS:
            o={'b':[f(SL['hot'][k]),f(SL['cold'][k])],'n':[0,0],'km':[None,None],'yrs':[None,None],'top':{}}
            for e in KIND:
                j=int(e=='wet');o[e]=[]
                for r in RUNS:
                    ev=e+str(r)
                    if k in A[ev]:
                        m,s,n=A[ev][k];o['n'][j]=max(o['n'][j],n)
                        x=rec(k,ev);q=Y[np.isfinite(x)]
                        if r==1: o['km'][j]=(W if j else L)[k][1];o['yrs'][j]=[int(q[0]),int(q[-1])]
                        i=int(np.nanargmin(x) if e=='cold' else np.nanargmax(x));o['top'][ev]=[round(float(x[i]),1),int(Y[i])]
                    else: a,b=model(k,ev);m,s=a+GAP[ev][0]*b,b*GAP[ev][1]
                    o[e].append([f(-m if e=='cold' else m),f(s)])
            t=open(PATH[k]).read();c=json.loads(t);c.pop('freak',None);c['freak']=o;open(PATH[k],'w').write(json.dumps(c,separators=(',',':'),ensure_ascii='\\u' in t))
        json.dump({k:round(float(v),3) for k,v in SH.items()},open(R+'/freak/shapes.json','w'));print('written',len(KS))
