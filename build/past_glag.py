import json,os,numpy as np,pandas as pd
S='/home/user/weather-maker';J=json.load(open('gsodids.json'));B=14610;c={x['key']:x for x in json.load(open(S+'/data/cities.json'))['cities']};rows=[]
for k in J:
    if k not in c or not os.path.exists(f'{S}/data/real/{k}.bin'): continue
    v=np.fromfile(f'{S}/data/real/{k}.bin','<i2').reshape(4,-1).astype(float);v[v==-9999]=np.nan
    for i,_,_ in J[k]:
        f=f'gs/{i}.npz'
        if not os.path.exists(f): continue
        R=np.load(f)['R'].astype(float);d=R[:,0].astype(int)-B;o=(d>5)&(d<5470)
        if o.sum()<900: continue
        r={'k':k,'lon':c[k]['lon'],'star':R[o,3].mean(),'starlo':R[o,4].mean()}
        for n,t,j,fl in(('hi',v[0],1,3),('lo',v[1],2,4)):
            for s in(0,1):
                q=o&(R[:,fl]==s)&(R[:,j]<200)
                for L in(-1,0,1):
                    e=(R[q,j]-32)/1.8-t[d[q]-L]/10;e=e[np.isfinite(e)];r[f'{n}{"*" if s else ""}{L:+d}']=np.median(abs(e)).round(1) if len(e)>200 else np.nan
        rows.append(r)
F=pd.DataFrame(rows).sort_values('lon').round(2);print(F.to_string())
