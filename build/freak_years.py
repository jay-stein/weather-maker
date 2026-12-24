"""Each real year's most extreme run of 1 to 7 hot days, cold nights and wet days, from long GHCN-Daily records near every place. usage: freak_years.py ROOT OUT.pkl"""
import sys;exec(open(sys.argv[1]+'/code/freak_real.py').read().split("L=json.load")[0].replace('S,O=sys.argv[1:4]','O=sys.argv[1:3]').replace('R,O=sys.argv','R,O=sys.argv'));S=None
RUNS=(1,2,3,4,5,7);T=pd.date_range('1950-01-01','2025-12-31');YR=T.year.to_numpy();exec('def get(j):'+open(R+'/code/freak_real.py').read().split('def get(j):')[1].split("if __name__")[0])
def one(i):
    try: _,x=get((i,i))
    except Exception: return i,None
    if x is None: return i,None
    d=pd.DataFrame(x,columns=['hi','lo','rain']);o={}
    for n,c,need in(('hot','hi',345),('cold','lo',345),('wet','rain',350)):
        ok=(d[c].notna().groupby(YR).sum()>=need).to_numpy()
        if ok.sum()<25: continue
        for r in RUNS:
            q=d[c].rolling(r);g=(q.min() if n=='hot' else q.max() if n=='cold' else q.sum()).groupby(YR);v=(g.min() if n=='cold' else g.max()).to_numpy('float32');v[~ok]=np.nan;o[n+str(r)]=v
    return i,o
if __name__=='__main__':
    a=json.load(open(R+'/air/long.json'));w=json.load(open(R+'/air/longrain.json'));G=pd.read_csv(R+'/code/ghcn.csv').set_index('key').id
    K=sorted({v[0] for v in a.values()}|{v[0] for v in w.values()}|{g for g in G if isinstance(g,str) and len(g)==11});print(len(K),'records',flush=True)
    with ProcessPoolExecutor(8) as p: out={i:o for i,o in p.map(one,K,chunksize=8) if o}
    pickle.dump(out,open(O,'wb'));print(len(out),'kept',sum('hot1' in o for o in out.values()),'hot',sum('wet1' in o for o in out.values()),'wet')
