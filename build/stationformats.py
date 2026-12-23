# awkward exports, to check the reader. The same readings each time.
import numpy as np,pandas as pd
d=pd.read_csv('/home/user/sim/v6/site/data/sample-station.csv',parse_dates=['time']);d=d[d.time.dt.year.isin([2022,2023])].copy();rh=(100*np.exp(17.625*d.dew_point_c/(243.04+d.dew_point_c)-17.625*d.temp_c/(243.04+d.temp_c))).round(0)
c=lambda v:v.map(lambda x:f'"{x:.1f}"'.replace('.',',') if x==x else '"--"')
h='"Geraldton"\n"Station ID: 1"\n"1/1/22 - 31/12/23"\n\n"ISS",,,\n'
r=['"Date & Time","Inside Temp - °C","High Inside Temp - °C","Temp - °C","High Temp - °C","Low Temp - °C","Hum - %","Dew Point - °C","Wet Bulb - °C","Avg Wind Speed - km/h","High Wind Speed - km/h","Rain - mm","High Rain Rate - mm/h"']
r+=[f'"{t.day}/{t.month}/{t:%y} {t:%H:%M}","21,0","21,2",{a},{a},{a},"{int(q) if q==q else "--"}",{e},"9,9",{w},{w},"0,0","0,0"' for t,a,q,e,w in zip(d.time,c(d.temp_c),rh,c(d.dew_point_c),c(d.wind_ms*3.6))]
open('/tmp/st/davis.csv','w',encoding='latin-1' if 0 else 'utf-8').write(h+'\r\n'.join(r))
for (y,m),g in d.assign(rh=rh).groupby([d.time.dt.year,d.time.dt.month]): 
    g[['time','temp_c','rh','wind_ms']].assign(time=g.time.dt.strftime('%Y/%m/%d %H:%M'),temp_c=(g.temp_c*1.8+32).round(1),wind_ms=(g.wind_ms*2.23694).round(1),ind=70.1).rename(columns={'time':'Time','temp_c':'Outdoor Temperature(℉)','rh':'Outdoor Humidity(%)','wind_ms':'Wind Speed(mph)','ind':'Indoor Temperature(℉)'}).to_csv(f'/tmp/st/eco-{y}{m:02d}.csv',index=False)
g=d;pd.DataFrame({'Date':(g.time-pd.Timedelta(hours=8)).dt.strftime('%Y-%m-%dT%H:%M:%S.000Z'),'Simple Date':(g.time).dt.strftime('%Y-%m-%d %H:%M:%S'),'Outdoor Temperature (°F)':(g.temp_c*1.8+32).round(1),'Feels Like (°F)':50,'Dew Point (°F)':(g.dew_point_c*1.8+32).round(1),'Wind Speed (mph)':(g.wind_ms*2.23694).round(1),'Wind Gust (mph)':30,'Max Daily Gust (mph)':40,'Hourly Rain (in/hr)':0,'Outdoor Humidity (%)':rh}).iloc[::-1].to_csv('/tmp/st/ambient.csv',index=False)
