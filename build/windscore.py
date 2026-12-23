"""Compare simulated wind with the airports' hidden even years. usage: windscore.py ROOT OUTPREFIX"""
import sys,json,glob;PRE=sys.argv[2];sys.argv=[sys.argv[0],sys.argv[1],'/tmp/wb0','1'];exec(open('code/windbank.py').read().split("if __name__")[0])
W={k:v for f in glob.glob(PRE+'.[0-9]') for k,v in json.load(open(f)).items()}
def real(k):
    d=load(k);z,has=blocks(d['dir'],d['wind']);c=((np.angle(np.nan_to_num(z))%(2*np.pi)/(np.pi/4)).round().astype(int))%8;ros={}
    for nm,q in(('odd',YY%2==1),('even',YY%2==0)): ros[nm]=np.array([[np.bincount(c[(MM==m)&q&has[:,b],b],minlength=8) for b in range(8)] for m in range(12)],float)
    a=np.where(has,np.angle(np.nan_to_num(z)),np.nan).ravel();t=np.abs((np.diff(a)+np.pi)%(2*np.pi)-np.pi);t=t[np.isfinite(t)];turn=np.histogram(np.degrees(t),np.r_[0:181:30,181])[0]
    mx=d['x'].max(1);mx=mx-np.array([np.nanmean(mx[MM==m]) for m in range(12)])[MM];w=[np.nanmean(mx[has[:,5]&(c[:,5]==s)]) for s in range(8)];n=np.bincount(c[has[:,5],5],minlength=8)
    ok=d['seen'].mean(1)>.45;gd=np.nanmax(np.fmax(d['gust'],d['wind']),1)[ok];return k,ros,turn/turn.sum(),np.array(w),n,np.nanpercentile(gd,[50,90,99,99.9]),np.nanpercentile(np.nanmax(d['wind'],1)[ok],[50,90,99,99.9])
sea=lambda R:R[[11,0,1,2,3,4,5,6,7,8,9,10]].reshape(4,3,8,8).sum(1);nr=lambda R:R/np.maximum(1,R.sum(-1,keepdims=True));tv=lambda a,b:.5*np.abs(nr(sea(a))-nr(sea(b))).sum(-1).mean()
with ProcessPoolExecutor(4) as p: L=list(p.map(real,W))
r=np.array([[tv(np.array(W[k]['rose'],float).reshape(12,8,8),o['even']),tv(o['odd'],o['even'])] for k,o,*_ in L]);print(len(L),'places. wind rose mismatch by season and time of day, share of time: model',np.round([np.median(r[:,0]),np.percentile(r[:,0],90)],3),'real odd v even',np.round([np.median(r[:,1]),np.percentile(r[:,1],90)],3))
T=np.array([np.array(W[k]['turn'])/sum(W[k]['turn']) for k,*_ in L]);print('turn in 3 h, 0-30..150-180: model',T.mean(0).round(3),'real',np.mean([l[2] for l in L],0).round(3))
A=[];B_=[]
for k,o,t,w,n,*_ in L:
    q=n>150;A+=list(np.array(W[k]['warm'])[q]);B_+=list(w[q])
A,B_=np.array(A),np.array(B_);print('daily high against usual by 4 pm direction: correlation',np.corrcoef(A,B_)[0,1].round(2),'slope',np.polyfit(B_,A,1)[0].round(2),'typical size',B_.std().round(2),'C')
# gusts and thunder on the hidden years
S=json.load(open('/tmp/numodd.json'));import pickle as pk;GE=pk.load(open('build/wind/gust.pkl','rb'))['g'];q=[50,90,99,99.9]
def real2(k):
    d=load(k);o={}
    for nm,y in(('odd',YY%2==1),('even',YY%2==0)):
        ok=(d['seen'].mean(1)>.45)&y;g=np.nanmax(np.fmax(d['gust'],d['wind']),1);v=np.nanmax(d['wind'],1);th=d['thunder'].max(1);pk_=[np.nanmax(g[YY==i]) for i in np.unique(YY[y]) if (ok&(YY==i)).sum()>250]
        o[nm]=(np.nanpercentile(g[ok],q),np.nanpercentile(v[ok],q),np.array([th[ok&(MM==m)].mean() for m in range(12)]),d['thunder'][ok].reshape(-1,8,6).max(2).sum(0),np.median(pk_) if pk_ else np.nan)
    return k,o
def pct(h,p): c=np.cumsum(h)/sum(h);return np.interp(np.array(p)/100,c,np.arange(len(h))+1)
with ProcessPoolExecutor(4) as p: L=[a for a in p.map(real2,W)]
gd=[a for a in L if a[0] in GE];E_=np.array([[pct(W[k]['hist'],q)/o['even'][0],pct(W[k]['wh'],q)/o['even'][1],o['odd'][0]/o['even'][0]] for k,o in gd]);print(len(gd),'places with good gust reports. day\'s strongest gust, model/real at 50,90,99,99.9%: bias',np.nanmedian(E_[:,0],0).round(2),'miss',np.nanmedian(np.abs(E_[:,0]-1),0).round(2),'odd/even miss',np.nanmedian(np.abs(E_[:,2]-1),0).round(2));print('strongest wind: bias',np.nanmedian(E_[:,1],0).round(2),'miss',np.nanmedian(np.abs(E_[:,1]-1),0).round(2))
e=np.array([[np.median(W[k]['peak'])/o['even'][4],o['odd'][4]/o['even'][4]] for k,o in gd]);print('yearly peak gust: bias',np.nanmedian(e[:,0]).round(2),'miss',np.nanmedian(abs(e[:,0]-1)).round(2),'odd/even',np.nanmedian(abs(e[:,1]-1)).round(2))
A=np.array([[np.sum(W[k]['storm'])*30.4,np.nansum(o['even'][2])*30.4,np.nansum(o['odd'][2])*30.4] for k,o in L]);c=A[:,1]>3;print('thunder days a year: model/real',np.median(A[c,0]/A[c,1]).round(2),'miss days',np.median(abs(A[c,0]-A[c,1])).round(1),'odd/even',np.median(abs(A[c,2]-A[c,1])).round(1),'typical',np.median(A[c,1]).round(0));H=[(np.array(W[k]['hour'])/max(1,sum(W[k]['hour'])),o['even'][3]/max(1,o['even'][3].sum())) for k,o in L if o['even'][3].sum()>100];print('thunder by 3-hour block model',np.mean([h[0] for h in H],0).round(2),'real',np.mean([h[1] for h in H],0).round(2))
