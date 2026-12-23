"""How each city's days, nights and rain respond to El Nino, the Indian Ocean dipole and the North Atlantic Oscillation.
usage: cycles.py ROOT -> build/cycles.json. Monthly values 1959-2022, trends removed, all three patterns fitted together so that each
gets only its own share. City records where they are long enough, otherwise the ERA5 reanalysis. A response is kept only if it beats
the same sum done with the pattern's years shuffled along (63 shifts, 1 in 20), and is shrunk by the size that chance alone gives."""
import sys,json,os,numpy as np,pandas as pd
from concurrent.futures import ProcessPoolExecutor
R=sys.argv[1];S=pd.read_csv(R+'/code/stations.csv').set_index('key');S=S[S.page==1];sys.path.insert(0,R+'/code');import normals as NM
G=pd.read_csv(R+'/code/ghcn.csv').set_index('key').id;RJ=json.load(open(R+'/build/rain.json'));N=json.load(open(R+'/build/numbers.json'))
Z=dict(np.load(R+'/data/era5_monthly.npz'));lat,lon=Z['lat'],Z['lon'];Y0,NY=1959,64;T=np.arange(NY*12)/12-NY/2;MO=np.arange(NY*12)%12;days=np.array([31,28.25,31,30,31,30,31,31,30,31,30,31])
def clean(v):
    """Take out each calendar month's average and straight-line trend."""
    v=np.array(v,float)
    for m in range(12):
        q=(MO==m)&np.isfinite(v)
        if q.sum()<8: v[MO==m]=np.nan;continue
        v[MO==m]-=np.polyval(np.polyfit(T[q],v[q],1),T[MO==m])
    return v
def box(f,a,b,c,d):
    x=Z[f][:,(lon>=c-1)&(lon<=d+1)][:,:,(lat>=a)&(lat<=b)];w=np.cos(np.radians(lat[(lat>=a)&(lat<=b)]));return (np.nanmean(x,1)*w).sum(1)/w.sum()
def near(f,la,lo): 
    x=Z[f];i=(lo%360)/5.625;i0=int(i)%64;u=i-int(i);j=np.interp(la,lat,np.arange(32));j0=min(int(j),30);w=j-j0
    return ((x[:,i0,j0]*(1-u)+x[:,(i0+1)%64,j0]*u)*(1-w)+(x[:,i0,j0+1]*(1-u)+x[:,(i0+1)%64,j0+1]*u)*w)
sm=lambda v:np.convolve(np.r_[v[0],v,v[-1]],[.25,.5,.25],'valid')
nino=sm(clean(box('sea_surface_temperature',-6,6,190,240)));iod=sm(clean(box('sea_surface_temperature',-10,10,50,70)-box('sea_surface_temperature',-10,0,90,110)))
nao=clean(near('mean_sea_level_pressure',37.7,-25.7)-near('mean_sea_level_pressure',65,-22))/100
I={};UNIT={}
for k,v in dict(nino=nino,iod=iod,nao=nao).items():
    sd=np.array([v[MO==m].std() for m in range(12)]);sd=(np.roll(sd,1)+2*sd+np.roll(sd,-1))/4;UNIT[k]=sd.max();I[k]=(v/sd.max(),sd/sd.max())   # in units of its size in its strongest season; and the usual size by month
NAMES=list(I);H=np.column_stack([np.ones(12)]+[g(2*np.pi*k*np.arange(12)/12) for k in(1,) for g in(np.cos,np.sin)])
def design(shift=None,which=None):
    c=[]
    for k in NAMES:
        v=I[k][0]
        if k==which: v=np.roll(v,12*shift)
        c.append(H[MO]*v[:,None])
    return np.hstack(c)
