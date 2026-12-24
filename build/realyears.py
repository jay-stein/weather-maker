"""Real daily temperatures for expert mode: high, low, the average of eight 3-hourly readings (3 am to midnight) and the average of all 48 half-hours.
Every main city and every Australian airport. usage: realyears.py ROOT SITE -> SITE/data/real/KEY.bin (int16 tenths, one block per measure, -9999 = missing, days from 2010-01-01) and SITE/data/real.json"""
import sys,os,json,numpy as np,pandas as pd
R,S=sys.argv[1:3];O=S+'/data/real';os.makedirs(O,exist_ok=True);D=pd.date_range('2010-01-01',periods=5479);got=[]
def put(k,x,start):
    x=x.astype(float);y=np.full((5479,48),np.nan);i=(pd.Timestamp(start)-D[0]).days;a=max(0,i);b=min(5479,i+len(x));y[a:b]=x[a-i:b-i]
    nxt=np.r_[y[1:,0],np.nan];nxt=np.where(np.isfinite(nxt),nxt,y[:,47]);three=np.c_[y[:,6:48:6],nxt].mean(1);ok=np.isfinite(y).all(1);v=np.stack([y.max(1),y.min(1),three,y.mean(1)]);v[:,~ok]=np.nan
    if ok.sum()<1500: return
    np.where(np.isfinite(v),np.round(v*10),-9999).astype('<i2').tofile(f'{O}/{k}.bin');got.append(k)
for c in json.load(open(S+'/data/cities.json'))['cities']:
    z=np.load(f"{R}/data/w/{c['key']}.npz");put(c['key'],z['x'],str(z['start']))
for a in json.load(open(S+'/data/airports.json')):
    if a[3]=='Australia': put(a[0],np.load(f'{R}/air/g/{a[0]}.npz')['x'],'2010-01-01')
json.dump(got,open(S+'/data/real.json','w'),separators=(',',':'));print(len(got),'places')
