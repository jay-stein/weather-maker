"""How much of a climate profile follows from latitude, altitude and distance to the sea? Every place is predicted by a model that never saw anything within its own 10-degree block (or its neighbours' block edge). usage: geography.py ROOT"""
import sys,json,pickle,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore')
from sklearn.ensemble import ExtraTreesRegressor;from sklearn.model_selection import GroupKFold,cross_val_predict
R=sys.argv[1];C=pd.read_pickle(R+'/air/cand.pkl').set_index('ICAO');T=pickle.load(open(R+'/air/truth.pkl','rb'));RA=json.load(open(R+'/air/rain.json'))
# coast points from the outline map
M=json.load(open(R+'/raw/map/package/land-110m.json'));sx,sy=M['transform']['scale'];tx,ty=M['transform']['translate'];P=[]
for a in M['arcs']:
    q=np.cumsum(a,0)*[sx,sy]+[tx,ty]
    for u,v in zip(q[:-1],q[1:]):
        n=max(2,int(np.hypot(*(v-u))/.2));P.append(u+(v-u)*np.linspace(0,1,n)[:,None])
P=np.vstack(P);P=P[P[:,1]>-62];xyz=lambda lo,la:np.stack([np.cos(np.radians(la))*np.cos(np.radians(lo)),np.cos(np.radians(la))*np.sin(np.radians(lo)),np.sin(np.radians(la))],-1);cz=xyz(P[:,0],P[:,1])
J={};keep=[]
for k in sorted(T):
    j=json.load(open(f'{R}/air/n/{k}.json'));
    if j['cover']>=.7 and (j['jump'] or 0)<2.5: J[k]=j;keep.append(k)
Q=['max','min','sdmax','sdmin','skmax','skmin','lag','drop','dew','sddew','windlow','windhigh','windk'];la=C.la[keep].to_numpy(float);lo=C.lo[keep].to_numpy(float);el=C['ELEV(M)'][keep].astype(float).clip(-50,5000).to_numpy()
north=la>=0;roll=lambda v,n:v if n else np.roll(v,6)     # months counted from midwinter, so both hemispheres share one rule
Y=np.array([np.r_[[roll(np.array(J[k]['all'][q],float),n) for q in Q]].ravel().tolist()+roll(np.sqrt(RA[k]['rain']),n).tolist()+roll(np.sqrt(RA[k]['wet']),n).tolist()+roll(np.array(J[k]['all']['sunby'][2]),n).tolist()+[J[k]['all']['peak'],J[k]['all']['yearsd']] for k,n in zip(keep,north)]);ok=np.isfinite(Y).all(1);Y,la,lo,el=Y[ok],la[ok],lo[ok],el[ok];A=xyz(lo,la)
dist=np.empty(len(A))
for i in range(0,len(A),400): dist[i:i+400]=np.arccos(np.clip((A[i:i+400]@cz.T).max(1),-1,1))*6371
# how far the sea is towards the west and east (many climates depend on which side the ocean is)
side=np.zeros((len(A),2))
for i in range(len(A)):
    q=np.abs(P[:,1]-la[i])<1.5;d=((P[q,0]-lo[i]+180)%360-180)*111*np.cos(np.radians(la[i]));w,e=-d[d<0],d[d>0];side[i]=[min(w.min() if len(w) else 5000,5000),min(e.min() if len(e) else 5000,5000)]
S={'latitude':np.c_[abs(la)],'+ altitude':np.c_[abs(la),el],'+ distance to sea':np.c_[abs(la),el,np.log(dist+10)],'+ which side the sea is on':np.c_[abs(la),el,np.log(dist+10),np.log(side+30)],'+ longitude and hemisphere':np.c_[la,el,np.log(dist+10),np.log(side+30),np.sin(np.radians(lo)),np.cos(np.radians(lo))]}
G=(np.floor(la/10)*100+np.floor(lo/10)).astype(int);cv=list(GroupKFold(8).split(Y,groups=G));sd=Y.std(0);blk=lambda i:slice(12*i,12*i+12);out={};rows=[]
for n,X in S.items():
    p=cross_val_predict(ExtraTreesRegressor(300,min_samples_leaf=4,n_jobs=3,random_state=1),X,Y/sd,cv=cv)*sd;out[n]=p;e=p-Y
    r2=1-(e**2).sum(0)/((Y-Y.mean(0))**2).sum(0);g=lambda *i:np.mean([r2[blk(j)].mean() for j in i])
    rows.append([n,np.abs(e[:,blk(0)]).mean(),np.abs(e[:,blk(1)]).mean(),np.sqrt(np.mean((e[:,:24])**2)),100*np.median(abs((p[:,blk(13)]**2).sum(1)/(Y[:,blk(13)]**2).sum(1)-1)),g(0,1),g(2,3),g(4,5,6,7),g(8),g(10,11),g(13),g(15),r2[-2]])
print(len(Y),'airports');print(pd.DataFrame(rows,columns='from,high err C,low err C,rms C,rain err %,R2 averages,R2 spread,R2 lean+memory,R2 dew,R2 wind,R2 rain,R2 sun,R2 warmest hour'.split(',')).round(2).to_string(index=False))
# does knowing the geography save stored numbers? squeeze what is left over, learnt on other blocks
W=1/sd;W=W*np.r_[np.full(24,4.),np.ones(Y.shape[1]-24)]
def left(base,ks):
    E=(Y-base)*W;res={k:np.zeros_like(Y) for k in ks}
    for tr,te in cv:
        mu=E[tr].mean(0);V=np.linalg.svd(E[tr]-mu,full_matrices=False)[2]
        for k in ks: z=(E[te]-mu)@V[:k].T;res[k][te]=(z@V[:k]+mu-E[te])/W
    return {k:(round(float(np.abs(r[:,:24]).mean()),2),round(float(np.mean((r/sd)**2)),2)) for k,r in res.items()}
ks=[0,3,5,10,15,20,40];a=left(Y.mean(0)*0+Y.mean(0),ks);b=left(out['+ which side the sea is on'],ks);print('stored numbers -> (average miss of monthly highs and lows C, share of all variation lost)');[print(k,'plain',a[k],' on top of geography',b[k]) for k in ks]
