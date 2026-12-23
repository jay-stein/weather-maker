"""Percent change in day-to-day spread per 1 C of world warming, by city and month, from CMIP6 daily data.
Median of 11 models, smoothed over neighbouring months, and halved where fewer than 7 in 10 models agree on the sign.
Also writes local yearly warming per 1 C for each model, and how rainfall changes (SSP5-8.5, 2080-99 against 2015-34)."""
import sys,json,glob,numpy as np,pandas as pd
R=sys.argv[1];S=pd.read_csv(R+'/code/stations.csv').set_index('key');P=list(S.index[S.page==1]);z=np.load(R+'/data/scen.npz')
dg=lambda m:z[m+'|ssp585|tas|g'][65:85].mean()-z[m+'|ssp585|tas|g'][:20].mean()
o={c:{} for c in P}
for v in('tasmax','tasmin'):
    a=[]
    for f in sorted(glob.glob(R+f'/build/day_*_{v}.npy')):
        m=f.split('day_')[1].rsplit('_',1)[0]
        if m+'|ssp585|tas|g' in z: x=np.load(f);a.append(np.log(x[1,:,1]/x[0,:,1])/dg(m))
    a=np.array(a);a=(np.roll(a,1,1)+2*a+np.roll(a,-1,1))/4;q=np.median(a,0);w=np.where(np.mean(np.sign(a)==np.sign(q),0)>=.7,1,.5)
    for i,c in enumerate(P): o[c]['max' if v=='tasmax' else 'min']=(q*w)[:,i].round(4).tolist()
print(len(a),'models')
M=[k.split('|')[0] for k in z.files if k.endswith('|pr')];pr=np.array([(z[m+'|ssp585|pr'][1]/np.maximum(z[m+'|ssp585|pr'][0],.02)) for m in M]);g=np.array([dg(m) for m in M])
tot=np.array([z[m+'|ssp585|pr'][1].sum(0)/z[m+'|ssp585|pr'][0].sum(0) for m in M])
for i,c in enumerate(P):
    r=np.log(tot[:,i])/g;o[c]['rain']=[round(float(x),3) for x in(np.median(r),np.quantile(r,.1),np.quantile(r,.9))]
    x=np.log(np.clip(pr[:,:,i],.2,5))/g[:,None];o[c]['rainmonth']=np.median((np.roll(x,1,1)+2*x+np.roll(x,-1,1))/4,0).round(3).tolist()
    o[c]['agree']=round(float(np.mean(np.sign(r)==np.sign(np.median(r)))),2);print(c,'rain %/C',(100*np.array(o[c]['rain'])).round(1).tolist(),'agree',o[c]['agree'],'max sd%',(100*np.array(o[c]['max'])).round(1).tolist()[::3])
json.dump(o,open(R+'/build/spread.json','w'))
