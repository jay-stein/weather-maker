import json,numpy as np,pandas as pd
S='/home/user/weather-maker'
P=[(c['key'],c['name'],c['country'],c['lat'],c['lon'],None) for c in json.load(open(S+'/data/cities.json'))['cities']]+[(a[0],a[1],a[3],a[4],a[5],a[6]) for a in json.load(open(S+'/data/airports.json'))]
st={}
for l in open('/tmp/st.txt',encoding='utf8'): st[l[:11]]=(float(l[12:20]),float(l[21:30]),float(l[31:37]),l[41:71].strip())
inv={}
for l in open('/tmp/inv.txt'):
    i,la,lo,e,a,b=l.split()
    if e in('TMAX','TMIN','PRCP'): inv.setdefault(i,{})[e]=(int(a),int(b))
ids=[i for i in inv if 'TMAX' in inv[i] and 'TMIN' in inv[i] and i in st]
La=np.radians([st[i][0] for i in ids]);Lo=np.radians([st[i][1] for i in ids]);out={}
for k,n,c,la,lo,el in P:
    a,b=np.radians([la,lo]);d=6371*2*np.arcsin(np.sqrt(np.clip(np.sin((La-a)/2)**2+np.cos(a)*np.cos(La)*np.sin((Lo-b)/2)**2,0,1)))
    out[k]=[(ids[j],round(float(d[j]),1),max(inv[ids[j]]['TMAX'][0],inv[ids[j]]['TMIN'][0]),min(inv[ids[j]]['TMAX'][1],inv[ids[j]]['TMIN'][1])) for j in np.argsort(d) if d[j]<40]
json.dump(out,open('cand.json','w'))
for km in(15,25,40):
    f=[min([x[2] for x in v if x[1]<km],default=9999) for v in out.values()];l=[max([x[3] for x in v if x[1]<km],default=0) for v in out.values()];f=np.array(f);l=np.array(l)
    print(km,'any',(f<9999).sum(),{y:int((f<=y).sum()) for y in(1900,1930,1945,1950,1960,1973,1990)},'to 2025+',(l>=2025).sum())
none=[(p[1],p[2]) for p in P if not out[p[0]]];print(pd.Series([c for _,c in none]).value_counts().head(40).to_dict());print([n for p in P[:190] if not out[p[0]] for n in [p[1]]])
print([(p[1],min(x[2] for x in out[p[0]]),max(x[3] for x in out[p[0]])) for p in P[:190] if out[p[0]]])
