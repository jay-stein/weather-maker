"""Real towns against "Describe a place". usage: townscore.py DIR prep | score
Odd years (1995 to 2023) give the typed averages. Even years (1996 to 2024) are the truth, and the gap between real odd and even years is the luck to beat."""
import sys,json,warnings,numpy as np,pandas as pd;warnings.filterwarnings('ignore')
O=sys.argv[1];HOWS=[h for h in('plain','rain','record','hot35','hot30','both','mean','near') if __import__('os').path.isdir(O+'/'+h)];T=json.load(open(O+'/towns.json'));D=pd.date_range('1995-01-01','2024-12-31');DAYS=np.array([31,28.25,31,30,31,30,31,31,30,31,30,31]);S=pd.date_range('2001-01-01',periods=10957)
def meas(h,l,r,m,y):
    ok=np.isfinite(h)&np.isfinite(l);h=np.where(ok,h,np.nan);l=np.where(ok,l,np.nan);mm=lambda v:np.array([np.nanmean(v[m==i]) for i in range(12)]);n=lambda b,k:sum(DAYS[i]*np.nanmean(np.where(k,b,np.nan)[m==i]) for i in range(12))
    A=mm(h);a=h-A[m];q=np.isfinite(a[1:])&np.isfinite(a[:-1]);yr=[k for k in np.unique(y) if ok[y==k].mean()>.85];rk=np.isfinite(r)
    return {'high':A,'low':mm(l),'d30':n(h>30,ok),'d35':n(h>35,ok),'d40':n(h>40,ok),'frost':n(l<0,ok),'cool':n(l<5,ok),'warm':n(l>20,ok),'hottest':np.median([np.nanmax(h[y==k]) for k in yr]),'coldest':np.median([np.nanmin(l[y==k]) for k in yr]),'record':np.nanmax(h),'reclow':np.nanmin(l),
      'spread':np.array([np.nanstd(h[m==i]) for i in range(12)]),'spreadlow':np.array([np.nanstd(l[m==i]) for i in range(12)]),'memory':np.corrcoef(a[1:][q],a[:-1][q])[0,1],'drop':365.25*(np.diff(h)[np.isfinite(np.diff(h))]<=-10).mean(),'rain':n(r,rk),'wet':n(r>=1,rk)}
def real(t,odd):
    z=np.load(f"{O}/{t['id']}.npz");k=(D.year%2==1)==odd;u=lambda v:np.where(k,v,np.nan);return meas(u(z['high']),u(z['low']),u(z['rain']),D.month.to_numpy()-1,D.year.to_numpy())
def sim(t,how):
    r=[np.fromfile(f"{O}/{how}/{t['id']}.{e}",'<f4').astype(float) for e in('highs','lows','rain')];n=len(r[0]);d=pd.date_range('2001-01-01',periods=n);return meas(*r,d.month.to_numpy()-1,d.year.to_numpy())
if sys.argv[2]=='prep':
    o={}
    for t in T: a=real(t,True);o[t['id']]=dict(max=np.round(a['high'],1).tolist(),min=np.round(a['low'],1).tolist(),rain=round(float(a['rain'])),hottest=round(float(a['record']),1),coldest=round(float(a['reclow']),1),d30=round(float(a['d30']),1),d35=round(float(a['d35']),1))
    json.dump(o,open(O+'/typed.json','w'))
else:
    R={}
    for t in T: R[t['name']]={'odd':real(t,True),'even':real(t,False),**{h:sim(t,h) for h in HOWS}}
    Q=list(R[T[0]['name']]['odd']);g=lambda how,q,s=False:np.array([np.mean((np.abs if not s else np.asarray)(np.asarray(R[n][how][q])-R[n]['even'][q])) for n in R]);pd.set_option('display.width',220);pd.set_option('display.max_columns',30)
    print('typical miss (middle town)');print(pd.DataFrame({h:[np.median(100*g(h,q)/[R[n]['even'][q] for n in R]) if q in('rain','wet') else np.median(g(h,q)) for q in Q] for h in['odd']+HOWS},index=Q).round(2).to_string())
    print('average lean (signed)');print(pd.DataFrame({h:[np.mean(g(h,q,True)) for q in Q] for h in['odd']+HOWS},index=Q).round(2).to_string())
    U={k:v for i in range(4) for k,v in json.load(open(f'{O}/used.{i}.json')).items()}
    for q in('d35','hottest','coldest','frost','record','reclow','rain','spread','drop'): print(q);print(pd.DataFrame({n[:22]:{h:np.mean(R[n][h][q]) for h in['even','odd']+HOWS} for n in R}).T.round(1).to_string()) if '-v' in sys.argv else None
    for t in T: print(t['name'][:26].ljust(27),t['near'],U[t['id']])
