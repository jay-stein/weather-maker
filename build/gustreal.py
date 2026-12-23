"""Recorded strongest wind and gust of each day, squeezed to the same levels as gustrun.js. usage: gustreal.py ROOT OUT.json"""
import sys;GO=sys.argv[2];sys.argv=['x',sys.argv[1],'/tmp/wb0','1'];exec(open('code/windbank.py').read().split("if __name__")[0])
def lv(x,y):
    if len(x)<1500: return None
    p=[np.nanmax(x[y==i]) for i in np.unique(y) if (y==i).sum()>290];q=np.nanquantile(x,[.5,.9,.98,.9973]);return np.round(np.r_[q,np.median(p) if len(p)>=4 else q[3]],2).tolist()
def one(k):
    try:
        d=load(k);o=d['seen'].mean(1)>.45;g=np.nanmax(np.fmax(d['gust'],d['wind']),1);v=np.nanmax(d['wind'],1);f=np.isfinite(v)&o
        return k,{a:dict(g=lv(g[q],YY[q]),v=lv(v[q],YY[q])) for a,q in(('all',f),('odd',f&(YY%2==1)),('even',f&(YY%2==0)))}
    except Exception as e: return k,None
if __name__=='__main__':
    K=sorted(f[:-4] for f in os.listdir(R+'/air/w'))
    with ProcessPoolExecutor(4) as p: json.dump({k:v for k,v in p.map(one,K,chunksize=16) if v},open(GO,'w'))
