"""Would a "best guess for next year" have helped in 2024, the year after the strong 2023-24 El Nino? The links to El Nino were fitted on 1959 to 2022, so 2024 is new to them.
usage: after_elnino.py ROOT SITE   Compares each airport's 2024 months with its own 2010-2022 trend, with and without the El Nino push."""
import sys,json,glob,os,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore')
from concurrent.futures import ProcessPoolExecutor
R,S=sys.argv[1:3];T=pd.date_range('2010-01-01',periods=5479);Y=T.year.to_numpy();M=T.month.to_numpy()-1
# relative Nino 3.4 through 2024 (three-month values from NOAA, less the tropical average), deg C, then in the units of cycles.py
N=(np.array([1.8,1.5,1.1,.7,.4,.2,.0,-.1,-.2,-.3,-.4,-.5])-.5)/1.086
def one(k):
    c=json.load(open(f'{S}/data/air/{k}.json'));x=np.load(f'{R}/air/g/{k}.npz')['x'].astype(float);ok=np.isfinite(x).mean(1)>.9;o=[]
    for q,v in(('max',np.nanmax(x,1)),('min',np.nanmin(x,1))):
        push=np.array(c['cycles']['nino'][q])*N
        for m in range(12):
            z=[(y,v[ok&(Y==y)&(M==m)].mean()) for y in range(2010,2025) if (ok&(Y==y)&(M==m)).sum()>=22];d=dict(z);a=np.array([t for t in z if t[0]<=2022])
            if 2024 not in d or len(a)<9: continue
            o.append((m,push[m],d[2024]-a[:,1].mean()-.03*(2024-a[:,0].mean())))   # 0.03 C a year of warming over land
    return o
if __name__=='__main__':
    K=[os.path.basename(f)[:-4] for f in glob.glob(R+'/air/g/*.npz')];K=[k for k in K if os.path.exists(f'{S}/data/air/{k}.json')]
    with ProcessPoolExecutor(4) as p: A=np.array(sum(p.map(one,K,chunksize=40),[]))
    for n,q in(('all months',A[:,0]>=0),('January to April',A[:,0]<4),('May to December',A[:,0]>=4)):
        for lo in(.05,.3):
            z=A[q&(abs(A[:,1])>lo)];print(n,'push over',lo,len(z),'correlation',np.corrcoef(z[:,1],z[:,2])[0,1].round(2),'slope',np.polyfit(z[:,1],z[:,2],1)[0].round(2),'mean miss without',abs(z[:,2]).mean().round(2),'with',abs(z[:,2]-z[:,1]).mean().round(2),'right direction',(np.sign(z[:,1])==np.sign(z[:,2]-A[q][:,2].mean())).mean().round(2))
