"""Finds the worldwide rules behind "How freak was that?" and tests them on hidden years. usage: freak_fit.py ROOT SITE years.pkl SIM PARTS"""
import sys,json,glob,pickle,numpy as np,warnings;warnings.filterwarnings('ignore')
R,V,F,O,P=sys.argv[1:6];real=pickle.load(open(F,'rb'));S={};[S.update(json.load(open(f'{O}.{i}'))) for i in range(int(P))]
L=json.load(open(R+'/air/long.json'));W=json.load(open(R+'/air/longrain.json'));A={a[0]:a for a in json.load(open(V+'/data/airports.json'))};Y=np.arange(1950,2026);US=lambda k:A[k][3]=='United States'
E=[[1950,.2],[1960,.22],[1970,.27],[1980,.4],[1990,.55],[2000,.7],[2010,.94],[2020,1.2],[2025,1.335]];world=np.interp(Y,*zip(*E))
C={k:json.load(open(f'{V}/data/air/{k}.json')) for k in {*L,*W} if k in A}
def smooth(s):
    s=np.append(np.array(s)/100,s[-1]/100)[:76];o=[]
    for i in range(76): j=np.arange(max(0,i-15),min(76,i+16));p=np.polyfit(j,s[j],1);o.append(np.polyval(p,i))
    return np.array(o)
ref=lambda k,v:v-v[(Y>=C[k]['period'][0])&(Y<=C[k]['period'][1])].mean()
H={k:ref(k,smooth(C[k]['since'])) for k in C if C[k].get('since')}
def rec(k,ev):
    d=(W if ev[:3]=='wet' else L).get(k);o=real.get(d[0]) if d else None
    return None if o is None or ev not in o else o[ev]
# 1. how much of the local warming shows up in each kind of extreme (or, for rain, % per degree of world warming)
def slope(ev,sel):
    a=b=0;box={}
    for k in H:
        x=rec(k,ev)
        if x is None or not sel(k): continue
        q=np.isfinite(x)&(x>.5 if ev[:3]=='wet' else True)
        if q.sum()<45: continue
        g=(ref(k,world) if ev[:3]=='wet' else H[k])[q];y=np.log(x[q]) if ev[:3]=='wet' else x[q];g=g-g.mean();y=y-y.mean();box.setdefault((int(A[k][4]//5),int(A[k][5]//5)),[]).append(((g*y).sum(),(g*g).sum()))
    v=np.array([np.mean(b,0) for b in box.values()]);s=v[:,0].sum()/v[:,1].sum();r=np.random.default_rng(1);z=[(lambda i:v[i,0].sum()/v[i,1].sum())(r.integers(0,len(v),len(v))) for _ in range(300)];return f'{s:.2f} ({np.percentile(z,5):.2f} to {np.percentile(z,95):.2f}; {len(v)} boxes)'
if __name__=='__main__':
    for ev in('hot1','hot3','hot7','cold1','cold3','cold7','wet1','wet3','wet7'): print(ev,'all',slope(ev,lambda k:1),'| US',slope(ev,US),'| rest',slope(ev,lambda k:not US(k)))
