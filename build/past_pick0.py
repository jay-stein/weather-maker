"""First pick of stations to read for each place."""
import json,math,pandas as pd
S='/home/user/weather-maker';C=json.load(open('cand.json'))
H=pd.read_csv('/tmp/isd.csv',dtype=str);H=H[H.ICAO.notna()];el={}
for i,e in zip(H.ICAO,H['ELEV(M)']):
    try: el[i]=float(e)
    except: pass
st={l[:11]:float(l[31:37]) for l in open('/tmp/st.txt',encoding='utf8')}
for c in json.load(open(S+'/data/cities.json'))['cities']:
    v=C[c['key']];e=[st[x[0]] for x in v if x[1]<4 and st[x[0]]>-900]
    if e: el[c['key']]=e[0]
out={};use=set()
for k,v in C.items():
    e=el.get(k);v=[x for x in v if x[3]-x[2]>=3 and (e is None or e<-900 or st[x[0]]<-900 or abs(st[x[0]]-e)<=150)]
    have=set();got=[];pool=list(v);w=lambda x:math.exp(-x[1]/18)
    while pool and len(got)<5:
        g,x=max(((len(set(range(max(1850,x[2]),x[3]+1))-have)*w(x),x) for x in pool),key=lambda t:t[0])
        if len(set(range(max(1850,x[2]),x[3]+1))-have)<4: break
        got.append(x);pool.remove(x);have|=set(range(x[2],x[3]+1))
    for x in sorted(pool,key=lambda x:-(x[3]-x[2])*w(x))[:3]: got.append(x)
    if got: out[k]=got;use|={x[0] for x in got}
json.dump(out,open('pick0.json','w'));json.dump(el,open('elev.json','w'));json.dump(sorted(use),open('use.json','w'));print(len(out),len(use))
