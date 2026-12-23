"""Write the leanings and practice-run results into the place files. usage: suddenapply.py ROOT patchy OUT.json   (leanings for airports with patchy reports, from their neighbours)
or suddenapply.py ROOT write FITTED..."""
import sys,json,glob,os,numpy as np
R,MODE=sys.argv[1:3];S=R+'/v6/site/data/';C=json.load(open(S+'cities.json'))['cities'];A=json.load(open(S+'airports.json'));P={c['key']:(c['lat'],c['lon']) for c in C};P.update({a[0]:(a[4],a[5]) for a in A})
rd=lambda pats:{k:v for p in pats for f in glob.glob(p+'.[0-9]') for k,v in json.load(open(f)).items()}
if MODE=='patchy':
    W=rd([R+'/build/sudden']);K=[k for k in W if k in P];la,lo=np.radians(np.array([P[k] for k in K])).T;X=np.c_[np.cos(la)*np.cos(lo),np.cos(la)*np.sin(lo),np.sin(la)];V=np.array([W[k]['sudden'] for k in K]);out={}
    def near(k,skip=None):
        a,o=np.radians(P[k]);d=6371*np.arccos(np.clip(X@[np.cos(a)*np.cos(o),np.cos(a)*np.sin(o),np.sin(a)],-1,1));w=np.exp(-d/300)
        if skip is not None: w[skip]=0
        return (w[:,None,None]*V).sum(0)/(w.sum()+.15)
    Z=np.array([near(k,i) for i,k in enumerate(K)]);print('leaning, guessed from neighbours: miss',abs(Z-V).mean((0,2)).round(2),'against none',abs(V).mean((0,2)).round(2))
    for k in P:
        if k not in W: out[k]=near(k).round(2).tolist()
    json.dump(out,open(sys.argv[3],'w'));json.dump(list(out),open('/tmp/fitk3.json','w'));print(len(W),'fitted,',len(out),'patchy')
else:
    W=rd(sys.argv[3:]);n=0
    for k,w in W.items():
        f=next(p for p in(S+f'city/{k}.json',S+f'air/{k}.json') if os.path.exists(p));j=json.load(open(f));j['numbers']['sudden']=w['sudden'];j['trim']=w['trim'];
        if w.get('shape'): j['numbers']['shape']=w['shape']
        open(f,'w').write(json.dumps(j,separators=(',',':'),ensure_ascii=False));n+=1
    print('written',n,'of',len(P))
