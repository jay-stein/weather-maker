"""How long hot and cold spells last, made against real (1995-2024), at places with long records. usage: spell_score.py ROOT DIR"""
import sys,json,pickle,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore');R,D=sys.argv[1:3];real=pickle.load(open(R+'/freak/real.pkl','rb'));K=json.load(open(R+'/freak/keys.json'))
TR=pd.date_range('1950-01-01','2025-12-31');qr=(TR.year>=1995)&(TR.year<=2024)
def stat(x,T):
    d=pd.DataFrame(x,index=T,columns=['hi','lo','rain']);o={};doy=T.dayofyear.to_numpy();w=2*np.pi*doy/365.25;B=np.stack([np.ones(len(T)),np.cos(w),np.sin(w),np.cos(2*w),np.sin(2*w)],1)
    A={}
    for c in('hi','lo'):
        v=d[c].to_numpy(float);q=np.isfinite(v);b=np.linalg.lstsq(B[q],v[q],rcond=None)[0];A[c]=v-B@b
    m=pd.Series(d.hi).groupby(T.month).mean();hot=np.isin(T.month,m.nlargest(3).index);cold=np.isin(T.month,m.nsmallest(3).index)
    for s,sel in(('summer',hot),('winter',cold)):
        for c in('hi','lo'):
            a=np.where(sel,A[c],np.nan);a=a-np.nanmean(a);o[f'{s} {c} sd']=np.nanstd(a)
            for L in(1,2,3,5,8): x0,x1=a[:-L],a[L:];q=np.isfinite(x0)&np.isfinite(x1);o[f'{s} {c} lag{L}']=np.corrcoef(x0[q],x1[q])[0,1]
            t=pd.Series(a).rolling(3).mean();o[f'{s} {c} sd3']=t.std()
            t=pd.Series(a).rolling(7).mean();o[f'{s} {c} sd7']=t.std()
    v=d.hi.to_numpy(float);t=np.nanquantile(v,.95);h=np.where(np.isfinite(v),v>t,False);run=np.diff(np.flatnonzero(np.diff(np.r_[0,h.astype(int),0])));n=run[::2];o['share of top 5% days in runs of 3+']=n[n>=3].sum()/n.sum()
    t=np.nanquantile(v,.99);h=np.where(np.isfinite(v),v>t,False);o['next day also top 1%']=(h[1:]&h[:-1]).sum()/h.sum()
    v=d.lo.to_numpy(float);t=np.nanquantile(v,.05);h=np.where(np.isfinite(v),v<t,False);run=np.diff(np.flatnonzero(np.diff(np.r_[0,h.astype(int),0])));n=run[::2];o['share of bottom 5% nights in runs of 3+']=n[n>=3].sum()/n.sum()
    y=T.year;g=d.groupby(y)
    for r in(1,3,5):
        o[f'hot{r}']=d.hi.rolling(r).min().groupby(y).max().median();o[f'cold{r}']=d.lo.rolling(r).max().groupby(y).min().median()
        q=d.hi.rolling(r).min().groupby(y).max();o[f'hot{r} 1in10']=q.quantile(.9)
    return o
if __name__=='__main__':
    a,b=[],[]
    for k in K:
        s=np.fromfile(f'{D}/{k}.f32','f4').reshape(3,-1).T;a.append(stat(s,pd.date_range('2001-01-01',periods=len(s))));b.append(stat(real[k][qr],TR[qr]))
    a,b=pd.DataFrame(a,index=K),pd.DataFrame(b,index=K);a.to_pickle(D+'/made.pkl');b.to_pickle(R+'/freak/realstat.pkl')
    print(pd.DataFrame(dict(made=a.mean(),real=b.mean(),gap=(a-b).mean(),miss=(a-b).abs().mean())).round(3).to_string())
