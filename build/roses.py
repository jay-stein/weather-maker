"""How often the wind really comes from each direction: 4 seasons (December to February first), 8 three-hour blocks, 36 directions of 10 degrees, from reports of more than 1.5 m/s.
usage: roses.py ROOT OUT [odd]   OUT: pickle key -> float32 (4,8,36), shares. ONLY="KEY KEY" limits the places. turnmap.js reads OUT.bin and OUT.json, the same numbers"""
import sys,os,json;ROOT_,OUT_=sys.argv[1:3];ODD_=len(sys.argv)>3;sys.argv=[sys.argv[0],ROOT_,'/tmp/rosetmp','1'];exec(open(ROOT_+'/code/windbank.py').read().split("if __name__")[0])
def rose(k):
    try:
        d=load(k);D=d['dir'].astype(float).reshape(-1,8,6);W=d['wind'].reshape(-1,8,6);sh=int(round((d['j']['numbers']['noon']-12)*2));back=lambda v:np.roll(v.reshape(-1),sh).reshape(-1,8,6);D,W=back(D),back(W)
        ok=(D<36)&(W>1.5);q=(YY%2==1) if ODD_ else np.ones(5479,bool);se=((MM+1)%12)//3;o=np.zeros((4,8,36))
        for a in range(4):
            for b in range(8): i=(se==a)&q;c=D[i][:,b][ok[i][:,b]].astype(int);h=np.bincount(c,minlength=36)[:36].astype(float);o[a,b]=(h+np.roll(h,-1))/2      # a report of 10 covers 5 to 15, so half goes to each bin beside it
        # months without enough reports lean on the rest of the year at the same hour
        n=o.sum(2,keepdims=True);year=o.sum(0,keepdims=True)
        if year.sum(2).min()<200: return k,None
        o=o+120*year/year.sum(2,keepdims=True);return k,(o/o.sum(2,keepdims=True)).astype('<f4')
    except Exception as e: return k,None
if __name__=='__main__':
    KS=os.environ['ONLY'].split() if os.environ.get('ONLY') else sorted(f[:-4] for f in os.listdir(R+'/air/w') if not f.endswith('.tmp.npz'))
    with ProcessPoolExecutor(4) as p: Z={k:v for k,v in p.map(rose,KS,chunksize=8) if v is not None}
    K=sorted(Z);open(OUT_+'.bin','wb').write(b''.join(Z[k].tobytes() for k in K));json.dump(K,open(OUT_+'.json','w'));print(len(K),'of',len(KS),'places')
