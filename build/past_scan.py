import gzip,json,struct,pickle,numpy as np
from concurrent.futures import ProcessPoolExecutor
S='/home/user/weather-maker/data/';I=json.load(open(S+'past.json'));D=pickle.load(open('sel.pkl','rb'))
def dec(i):
    b=gzip.decompress(open(S+f'past/{i}.gz','rb').read());d0,n,p=struct.unpack('<iii',b[:12]);B=np.frombuffer(b,'u1',offset=12);m=B[:n];pl=lambda k:B[n*(1+2*k):n*(2+2*k)].astype(int)+256*B[n*(2+2*k):n*(3+2*k)].astype(int);z=lambda u:np.where(u&1,-(u+1)//2,u//2)
    h=np.cumsum(z(pl(0)));l=h-pl(1)//2;ok=(m&1)>0;e0,a=D[i];s=d0-e0;A=a[:,s:s+n];err=max(np.nanmax(abs(h[ok]/10-A[0][ok])),np.nanmax(abs(l[ok]/10-A[1][ok])));r=(m&2)>0;er=np.nanmax(abs(pl(2)[r]/10-A[2][r])) if r.any() else 0
    H=np.sort(h[ok]);L=np.sort(l[ok]);t=np.flatnonzero(ok);return i,err,er,H[-1]/10,(H[-1]-H[-4])/10,str(np.datetime64(int(d0+t[h[ok].argmax()]),'D')),L[0]/10,(L[3]-L[0])/10,str(np.datetime64(int(d0+t[l[ok].argmin()]),'D')),pl(2)[r].max()/10 if r.any() else 0
if __name__=='__main__':
    with ProcessPoolExecutor(4) as p: R=list(p.map(dec,I['stations'],chunksize=16))
    print(len(R),'max errors',max(r[1] for r in R),max(r[2] for r in R));n=lambda r:I['stations'][r[0]][0]
    print('hot jump',sum(r[4]>5 for r in R));[print(r[0],n(r),r[3:6]) for r in sorted(R,key=lambda r:-r[4])[:22]]
    print('hottest');[print(r[0],n(r),r[3:6]) for r in sorted(R,key=lambda r:-r[3])[:10]]
    print('cold jump',sum(r[7]>7 for r in R));[print(r[0],n(r),r[6:9]) for r in sorted(R,key=lambda r:-r[7])[:15]]
    print(all(i in I['stations'] for v in I['places'].values() for i,_ in v))
