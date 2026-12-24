"""Hidden-year test of the odds: curves fitted on odd years, judged on even years, and the other way round. usage: freak_test.py ROOT SITE years.pkl"""
import sys;sys.argv=[*sys.argv[:4],'none'];exec(open(sys.argv[1]+'/code/freak_bake.py').read().split("if __name__")[0])
N=np.array([2,5,10,20,50,100]);P=1-1/N;odd=Y%2==1;box=lambda k:(int(AI[k][0]//4),int(AI[k][1]//4))
def q(m,s,k): a=s*k/((1-2**-k)*gamma(1+k));return m-a*(1-gamma(1+k))/k+a*(1-(-np.log(P))**k)/k
print('real count / claimed count for 1 in',N.tolist(),'each 4 degree box counts once')
for e in KIND:
    for r in(1,3,7):
        ev=e+str(r);T={n:[0,0] for n in('all','1951-80','1995+')};pl=0
        for h in(odd,~odd):
            SL={z:slopes(z,h) for z in('hot','cold')};c,k0=curves(ev,SL,h,22);seen=set();B=[k for k in c if (lambda i:not(i in seen or seen.add(i)))((W if e=='wet' else L)[k][0])];cb=Counter(map(box,B));pl=len(B)
            for k in B:
                x=adjusted(k,ev,SL);z=q(c[k][0],c[k][1],k0);ok=~h&np.isfinite(x);w=1/cb[box(k)]
                for n,s in(('all',ok),('1951-80',ok&(Y>=1951)&(Y<=1980)),('1995+',ok&(Y>=1995))): T[n][0]=T[n][0]+w*(x[s][:,None]>z).sum(0);T[n][1]=T[n][1]+w*s.sum()/N
        print(ev,'records',pl,'|',' | '.join(f"{n} "+' '.join(f'{v:.2f}' for v in T[n][0]/T[n][1]) for n in('all','1951-80','1995+')))
