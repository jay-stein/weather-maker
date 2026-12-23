"""After pack.js: score the cities' 60-year runs in build/sim against the records and write the results into the city files. usage: rescore.py ROOT SITE (needs build/weibull.json made from the same runs)"""
import sys,json,os,numpy as np,pandas as pd;R,SITE=sys.argv[1:3];sys.path.insert(0,R+'/pkg')
from concurrent.futures import ProcessPoolExecutor
src=open(R+'/code/build_site.py').read();i=src.index('def windbars');EDGE=np.r_[0,np.arange(1.5,70,2)]*.5144;exec(src[i:src.index('z=np.load(R+')]);j=src.index('def k(D)');exec(src[j:src.index('def f(c)')])
from tempsim import validate as v
W=json.load(open(R+'/build/weibull.json'))
def f(c):
    s=np.fromfile(f'{R}/build/sim/{c}.f32','<f4').reshape(-1,48).astype(float);w=np.fromfile(f'{R}/build/sim/{c}.wx','<f4').reshape(5,-1)[2]
    return k(v.daily(pd.DataFrame(s,index=pd.date_range('2001-01-01',periods=len(s))))),windbars(w)
if __name__=='__main__':
    p=SITE+'/data/cities.json';D=json.load(open(p));K=[c['key'] for c in D['cities']]
    with ProcessPoolExecutor(4) as q: Z=dict(zip(K,q.map(f,K)))
    old=[];new=[]
    for c in D['cities']:
        g=f"{SITE}/data/city/{c['key']}.json";o=json.load(open(g));m,b=Z[c['key']];r=o['check']['real'];old.append(np.abs(np.array(o['check']['made'])-r));new.append(np.abs(np.array(m)-r))
        o['check'].update(made=m);[o['check'].pop(a,None) for a in('err','yard')];o.pop('unseen',None);o['wind'].update(made=b[:len(o['wind']['real'])].round(4).tolist(),kmade=round(W[c['key']]['sim']['k'],2));json.dump(o,open(g,'w'),separators=(',',':'),ensure_ascii=False)
        c['check']=[r[1],m[1],r[5],m[5],r[6],m[6]];[c.pop(a,None) for a in('err','yard','unseen')]
    D['wind']=[round(float(np.mean([W[c][q]['k'] for c in K])),2) for q in('real','sim')];D.pop('library',None);D.pop('libraryNames',None);json.dump(D,open(p,'w'),separators=(',',':'),ensure_ascii=False)
    print('average miss: mean, 30+, 35+, warm nights, frosts, hottest 1%, coldest 1%\nold',np.mean(old,0).round(2),'\nnew',np.mean(new,0).round(2),'\nwind',D['wind'])
