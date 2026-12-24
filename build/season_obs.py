"""Monthly averages of temperature and rain at each long station of the Past tab, for three months of the year. usage: season_obs.py SITE FIRSTMONTH OUT.npz   FIRSTMONTH: 0 is January. Years 1981 to 2026 (blank where thin)."""
import sys,gzip,numpy as np,json,glob,os
from multiprocessing import Pool
S,F,OUT=sys.argv[1],int(sys.argv[2]),sys.argv[3]
def one(f):
    b=gzip.open(f).read();d0,n,pl=np.frombuffer(b,'<i4',3);B=np.frombuffer(b,np.uint8,offset=12);m=B[:n]
    P=lambda k:B[n*(1+2*k):n*(2+2*k)].astype('i8')+256*B[n*(2+2*k):n*(3+2*k)].astype('i8')
    u=P(0);hi=np.cumsum(np.where(u&1,-(u+1)//2,u//2));t=(hi-P(1)/4)/10;r=P(2)/10
    d=(np.datetime64('1970-01-01')+np.arange(d0,d0+n)).astype('datetime64[M]').astype(int);y=d//12+1970;mo=d%12
    T=np.full((46,3),np.nan);R=T.copy()
    for k in range(3):
        for a,bit,O,need in((t,1,T,18),(r,2,R,25)):
            q=(mo==F+k)&(m&bit>0)&(y>=1981);c=np.bincount(y[q]-1981,minlength=46);s=np.bincount(y[q]-1981,a[q],minlength=46);O[c>=need,k]=(s[c>=need]/c[c>=need])
    return os.path.basename(f)[:-3],T,R
if __name__=='__main__':
    with Pool(2) as p: X=p.map(one,sorted(glob.glob(S+'/data/past/*.gz')),chunksize=50)
    np.savez(OUT,id=[x[0] for x in X],T=np.stack([x[1] for x in X]),R=np.stack([x[2] for x in X]));print(len(X),np.isfinite(np.stack([x[1] for x in X])).mean())
