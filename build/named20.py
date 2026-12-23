"""Can 20 numbers a person can explain do the job of the best 20 a computer can find? usage: named20.py ROOT make|score N"""
import sys,json,pickle,numpy as np,pandas as pd,glob
R,MODE,n=sys.argv[1],sys.argv[2],int(sys.argv[3]);sys.argv=['x',R,'none',str(n)]
src=open(R+'/code/air_compress.py').read().split('sets={}')[0];exec(src)
c1,s1,c2,s2=[np.array(f) for f in(np.cos(2*np.pi*(np.arange(12)+.5-.5)/12),np.sin(2*np.pi*np.arange(12)/12),np.cos(4*np.pi*np.arange(12)/12),np.sin(4*np.pi*np.arange(12)/12))]
IX={q:slice(12*i,12*i+12) for i,q in enumerate(Q+['rain','wet','sun'])}
def named(v,la):
    f=lambda q:np.roll(v[IX[q]],0 if la>=0 else 6)      # months from midwinter: month 0 is January in the north, July in the south
    mean=(f('max')+f('min'))/2;gap=f('max')-f('min');summer=np.array([5,6,7]);winter=np.array([11,0,1]);r=np.exp(f('rain'))-2;am=lambda x,b:(x*b).mean()*2
    return [mean.mean(),mean[summer].mean()-mean[winter].mean(),am(mean,s1),am(mean,c2),gap.mean(),gap[summer].mean()-gap[winter].mean(),f('sdmax')[winter].mean(),f('sdmax')[summer].mean(),f('sdmin').mean(),f('skmax')[summer].mean(),f('skmin')[winter].mean(),f('lag').mean(),(mean-f('dew')).mean(),(mean-f('dew'))[summer].mean()-(mean-f('dew'))[winter].mean(),np.log(max(r.sum(),0)+20),am(f('rain'),c1),am(f('rain'),s1),f('sun').mean(),(f('windlow')+f('windhigh')).mean(),v[-2]]
NAMES='average temperature|gap between summer and winter|how late the seasons run|a second warm or cool spell in the year|gap between day and night|does that gap widen in summer|how changeable winter days are|how changeable summer days are|how changeable nights are|do summer days spike hot|do winter nights plunge cold|how long hot and cold spells last|how dry the air is|is the air drier in summer|rain in a year|summer rain or winter rain|spring rain or autumn rain|sunshine|wind|warmest hour of the day'.split('|')
aligned=lambda v,la:np.r_[np.concatenate([np.roll(v[12*i:12*i+12],0 if la>=0 else 6) for i in range(16)]),v[-3:]]
def back(v,la): return np.r_[np.concatenate([np.roll(v[12*i:12*i+12],0 if la>=0 else -6) for i in range(16)]),v[-3:]]
La=lambda k:P[k]['odd']['lat'];XA=np.array([aligned(np.array(V0[k]),La(k)) for k in train]);Z=np.array([named(np.array(V0[k]),La(k)) for k in train]);zm,zs=Z.mean(0),Z.std(0);ma,sa=XA.mean(0),XA.std(0)
def quad(z): z=np.atleast_2d((z-zm)/zs);return np.hstack([np.ones((len(z),1)),z,(z**2-1)*.5]+[z[:,[i]]*z[:,[j]] for i in range(4) for j in range(i+1,20) if j in(1,2,3,4,12,14,15,16)])
D=quad(Z);A=D.T@D+4*np.eye(D.shape[1]);A[0,0]-=4;B=np.linalg.solve(A,D.T@((XA-ma)/sa))
U,s,V=np.linalg.svd((XA-ma)/sa*wt,full_matrices=False)
if MODE=='make':
    print(len(train),'to learn from,',len(test),'tested');sets={};e={'named':[],'best':[]}
    pc=((XA-ma)/sa*wt)@V[:20].T
    for i in range(8):
        r=np.array([np.corrcoef(pc[:,i],Z[:,j])[0,1] for j in range(20)]);o=np.argsort(-abs(r))[:3];print(f'computer number {i+1} ({s[i]**2/(s**2).sum()*100:.0f}% of the variation):','; '.join(f'{NAMES[j]} {r[j]:+.2f}' for j in o))
    for k in test:
        v=np.array(V0[k]);a=aligned(v,La(k));m=(quad(np.array(named(v,La(k))))@B)[0]*sa+ma;z=(a-ma)/sa*wt;b=(V[:20].T@(V[:20]@z))/wt*sa+ma;m[-3]=b[-3]=a[-3];sets[k+'|named']=unvec(back(m,La(k)),k);sets[k+'|best']=unvec(back(b,La(k)),k);sets[k+'|all']=unvec(v,k)
        e['named'].append(abs(m-a)[:24].mean());e['best'].append(abs(b-a)[:24].mean())
    print({q:round(float(np.mean(x)),2) for q,x in e.items()});json.dump(sets,open('/tmp/n20.json','w'))
    for k in('perth',): pass
else:
    code=open(R+'/code/air_compress.py').read().split('else:\n',1)[1].replace("/tmp/sets.out.*","/tmp/n20.out.*").replace("['5','10','20','40','80','all','avg','real odd years']","['named','best','all','real odd years']").replace("/air/compress.pkl","/air/named20.pkl");import textwrap;exec(textwrap.dedent(code))
