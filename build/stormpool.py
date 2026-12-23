"""Thunder days, their hours, and the gust number for every place, with help from neighbours. usage: stormpool.py ROOT STATS.json GUST.pkl OUT.json
Some airports are automatic and never report thunder. A place far below (or above) what its neighbours report takes their numbers instead."""
import sys,json,pickle,numpy as np
R,SF,GF,O=sys.argv[1:5];S=json.load(open(SF));G=pickle.load(open(GF,'rb'));C=json.load(open(R+'/v6/site/data/cities.json'))['cities'];A=json.load(open(R+'/v6/site/data/airports.json'));P={c['key']:(c['lat'],c['lon']) for c in C};P.update({a[0]:(a[4],a[5]) for a in A})
K=list(P);la,lo=np.radians(np.array([P[k] for k in K])).T;X=np.c_[np.cos(la)*np.cos(lo),np.cos(la)*np.sin(lo),np.sin(la)];n=len(K)
M=np.array([[x if x is not None else np.nan for x in S.get(k,{}).get('thunder',[None]*12)] for k in K],float);H=np.array([S.get(k,{}).get('hour',[0]*8) for k in K],float);T=M.sum(1);g=np.array([G['g'].get(k,np.nan) for k in K]);out={};swap=0
for i,k in enumerate(K):
    D=6371*np.arccos(np.clip(X@X[i],-1,1));w=np.exp(-D/120)*(D<450);w[i]=0;q=np.flatnonzero((w>0)&np.isfinite(T));m,own=M[i].copy(),T[i];h=H[i]+1e-9
    if len(q)>=3:
        o=q[np.argsort(T[q])];c=np.cumsum(w[o])/w[o].sum();ref=T[o][np.searchsorted(c,.7)];z=q[(T[q]>=.6*ref)&(T[q]<=1.6*ref+.1)];nb=(w[z,None]*M[z]).sum(0)/w[z].sum();hb=(w[z,None]*H[z]).sum(0)/w[z].sum()
        if not np.isfinite(own) or own<.55*ref-.03 or own>1.9*ref+.15: m=nb;h=hb+1e-9;swap+=1
        else: m=.8*m+.2*nb;h=h+.3*hb
    if not np.isfinite(m).all(): m=np.nan_to_num(m,nan=float(np.nan_to_num(np.nanmean(m))))
    h=h+1+.05*h.sum()/8;gi=g[i]
    if not np.isfinite(gi): z=np.flatnonzero(np.isfinite(g)&(D<500)&(w>0));gi=np.exp((w[z]*np.log(g[z])).sum()/w[z].sum()) if len(z)>=2 else G['med']
    out[k]=dict(gust=round(float(gi),3),stormdays=np.round(m,4).tolist(),stormhour=np.round(h/h.sum(),3).tolist())
json.dump(out,open(O,'w'));print(n,'places',swap,'took thunder from neighbours')