X0=design();XS={k:[design(s,k) for s in range(1,NY)] for k in NAMES}
def monthly(c):
    out={};src={}
    idx=pd.period_range(f'{Y0}-01',periods=NY*12,freq='M')
    def g(i,els):
        d=pd.read_csv(f'{R}/raw/g/d/{i}.csv',dtype=str);d.columns=[a.upper() for a in d.columns];d=d[d.ELEMENT.isin(els)&d.Q_FLAG.isna()]
        d['v']=d.DATA_VALUE.astype(float)/10;d['p']=pd.to_datetime(d.DATE).dt.to_period('M');return d.groupby(['ELEMENT','p']).v.agg(['mean','sum','count'])
    if c in G.index and c not in('manchester','quito'):
        q=g(G[c],['TMAX','TMIN'])
        for e,n in(('TMAX','max'),('TMIN','min')):
            if e in q.index.get_level_values(0): a=q.loc[e];out[n]=a['mean'][a['count']>=15].reindex(idx).to_numpy()
    if c not in NM.RAIN and c in RJ and 'id' in RJ[c] and os.path.exists(f"{R}/raw/g/d/{RJ[c]['id']}.csv"):
        q=g(RJ[c]['id'],['PRCP'])
        if len(q): a=q.loc['PRCP'];out['rain']=a['mean'][a['count']>=25].reindex(idx).to_numpy()*days[MO]
    for n in('max','min','rain'):
        if n in out:
            raw=np.sqrt(out[n]) if n=='rain' else out[n];v=clean(raw);s=np.nanstd(v)
            if np.isfinite(v).sum()>=22*12 and np.isfinite([np.nanmean(v[MO==m]) for m in range(12)]).all(): 
                src[n]='record';v[abs(v)>6*s]=np.nan;out[n]=(v,np.array([np.nanmean(out[n][MO==m]) for m in range(12)]));continue
        e=near('total_precipitation_6hr',S.lat[c],S.lon[c])*4000*days[MO] if n=='rain' else near('t2m_temperature',S.lat[c],S.lon[c])-273.15
        src[n]='reanalysis';out[n]=(clean(np.sqrt(np.maximum(e,0)) if n=='rain' else e),np.array([e[MO==m].mean() for m in range(12)]))
    return out,src
def rss(X,y): 
    A=X.T@X+.5*np.eye(X.shape[1]);b=np.linalg.solve(A,X.T@y);return ((y-X@b)**2).sum(),b
def one(c):
    D,src=monthly(c);o=dict(source=src)
    for n,(v,cl) in D.items():
        s=np.array([np.nanstd(v[MO==m]) for m in range(12)]);s=np.maximum(s,.02*s.max());y=v/s[MO];ok=np.isfinite(y);y=np.clip(y[ok],-3.5,3.5);r0,b=rss(X0[ok],y)
        for i,k in enumerate(NAMES):
            K=[a for a in range(9) if a//3!=i];rn=rss(X0[ok][:,K],y)[0];gain=rn-r0;null=np.array([rn-rss(x[ok],y)[0] for x in XS[k]]);p=(1+(null>=gain).sum())/64
            keep=max(0,1-null.mean()/gain) if p<=.05 else 0
            e=H@b[3*i:3*i+3]*s*keep*I[k][1]      # change in deg C or root mm (rain is fitted as its square root) when the pattern is at its usual size for the season
            if n=='rain': rt=.93*np.sqrt(np.maximum(cl,.1));e=np.where(cl>8,(np.maximum(0,rt+e)/rt)**2-1,0);e=np.clip(e,-.6,.8)
            o.setdefault(k,{})[n]=dict(p=round(p,3),share=round(float(gain/len(y)),3),by=np.round(e,3).tolist())
    return c,o
if __name__=='__main__':
    print('sizes',{k:round(float(v),2) for k,v in UNIT.items()},'month shape',{k:I[k][1].round(2).tolist() for k in I},'corr nino-iod',np.corrcoef(nino,iod)[0,1].round(2))
    with ProcessPoolExecutor(4) as p: O=dict(p.map(one,S.index,chunksize=4))
    json.dump(dict(units={k:round(float(v),3) for k,v in UNIT.items()},season={k:I[k][1].round(3).tolist() for k in I},cities=O),open(R+'/build/cycles.json','w'),separators=(',',':'))
    for k in NAMES: print(k,{n:round(np.mean([O[c][k][n]['p']<=.05 for c in O]),2) for n in('max','min','rain')})
    f=lambda c,k:' '.join(n+(str(np.round(np.array(O[c][k][n]['by'])[[0,3,6,9]],2).tolist()) if O[c][k][n]['p']<=.05 else ' -') for n in('max','min','rain'))
    for c in 'sydney brisbane melbourne perth darwin jakarta singapore lima guayaquil nairobi johannesburg houston vancouver miami mumbai manila london oslo madrid lisbon stockholm newyork cairo moscow beijing bogota honolulu'.split(): print(c,O[c]['source'],'\n  ',' | '.join(k+' '+f(c,k) for k in NAMES))
