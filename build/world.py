import sys,gzip,glob;R=sys.argv[1];sys.path.insert(0,R+'/pkg')
import numpy as np,pandas as pd,tempsim as T
from concurrent.futures import ProcessPoolExecutor
S=pd.read_csv(R+'/code/stations.csv',dtype={'usaf':str,'wban':str}).set_index('key')
def f(k):
    rec=[]
    for p in sorted(glob.glob(f'{R}/raw/w/{k}-*.gz')):
        for l in gzip.open(p,'rt',errors='replace'):
            if l[87:92]=='+9999' or l[92] in '37': continue
            rec.append((l[15:27],l[41:46]=='FM-12',int(l[87:92])/10))
    d=pd.DataFrame(rec,columns=['t','syn','T']);d['t']=pd.to_datetime(d.t,format='%Y%m%d%H%M')
    d['r']=(d.t+pd.Timedelta('15min')).dt.floor('30min');d['gap']=(d.t-d.r).abs()
    d=d.sort_values(['r','syn','gap'],ascending=[True,False,True]).drop_duplicates('r')
    x=d.set_index(d.r+pd.Timedelta(hours=float(S.tz[k])))['T'].sort_index()
    x=x['2003-01-01':'2012-12-31 23:30'] if k=='johannesburg' else x['2010-01-01':'2024-12-31 23:30']
    # drop isolated spikes: >8C away from the median of the surrounding five readings
    med=x.rolling(5,center=True,min_periods=3).median();spk=(x-med).abs()>8;x=x[~spk]
    days=T.to_days(x)
    np.savez_compressed(f'{R}/data/w/{k}.npz',x=days.to_numpy().astype('float32'),start=str(days.index[0].date()))
    ok=days.notna().all(axis=1);mx=days.max(axis=1)
    yr=ok.groupby(ok.index.year).mean()
    half=(x.index.minute==30).mean()
    return dict(city=k,ok=round(ok.mean(),2),worst_yr=round(yr.min(),2),months=round(ok.groupby(ok.index.month).mean().min(),2),halfhour=round(half,2),spikes=int(spk.sum()),lo=round(days.min().min(),1),hi=round(mx.max(),1),mean=round(np.nanmean(days),1),maxhour=round(float(np.nanmean(days.to_numpy(),axis=0).argmax()/2),1))
if __name__=='__main__':
    with ProcessPoolExecutor(4) as p: print(pd.DataFrame(p.map(f,sys.argv[2:] or S.index)).to_string())
