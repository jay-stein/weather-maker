"""The size of rare heat and cold at every place: from its own long record where there is one, blended with what similar and nearby places show. usage: tailpool.py ROOT -> build/tailtargets.json"""
import sys,json,pickle,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore');R=sys.argv[1];sys.argv=['x',R]
exec(open(R+'/code/tails.py').read().split("def rec(k)")[0].split("_s=open")[0]);src=open(R+'/code/tails.py').read();exec(src[src.index('def gev'):src.index('def rec(k)')])
def flat(y):
    t=np.array((y.index-y.index[0])/max(1,(y.index[-1]-y.index[0])),float);P=np.polyval(np.polyfit(t,y.p95,2),t);y=y.copy();y['top']+=P[-1]-P;y['p95']+=P[-1]-P;return y
LK=json.load(open(R+'/air/long.json'));LY=pickle.load(open(R+'/air/longyears.pkl','rb'));TC={o['key']:o for o in pickle.load(open(R+'/build/tails.pkl','rb'))}
SETS=json.load(open(R+'/build/air_sets.json'));AP={a[0]:a for a in json.load(open(R+'/site/data/airports.json'))};CT={c['key']:c for c in json.load(open(R+'/site/data/cities.json'))['cities']};NUM=json.load(open(R+'/build/numbers.json'))
def places():
    for k,c in CT.items(): yield k,NUM[k],c['lat'],c['lon'],{q:(TC[k][q]['rows'] if TC[k][q] else None) for q in('hot','cold')}
    for k,a in AP.items():
        y=LY.get(LK.get(k,[None])[0]);yield k,SETS[k]['numbers'],a[4],a[5],{q:(y[q] if y is not None and len(y[q])>=25 else None) for q in('hot','cold')}
def feats(n,la,q):
    m=lambda a:np.roll(np.array(n[a],float),0 if n['lat']>=0 else 6);x=m('max' if q=='hot' else 'min');sd=m('sdmax' if q=='hot' else 'sdmin');sk=m('skmax' if q=='hot' else 'skmin')
    w=np.exp(((x-x.max()) if q=='hot' else (x.min()-x))/2);w/=w.sum()            # weight on the months where the extremes happen
    return [float(w@sd),float(w@sk),float(x.max()-x.min()),abs(la),float(w@m('lag')),float(w@(m('max')-m('min'))),float(w@m('max')),float(w@m('min')),float(np.log(sum(n['rain'])+20)),float(w@m('drop'))]
def pool(F,la,lo,Y,S2,own=None):
    """Prediction for every row from the others: a regression on the profile, then the leftovers of neighbours, near in space."""
    Y=np.log(np.maximum(Y,.3));ok=np.isfinite(Y);G=np.log(np.maximum(F[:,[0,2,5]],.3));X=np.column_stack([F,G,F[:,0]*F[:,1],F[:,3]**2,F[:,0]**2]);X=(X-X.mean(0))/X.std(0);X=np.column_stack([np.ones(len(X)),X]);A=X[ok];H=np.linalg.inv(A.T@A+np.eye(A.shape[1])*1e-3);b=H@A.T@Y[ok];p=X@b
    r=Y-p;out=p.copy();idx=np.flatnonzero(ok);la_,lo_=np.radians(la),np.radians(lo)
    for i in range(len(Y)):
        d=6371*2*np.arcsin(np.sqrt(np.sin((la_[idx]-la_[i])/2)**2+np.cos(la_[idx])*np.cos(la_[i])*np.sin((lo_[idx]-lo_[i])/2)**2));w=np.exp(-d/250);w[d<8]=0 # nothing from the same spot
        w=w/S2;out[i]+=(w@r[idx])/(w.sum()+1.0/S2)
    return np.exp(out)
if __name__=='__main__':
    K=[];F={'hot':[],'cold':[]};LA=[];LO=[];Y={q:{a:[] for a in('all','even','odd')} for q in F}
    for k,n,la,lo,y in places():
        K.append(k);LA.append(la);LO.append(lo)
        for q in F:
            F[q].append(feats(n,la,q));z=y[q]
            if z is not None:
                z=z[np.isfinite(z.top)];z=flat(z)
            for a in('all','even','odd'):
                v=z if a=='all' or z is None else z[(z.index%2==0)==(a=='even')]
                if v is None or len(z)<40: Y[q][a].append([np.nan]*3);continue
                s=summ(v);Y[q][a].append([s['mean'],s['T20'],s['T50']])
    LA,LO=np.array(LA),np.array(LO);out={k:{} for k in K};half={k:{} for k in K};real={k:{} for k in K}
    for q in F:
        f=np.nan_to_num(np.array(F[q]));T={a:np.array(v) for a,v in Y[q].items()};E=T['even'];ok=np.isfinite(E[:,0]);print(q,ok.sum(),'long records of',len(K));us=np.array([(AP.get(k) or [0,0,0,CT.get(k,{}).get('country')])[3]=='United States' for k in K]);hotp=np.abs(LA)<20
        for j,nm in enumerate(('yearly extreme','1 in 20 years','1 in 50 years')):
            P=pool(f,LA,LO,T['odd'][:,j],.5);m=lambda v:round(float(np.nanmean(np.abs(v-E[:,j])[ok])),2);mix={w:m(w*T['odd'][:,j]+(1-w)*P) for w in(.3,.5,.7,.85)}
            print(' ',nm,'size',round(float(np.nanmean(E[:,j])),2),'miss against hidden even years: own odd years',m(T['odd'][:,j]),'pooled without own',m(P),'blend',mix,'| outside the US: own',[round(float(np.nanmean(np.abs(v-E[:,j])[ok&~us])),2) for v in(T['odd'][:,j],P)],'tropics: own, pooled',[round(float(np.nanmean(np.abs(v-E[:,j])[ok&hotp])),2) for v in(T['odd'][:,j],P)],int((ok&hotp).sum()))
            A=T['all'][:,j];P=pool(f,LA,LO,A,.5);w={0:.9,1:.75,2:.5}[j];Q=np.where(np.isfinite(A),w*A+(1-w)*P,P)
            for i,k in enumerate(K): out[k].setdefault(q,[]).append(round(float(Q[i]),2))
            A=T['odd'][:,j];P=pool(f,LA,LO,A,.5);H=np.where(np.isfinite(A),w*A+(1-w)*P,P)
            for i,k in enumerate(K): half[k].setdefault(q,[]).append([round(float(H[i]),2),round(float(P[i]),2)]);real[k].setdefault(q,[]).append([None if not np.isfinite(v) else round(float(v),2) for v in(T['odd'][i,j],T['even'][i,j])])
        for k,o in zip(K,np.isfinite(T['all'][:,0])): out[k][q].append(int(o))
    json.dump(out,open(R+'/build/tailtargets.json','w'));json.dump(dict(half=half,real=real),open(R+'/build/tailtest.json','w'));print(out['perth'],out['singapore'])
