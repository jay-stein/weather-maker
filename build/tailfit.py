"""Turn the pooled record sizes and the model's own long runs into the four-part correction the engine uses. usage: tailfit.py ROOT SITE RUNS [test: use odd years of the records only]"""
import sys,json,glob,numpy as np;R,SITE,RUN=sys.argv[1:4]
s=open(R+'/code/tails.py').read();from math import gamma;import pandas as pd;exec(s[s.index('def gev'):s.index('def years')])
T=json.load(open(R+'/build/tailtargets.json'));M={}
for f in glob.glob(RUN+'.[0-9]'): M.update({k.split('/')[-1]:v for k,v in json.load(open(f)).items()})
fac=[]
def fit(k):
    o={}
    for q in('hot','cold'):
        u,top=M[k][q];g=gev(np.array(top));a,b=np.mean(top)-u,level(g,20)-u;A,B=T[k][q][:2];a=max(a,.3);b=max(b,a+.3);fa,fb=np.clip(A/a,.6,1.5),np.clip(B/b,.6,1.5)
        fb=max(fb,fa*a/b+.1*(b-a)/b);o[q]=[round(float(v),3) for v in(u,a,b,fa,fb)]     # a rarer day is always a more extreme day
    return o
if __name__=='__main__':
    n=0
    for d in('city','air'):
        for f in glob.glob(f'{SITE}/data/{d}/*.json'):
            k=f.split('/')[-1][:-5];
            if k not in M: continue
            o=json.load(open(f));o['numbers']['tail']=fit(k);fac.append(o['numbers']['tail']);n+=1;json.dump(o,open(f,'w'),separators=(',',':'),ensure_ascii=False)
    for q in('hot','cold'): F=np.array([x[q] for x in fac]);print(q,n,'places; factor at yearly extreme',np.percentile(F[:,3],[5,50,95]).round(2),'at 1 in 20',np.percentile(F[:,4],[5,50,95]).round(2))
