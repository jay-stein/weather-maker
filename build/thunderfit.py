"""One shared rule for which days bring thunder. usage: thunderfit.py ROOT -> build/thunder.json
Logistic regression over many airports with its own starting level for each place and month: P(thunder) = s(level + b . clues).
Clues as the engine has them: wetness rank, dew point and temperature against usual, change within the day, wind, and the logs of rain falling. Fitted on odd years at half the places, checked at the others."""
import sys,os,json,numpy as np;sys.argv=[sys.argv[0],sys.argv[1],'/tmp/wb0','1'];exec(open('code/windbank.py').read().split("if __name__")[0])
def feats(k):
    try:
        d=load(k);C,dz,good=clues(d);th=d['thunder'].max(1);seen=(d['seen'].reshape(-1,8,6).any(2).sum(1)>=6);r=C[:,4]
        X=np.column_stack([r,r**4,dz,C[:,0],C[:,2],C[:,3],dz*r]);ok=np.isfinite(X).all(1)&seen;rate=np.array([th[ok&(MM==m)].mean() for m in range(12)]);use=ok&np.isin(MM,np.flatnonzero(rate>.02))
        rn=np.add.reduceat(d['thunder'],[0],axis=1)[:,0][ok&(th>0)] if (ok&(th>0)).any() else np.array([])
        return k,X[use].astype('float32'),th[use].astype('float32'),(MM[use]).astype(int),YY[use].astype('int16'),rn
    except Exception as e: return k,None,repr(e),None,None,None
if __name__=='__main__':
    S=json.load(open(R+'/build/lib300/library.json'));KS=[c['key'] for c in S['cities'] if os.path.exists(f"{R}/air/w/{c['key']}.npz")][:300]
    with ProcessPoolExecutor(4) as p: L=[a for a in p.map(feats,KS,chunksize=4) if a[1] is not None and len(a[1])>800]
    print(len(KS),len(L));g=0;Xs=[];ys=[];gs=[];te=[]
    for i,(k,X,y,m,yr,rn) in enumerate(L): Xs.append(X);ys.append(y);gs.append(i*12+m);te.append(np.full(len(y),i%2))
    X=np.vstack(Xs);y=np.concatenate(ys);G=np.concatenate(gs).astype(int);te=np.concatenate(te);n=G.max()+1;mu,sd=X.mean(0),X.std(0);Z=(X-mu)/sd;print(X.shape,y.mean())
    def fit(q,it=25):
        b=np.zeros(Z.shape[1]);a=np.full(n,-2.);c=np.maximum(1,np.bincount(G[q],minlength=n))
        for _ in range(it):
            f=np.clip(a[G[q]]+Z[q]@b,-12,12);p=1/(1+np.exp(-f));w=p*(1-p);sw=np.bincount(G[q],w,n)+.02
            for _ in (0,1): pass
            Zc=Z[q]-(np.stack([np.bincount(G[q],w*Z[q][:,j],n) for j in range(Z.shape[1])],1)/sw[:,None])[G[q]]
            b=b+np.linalg.solve((Zc*w[:,None]).T@Zc+1e-3*np.eye(len(b)),Zc.T@(y[q]-p));f=np.clip(a[G[q]]+Z[q]@b,-12,12);p=1/(1+np.exp(-f));w=p*(1-p);a=np.clip(a+(np.bincount(G[q],y[q]-p,n))/(np.bincount(G[q],w,n)+.02),-9,6)
        return a,b
    def auc(s,t): r=np.argsort(np.argsort(s))+1;P=t.sum();return (r[t>0].sum()-P*(P+1)/2)/(P*(len(t)-P))
    _,b=fit(te==0);a2=[];q=te==1;s=Z[q]@b;print('ranking skill inside each place-month at unseen places (0.5 none, 1 perfect)',np.mean([auc(s[G[q]==g],y[q][G[q]==g]) for g in np.unique(G[q]) if 10<y[q][G[q]==g].sum()<(G[q]==g).sum()-10]).round(3))
    a,b=fit(np.ones(len(y),bool));beta=b/sd;rn=np.concatenate([l[5] for l in L]);print('coef',beta.round(3),'half-hours with thunder on a thunder day: mean',rn.mean().round(2),np.percentile(rn,[25,50,75,95]))
    json.dump(dict(names=['rank','rank4','dew','temp','turn','wind','dewrank'],beta=beta.round(4).tolist(),length=[int(np.percentile(rn,p)) for p in range(5,100,10)]),open(R+'/build/thunder.json','w'))
