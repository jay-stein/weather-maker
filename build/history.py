"""Long daily max/min records: records by month, and yearly averages. Writes build/history.json"""
import sys,gzip,glob,json,numpy as np,pandas as pd;R=sys.argv[1]
G=pd.read_csv(R+'/code/ghcn.csv').set_index('key');out={}
def cairo():
    r=[]
    for p in sorted(glob.glob(R+'/raw/w/cairolong-*.gz')):
        for l in gzip.open(p,'rt',errors='replace'):
            if l[87:92]!='+9999' and l[92] not in '237' : r.append((l[15:27],int(l[87:92])/10))
    d=pd.DataFrame(r,columns=['t','v']);d['t']=pd.to_datetime(d.t,format='%Y%m%d%H%M')+pd.Timedelta(hours=2)
    g=d.groupby(d.t.dt.normalize()).v;n=g.nunique();h=d.groupby(d.t.dt.normalize()).t.agg(lambda t:t.dt.hour.nunique())
    return pd.DataFrame({'TMAX':g.max(),'TMIN':g.min()})[h>=7]
OFFICIAL={'sydney','melbourne','perth','tokyo','beijing','newyork','losangeles','anchorage','reykjavik','paris','moscow','london'}  # national archives: kept as they are
for k in list(G.index)+['cairo']:
    if k=='cairo': p=cairo();label='Cairo Airport'
    else:
        d=pd.read_csv(f'{R}/raw/g/d/{G.id[k]}.csv',dtype=str);d.columns=[c.upper() for c in d.columns]
        d=d[d.ELEMENT.isin(['TMAX','TMIN'])&d.Q_FLAG.isna()];d['v']=d.DATA_VALUE.astype(float)/10
        p=d.pivot_table(index='DATE',columns='ELEMENT',values='v');p.index=pd.to_datetime(p.index);label=G.label[k]
    bad=0
    if k=='mexicocity': p=p[p.index.year<2026]      # 2026 readings are far too high for weeks
    for c in() if k in OFFICIAL else ('TMAX','TMIN'):      # drop readings far outside the month's spread, and one-day spikes
        g=p[c].groupby(p.index.month);med=g.transform('median');iq=(g.transform(lambda s:s.quantile(.75))-g.transform(lambda s:s.quantile(.25)))/1.35
        if c=='TMIN' and k not in('johannesburg','mexicocity'): p.loc[p[c]<=1.5,c]=np.nan   # zeros stand for missing
        near=p[c].rolling(5,center=True,min_periods=2).median()
        b=((p[c]-med).abs()>5.5*iq.clip(lower=1))|(((p[c]-near).abs()>4.5*iq.clip(lower=1))&((p[c]-med).abs()>3.5*iq.clip(lower=1)));bad+=int(b.sum());p.loc[b,c]=np.nan
    b=p.TMIN>p.TMAX;p[b]=np.nan
    mo=p.index.month;hi=[(round(float(p.TMAX[mo==m].max()),1),p.TMAX[mo==m].idxmax().year) for m in range(1,13)];lo=[(round(float(p.TMIN[mo==m].min()),1),p.TMIN[mo==m].idxmin().year) for m in range(1,13)]
    y={}
    clim=p.groupby(mo).mean()
    for c in('TMAX','TMIN'):
        q=p[c].groupby([p.index.year,mo]).agg(['mean','count']);q=q[q['count']>=12]['mean'];an=q-clim[c].reindex(q.index.get_level_values(1)).to_numpy()
        a=an.groupby(level=0).agg(['mean','count']);y[c]=(a[a['count']>=11]['mean']+clim[c].mean())
    a=pd.DataFrame(y).dropna();a=a[a.index<=2025]
    out[k]=dict(station=label,first=int(p.dropna(how='all').index[0].year),last=int(p.dropna(how='all').index[-1].year),hi=hi,lo=lo,
        hiday=[round(float(p.TMAX.max()),1),str(p.TMAX.idxmax().date())],loday=[round(float(p.TMIN.min()),1),str(p.TMIN.idxmin().date())],
        years=a.index.tolist(),tmax=a.TMAX.round(2).tolist(),tmin=a.TMIN.round(2).tolist())
    m=a.mean(axis=1);e=m[m.index<1991];print(k,label,out[k]['first'],out[k]['last'],'dropped',bad,'hi',out[k]['hiday'],'lo',out[k]['loday'],'yrs',len(a),'1961-90',round(m[(m.index>=1961)&(m.index<=1990)].mean(),2),'2010-24',round(m[(m.index>=2010)&(m.index<=2024)].mean(),2))
json.dump(out,open(R+'/build/history.json','w'),separators=(',',':'))
