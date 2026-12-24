"""Write the page's past weather: data/past/ID.gz for each station and data/past.json, which stations each place uses. usage: bake.py SITE"""
import sys,os,re,gzip,json,pickle,struct,shutil,numpy as np
from concurrent.futures import ProcessPoolExecutor
S=sys.argv[1];O=S+'/data/past';D=pickle.load(open('sel.pkl','rb'));Q=json.load(open('pick1.json'));F=json.load(open('far.json'));st={};NEED=json.load(open('need.json'))
for l in open('/tmp/st.txt',encoding='utf8'): st[l[:11]]=l[41:71].strip()
far={'G-'+x[0]:x[4] for v in F.values() for x in v}
SMALL={'De','Du','La','Le','Of','And','The','Sur','Am','An','Der','Del','El','En','Les','Di','Da'}
def nice(i):
    n=far.get(i) or st.get(i,'');n=re.sub(r'\s*\((\s*)',' (',n)
    if not n: return ''
    w=[x if re.fullmatch(r'(AFB|AWS|RAF|NAS|AP|WSO|CSIRO|II|III|[NSEW]{2,3})',x) else x.title() for x in re.split(r'(\W+)',n)]
    n=''.join(w);n=re.sub(r"['’]S\b","’s",n)
    for a,b in((r'\bIntl\b','International'),(r'\b(AP|Ap|Aprt|Arpt)\b','Airport'),(r'\bAws\b','AWS'),(r'\bCntrl\b','Central'),(r'\bCty\b','County'),(r'\bRgnl\b','Regional'),(r'\bMuni\b','Municipal'),(r'\bNy City\b','New York City'),(r"\bInt'?$",'International'),(r'\bAmo$',''),(r'^Cet Central England$','Central England temperature series'),(r'\bSp$','State Park'),(r'\bOhare\b','O’Hare'),(r'\bFaa\b','FAA'),(r'\bRaf\b','RAF'),(r'\bWso\b',''),(r'\bWb\b','')): n=re.sub(a,b,n)
    return re.sub(r'\s+',' ',n).strip(' ,')
def pack(i):
    d0,a=D[i];ok=np.isfinite(a[0])&np.isfinite(a[1]);j=np.flatnonzero(ok);y0,y1=NEED[i];lo=max(j[0],-43830-d0,int(y0*365.2425)-2-d0);a=a[:,lo:min(j[-1],int((y1+1)*365.2425)+2-d0)+1];d0+=lo;n=a.shape[1];ok=np.isfinite(a[0])&np.isfinite(a[1])
    snow=np.nanmax(np.where(np.isfinite(a[3]),a[3],0))>0;m=ok*1+np.isfinite(a[2])*2+(np.isfinite(a[3])*4 if snow else 0);last=None
    ix=np.maximum.accumulate(np.where(ok,np.arange(n),0));ix[:np.flatnonzero(ok)[0]]=np.flatnonzero(ok)[0];t=np.round(a[:2]*10);t=t[:,ix];h=t[0].astype('int32');l=(t[0]-t[1]).astype('int32')
    dh=np.diff(h,prepend=0);dl=np.diff(l,prepend=0);z=lambda v:np.where(v<0,-2*v-1,2*v).astype('<u2')
    r=np.where(np.isfinite(a[2]),np.round(a[2]*10),0).clip(0,65000).astype('<u2');P=[z(dh),z(l),r]
    if snow: P.append(z(np.diff(np.where(np.isfinite(a[3]),np.round(a[3]),0).clip(0,20000).astype('int32'),prepend=0)))
    b=struct.pack('<iii',d0,n,len(P))+m.astype('u1').tobytes()+b''.join((p&255).astype('u1').tobytes()+(p>>8).astype('u1').tobytes() for p in P)
    g=gzip.compress(b,9,mtime=0);open(f'{O}/{i}.gz','wb').write(g);y=lambda d:int(str(np.datetime64(int(d),'D'))[:4]);w=np.flatnonzero(ok)
    return i,len(g),n,y(d0),y(d0+n-1),str(np.datetime64(int(d0+n-1),'D')),float(np.isfinite(a[2]).mean())
if __name__=='__main__':
    shutil.rmtree(O,ignore_errors=True);os.makedirs(O)
    with ProcessPoolExecutor(4) as p: R=list(p.map(pack,D,chunksize=16))
    print(len(R),'files',round(sum(r[1] for r in R)/1e6,1),'MB; bytes a day',round(sum(r[1] for r in R)/sum(r[2] for r in R),2),'biggest',max(R,key=lambda r:r[1]))
    M={r[0]:[nice(r[0]),r[3],r[4]] for r in R};A={a[0]:a[7] for a in json.load(open(S+'/data/airports.json'))}
    for r in R:
        if r[0][:2]=='G-' and not M[r[0]][0]: M[r[0]][0]=''
    json.dump({'places':{k:[[i,km] for i,km in v] for k,v in Q.items()},'stations':M},open(S+'/data/past.json','w'),separators=(',',':'),ensure_ascii=False)
    print(os.path.getsize(S+'/data/past.json'));import random;random.seed(1);print([v for v in random.sample(list(M.values()),40)])
