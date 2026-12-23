"""Does the correction help? Targets from odd years of the long records, judged on the hidden even years. usage: tailtest.py ROOT SITE RUNS"""
import sys,json;exec(open(sys.argv[1]+'/code/tailfit.py').read().split("if __name__")[0]);Z=json.load(open(R+'/build/tailtest.json'));K=[k for k in M if Z['real'][k]['hot'][0][1] is not None]
def bend(top,c): u,a,b,fa,fb=c;e=np.maximum(np.array(top)-u,0);f=np.where(e<a,1+(fa-1)*e/a,fa+(fb-fa)*np.clip((e-a)/(b-a),0,1));return e*f
D=json.load(open(SITE+'/data/airports.json'));US={a[0] for a in D if a[3]=='United States'}
for q in('hot','cold'):
    for who,L in(('all',K),('outside the US',[k for k in K if k not in US])):
        L=[k for k in L if Z['real'][k][q][0][1] is not None];res={}
        for way in('as now','own record + pool','pool only'):
            r=[]
            for k in L:
                if way=='as now': e=np.array(M[k][q][1])-M[k][q][0]
                else: T={k:{q2:[v[0 if way[0]=='o' else 1] for v in Z['half'][k][q2]] for q2 in('hot','cold')}};e=bend(M[k][q][1],fit(k)[q])
                g=gev(e);r.append([e.mean(),level(g,20),level(g,50)])
            res[way]=np.array(r)
        E=np.array([[v[1] for v in Z['real'][k][q]] for k in L],float);O=np.array([[v[0] for v in Z['real'][k][q]] for k in L],float);print(q,who,len(L),'places; yearly extreme, 1 in 20, 1 in 50. bias | miss')
        for w,v in list(res.items())+[('real odd years',O)]: print('   ',w.ljust(18),(v-E).mean(0).round(2),np.abs(v-E).mean(0).round(2))
