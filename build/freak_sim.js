// Yearly extremes this model makes in the climates of 1951-1980 and 1995-2024, for freak_score.py. usage: node freak_sim.js SITE KEYS.json OUT part parts YEARS
const fs=require('fs'),path=require('path'),[,,SITE,KEYS,O,I,P,Y]=process.argv,S=path.resolve(SITE)+'/data/',E=require(path.resolve(SITE,'engine.js')),F=require(path.resolve(SITE,'freak.js')),J=f=>JSON.parse(fs.readFileSync(f)),shape=J(S+'shape.json'),load=i=>(q=>q.buffer.slice(q.byteOffset,q.byteOffset+q.length))(fs.readFileSync(S+'days/'+i+'.bin')),W={};
J(KEYS).filter((_,i)=>i%P==I).forEach(k=>{const c=J(S+'air/'+k+'.json'),n=c.numbers,ids=[...new Set(n.near.flat().map(x=>x[0]))],p=E.prepare(E.gather(Object.fromEntries(ids.map(i=>[i,load(i)])),shape),n,null,c.trim);
 const cl=[[1951,1980],[1995,2024]].map(w=>F.climate(E,c,n,F.past(c,...w))),R=[[],[]];
 for(let b=0;b<Y/50;b++){const x=E.simulate(p,{year:2025,years:50,seed:900+b,climates:cl});x.climates.forEach((d,i)=>R[i].push(F.yearly(d,x.year,50)))}
 W[k]=R.map(r=>Object.fromEntries(Object.keys(r[0]).map(q=>[q,r.flatMap(v=>Array.from(v[q],x=>+x.toFixed(1)))])))});
fs.writeFileSync(O+'.'+I,JSON.stringify(W));
