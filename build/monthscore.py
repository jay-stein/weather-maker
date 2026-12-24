"""usage: monthscore.py ROOT SITE DIR  (DIR holds monthtest.js output)"""
import sys;src=open(sys.argv[1]+'/code/retest.py').read();D2=sys.argv[3];sys.argv=['x',sys.argv[1],sys.argv[2],sys.argv[1]+'/build/rt','none'];exec(src[:src.index("if STEP=='prep'")]);i=src.index('def spell(b)');h=src[:i].rfind('def fall');exec(src[h:src.index('def rose(')]);RAIN=J(D+'/rain.json')
Q=['high','low','shape','spread','memory','p99','p01','d30','d35','warm','frost','waves','rainyear','wind','hotday','coldnight','record','sudden','breeze']
def one(k,base=False):
    g=np.load(f'{R}/air/g/{k}.npz');x=g['x'].astype(float);x[~np.isfinite(x).all(1)]=np.nan;th=np.nanpercentile(np.nanmax(x[ODD],1),95);r=lambda q:np.fromfile(f'{D2}/{k}.{q}','<f4').reshape(-1,48).astype(float);v=r('values');sm=pd.date_range('2001-01-01',periods=len(v)).month.to_numpy()-1
    o=[temps(v,sm,th,0),temps(x[ODD],MM[ODD],th,0),temps(x[~ODD],MM[~ODD],th,0)];w=g['wind'].astype(float)
    for a,b in zip(o,(r('wind').mean(),np.nanmean(w[ODD]),np.nanmean(w[~ODD]))): a['wind']=b
    ex=lambda x,m,yr:(lambda ok,h,l:(np.median([h[(yr==y)&ok].max() for y in np.unique(yr) if ((yr==y)&ok).sum()>330] or [np.nan]),np.median([l[(yr==y)&ok].min() for y in np.unique(yr) if ((yr==y)&ok).sum()>330] or [np.nan]),h[ok].max()))(np.isfinite(x).all(1),x.max(1),x.min(1))
    blow=lambda w:(lambda p:p.max()-p.min())(pd.Series(np.nanmean(w,0)).rolling(4,min_periods=1).mean().to_numpy())
    sy=pd.date_range('2001-01-01',periods=len(v)).year.to_numpy()
    for a,(x,m,yr,ww) in zip(o,((v,sm,sy,r('wind')),(x[ODD],None,YY[ODD],w[ODD]),(x[~ODD],None,YY[~ODD],w[~ODD]))): a['hotday'],a['coldnight'],a['record']=ex(x,m,yr);a['breeze']=blow(ww);a['sudden']=a['fall']
    z=RAIN.get(k);rr=r('rain').sum(1);y=(sum(sum(rr[sm==i])/(sm==i).sum()*DAYS[i] for i in range(12)),sum(z[0][0]),sum(z[1][0])) if z else [np.nan]*3
    for a,b in zip(o,y): a['rainyear']=b
    e=[]
    for q in Q:
        t=[np.abs(np.asarray(o[j][q])-o[2][q]).mean() for j in(0,1)]
        if q in('rainyear','wind'): t=[100*u/o[2][q] for u in t]
        if q in('d30','d35','warm','frost') and max(o[j][q] for j in range(3))<2: t=[np.nan]*2
        e.append(t)
    return e
if __name__=='__main__':
    K=sorted({f.split('.')[0] for f in os.listdir(D2)})
    with ProcessPoolExecutor(4) as p: X=np.array(list(p.map(one,K)))
    print(D2,len(K));print(pd.DataFrame(dict(miss=np.nanmedian(X[:,:,0],0),luck=np.nanmedian(X[:,:,1],0),worst=np.nanpercentile(X[:,:,0],90,axis=0),worstluck=np.nanpercentile(X[:,:,1],90,axis=0)),index=Q).round(2).T.to_string())
