"""Fix the day labels, then choose up to four stations for each place."""
import re,json,math,pickle,numpy as np,pandas as pd,sys
D=pickle.load(open('qc.pkl','rb'));P=json.load(open('pick0.json'));st={}
for l in open('/tmp/st.txt',encoding='utf8'): st[l[:11]]=(float(l[12:20]),float(l[21:30]),l[41:71].strip())
def sh(x,k):  # value labelled day t+k belongs to day t
    y=np.full(len(x),np.nan,'float32')
    if k==1: y[:-1]=x[1:]
    else: y[1:]=x[:-1]
    return y
C={'mv':0}
for i,(d0,a) in D.items():
    if i[:3]=='ASN': a[2]=sh(a[2],1)
    if i[:3]=='UKE': a[0]=sh(a[0],-1)
    lon=st[i][1]
    if lon<-34 and i[:2] not in('US','CA','RQ','VQ'):
        z=np.load(f'st/{i}.npz');n=z['a'].shape[1];g=np.pad(np.unpackbits(z['g'],axis=1)[0,:n].astype(bool),1)
        if g.any():
            x=a[0].copy();x[g]=np.nan;j=np.flatnonzero(g);j=j[j>0];ok=np.isnan(x[j-1]);x[j[ok]-1]=a[0][j[ok]];a[0]=x;C['mv']+=1
    b=a[0]<a[1];a[0][b]=np.nan;a[1][b]=np.nan
print(C)
G=pickle.load(open('gs2.pkl','rb'))
for k,x in G.items():
    if k[:4]!='far-': D['G-'+k]=x;P.setdefault(k,[]).append(['G-'+k,0.0,0,0])
for k,v in json.load(open('far.json')).items():
    for x in v:
        if 'far-'+x[0] in G: D['G-'+x[0]]=G['far-'+x[0]];P.setdefault(k,[]).append(['G-'+x[0],x[3],0,0])
N0=-90000;N1=21000
V={i:(d0-N0,np.isfinite(a[0])&np.isfinite(a[1])) for i,(d0,a) in D.items()}
out={};thin=[];need={}
for k,v in P.items():
    have=np.zeros(N1-N0,bool);got=[];main=not re.fullmatch('[A-Z0-9]{4}',k);YR0=0 if main else (np.datetime64('1925-01-01')-np.datetime64('1970-01-01')).astype(int)-N0;pool=[x for x in v if x[0] in V]
    w=lambda x:math.exp(-x[1]/18)*(.8 if x[0][0]=='G' and x[0][1]=='-' else 1)
    have[:YR0]=True
    while pool and len(got)<(4 if main else 3):
        best=None
        for x in pool:
            s,b=V[x[0]];g=(b&~have[s:s+len(b)]).sum()*w(x)
            if best is None or g>best[0]: best=(g,x)
        x=best[1];s,b=V[x[0]];new=(b&~have[s:s+len(b)]).sum()
        if new<(700 if not got else 1500 if main or len(got)<2 else 5000): break
        nd=np.flatnonzero(b&~have[s:s+len(b)])+s+N0;yy=(nd/365.2425).astype(int) if len(nd) else nd;yy=np.floor(nd/365.2425).astype(int);u,c=np.unique(yy,return_counts=True);u=u[c>=30]
        if len(u):
            a0,a1=int(u.min()),int(u.max())
            if not got: a1=999
            o=need.get(x[0]);need[x[0]]=[a0,a1] if o is None else [min(a0,o[0]),max(a1,o[1])]
        got.append([x[0],x[1]]);pool.remove(x);have[s:s+len(b)]|=b
    y=have[-N0-0:]  # since 1970
    n70=have[-N0:-N0+365*56].mean()
    if got: out[k]=got
    thin.append((k,round(float(n70),2),int(have.sum())))
json.dump(out,open('pick1.json','w'));json.dump(need,open('need.json','w'));T=pd.DataFrame(thin,columns=['k','c70','n']).set_index('k');T.to_csv('thin2.csv')
print(len(out),'places',len({x[0] for v in out.values() for x in v}),'stations');print((T.c70<.5).sum(),(T.c70<.3).sum(),(T.c70>.85).sum());print(T[~T.index.str.fullmatch('[A-Z0-9]{4}')&(T.c70<.6)].to_string())
pickle.dump({i:D[i] for i in {x[0] for v in out.values() for x in v}},open('sel.pkl','wb'),protocol=5)
for i,d in(('UKE00105915','1976-07-03'),('ASN00009021','1991-02-23'),('ASN00066062','1939-01-14'),('ASN00086071','1939-01-13'),('ASN00086071','2009-02-07'),('USW00094728','1936-07-09'),('USW00094728','1996-01-08')):
    if i in D: d0,a=D[i];t=(np.datetime64(d)-np.datetime64('1970-01-01')).astype(int)-d0;print(i,d,a[:,t-1:t+2].round(1).tolist())
