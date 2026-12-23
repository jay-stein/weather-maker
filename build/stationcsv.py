import json,numpy as np,pandas as pd,random
K=json.load(open('/tmp/tk.json'));random.seed(2);K=random.sample(K,24);json.dump(K,open('/tmp/stk.json','w'));M=[]
for i,k in enumerate(K):
    z=np.load(f'air/g/{k}.npz');j=json.load(open(f'air/n/{k}.json'));t=pd.date_range('2010-01-01',periods=5479*48,freq='30min')
    d=pd.DataFrame({'time':t,'t':z['x'].astype(float).ravel(),'dew':z['dew'].astype(float).ravel(),'w':z['wind'].astype(float).ravel(),'r':z['rain'].astype(float).ravel()})
    for tag,q in(('odd',d.time.dt.year%2==1),('two',d.time.dt.year.isin([2015,2016]))):
        e=d[q&(d.time.dt.minute==0)&d.t.notna()].copy();e['t']=e.t.round(1);f=i%4
        if f==0: e=e.assign(time=e.time.dt.strftime('%Y-%m-%d %H:%M')).rename(columns={'t':'temp_c','dew':'dew_point_c','w':'wind_ms'})[['time','temp_c','dew_point_c','wind_ms']]
        if f==1: e=pd.DataFrame({'Date':e.time.dt.strftime('%d/%m/%Y'),'Time':e.time.dt.strftime('%H:%M'),'Air Temperature (°F)':(e.t*1.8+32).round(1),'Wind Speed (km/h)':(e.w*3.6).round(0)})
        if f==2: e=pd.DataFrame({'station':'"X, Y"','valid':(e.time-pd.Timedelta(hours=j['tz'])).dt.strftime('%m/%d/%Y %I:%M %p'),'tmpc':e.t,'sknt':(e.w/.5144).round(0),'relh':(100*np.exp(17.625*e.dew/(243.04+e.dew)-17.625*e.t/(243.04+e.t))).round(0)})
        if f==3: e=pd.DataFrame({'Year':e.time.dt.year,'Month':e.time.dt.month,'Day':e.time.dt.day,'Hour':e.time.dt.hour,'Minutes':0,'Air Temperature in degrees C':e.t,'Quality of air temperature':'Y'})
        e.to_csv(f'/tmp/st/{k}-{tag}.csv',index=False,quoting=0 if f!=2 else 0)
    M.append(dict(key=k,fmt=i%4,tz=j['tz'],lat=j['odd']['lat'],noon=j['odd']['noon']))
json.dump(M,open('/tmp/stm.json','w'))
