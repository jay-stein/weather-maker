"""Future hot days: the page against the climate models themselves. The reference takes each city's real record and warms every day by the change each model
shows for that quantile of that month, per degree of world warming (as the page's own warming is set by the IPCC figures). usage: hotcheck.py ROOT RUNS [path]"""
import sys,glob,json,numpy as np,pandas as pd
R,RUN=sys.argv[1:3];PATH=sys.argv[3] if len(sys.argv)>3 else 'ssp585';S=pd.read_csv(R+'/code/stations.csv').set_index('key');P=list(S.index[S.page==1]);z=np.load(R+'/data/scen.npz');QS=np.arange(1,100)/100
dg=lambda m:z[m+'|ssp585|tas|g'][65:85].mean()-z[m+'|ssp585|tas|g'][:20].mean()
M=[f.split('hot_')[1][:-11] for f in sorted(glob.glob(R+'/build/hot_*_tasmax.npy'))];M=[m for m in M if m+'|ssp585|tas|g' in z.files]
H=np.array([(lambda x:(x[1]-x[0])/dg(m))(np.load(f'{R}/build/hot_{m}_tasmax.npy')) for m in M])   # model, month, quantile, city: local change per degree of world warming
MS=pd.date_range('2001-01-01',periods=14610).month.to_numpy()-1;out=[]
for i,c in enumerate(P):
    q=np.load(f'{R}/data/w/{c}.npz');t=pd.date_range(str(q['start']),periods=len(q['x']));hi=q['x'].astype(float);ok=np.isfinite(hi).all(1);hi=hi[ok].max(1);mo=t.month.to_numpy()[ok]-1;w=np.zeros(len(hi))
    C=json.load(open(f'{R}/v6/site/data/city/{c}.json'));g=float(open(f'{RUN}/{c}.{PATH}.g').read())
    r=np.zeros(len(hi));ref=np.zeros((len(M),len(hi)));flat=np.zeros(len(hi));sp=np.zeros(len(hi));mflat=np.zeros((len(M),len(hi)))
    for k in range(12):
        j=np.flatnonzero(mo==k);w[j]=30.44/max(len(j),1);u=(hi[j].argsort().argsort()+.5)/len(j)
        for a in range(len(M)): e=H[a,k,:,i];ref[a,j]=hi[j]+g*np.interp(u,QS,e);mflat[a,j]=hi[j]+g*e.mean()
        W=C['warm']['max'][k]*g;flat[j]=hi[j]+W;mu=hi[j].mean();sp[j]=mu+W+(hi[j]-mu)*np.clip(np.exp(C['spread']['max'][k]*g),.5,1.6)
    s=[np.fromfile(f'{RUN}/{c}.{p}.f32','<f4').reshape(2,-1)[0] for p in('now',PATH)]
    for th in(30,35,40):
        n=lambda x:float((w*(x>th)).sum());b=np.array([n(x) for x in ref]);bm=np.array([n(x) for x in mflat])
        out.append(dict(city=c,th=th,g=g,obs=n(hi),made=(s[0]>th).mean()*365.25,model=np.median(b),lo=np.quantile(b,.1),hi=np.quantile(b,.9),modelflat=np.median(bm),flat=n(flat),spread=n(sp),page=(s[1]>th).mean()*365.25))
D=pd.DataFrame(out);D.to_csv(RUN+f'/check_{PATH}.csv',index=False);print(len(M),'models')
for th in(30,35,40):
    d=D[(D.th==th)&(D.model>5)&(D.model<340)&(D.obs<330)];e=lambda k:f'{(d[k]-d.model).mean():+.1f} avg, {(d[k]-d.model).abs().median():.1f} typical, {np.abs(d[k]-d.model).quantile(.9):.0f} worst tenth'
    print(f'\n{th} C, {len(d)} cities: now {d.obs.mean():.0f} real, {d.made.mean():.0f} page; {PATH} {d.model.mean():.0f} models, {d.page.mean():.0f} page; page inside model range {((d.page>=d.lo)&(d.page<=d.hi)).mean():.0%}')
    for k in('page','spread','flat','modelflat'): print('  ',k.ljust(10),e(k))
d=D[D.th==35].set_index('city');print(d.loc[[c for c in 'perth adelaide melbourne sydney brisbane cairns darwin alicesprings canberra hobart singapore tokyo paris london madrid cairo delhi bangkok phoenix dallas newyork chicago toronto saopaulo johannesburg'.split() if c in d.index]].round(0).drop(columns=['th']).to_string())
