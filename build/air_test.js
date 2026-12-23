// Simulate temperature from a file of climate profiles and summarise it. usage: node air_test.js SETS.json OUT YEARS part parts
const fs=require('fs'),path=require('path'),R=path.resolve(__dirname,'../site/data')+'/',E=require(path.resolve(__dirname,'../site/engine.js')),[,,F,O,Y,I,P]=process.argv;
const ub=f=>{const b=Buffer.from(JSON.parse(fs.readFileSync(R+f)).base64,'base64');return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
const LD=process.env.LIB,raw=f=>{const b=fs.readFileSync(LD+'/'+f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)},J=f=>JSON.parse(fs.readFileSync(f)),lib=LD?E.openLibrary(J(LD+'/library.json'),raw('library.bin'),J(LD+'/sources.json'),raw('weather.bin')):E.openLibrary(J(R+'library.json'),ub('patterns.json'),J(R+'cities.json').library,ub('weather.json')),S=JSON.parse(fs.readFileSync(F)),W={};
Object.keys(S).filter((_,i)=>i%P==I).forEach(k=>{
  const n=Object.assign({},S[k]);delete n.rain;const r=E.simulate(E.prepare(lib,n,k,null,15),{year:2001,years:+Y,seed:11}),hi=[],lo=[],p=Array.from({length:12},()=>new Array(48).fill(0)),c=new Array(12).fill(0);
  for(let d=0;d<r.days;d++){const v=r.values.subarray(d*48,d*48+48),m=new Date(Date.UTC(2001,0,1)+d*864e5).getUTCMonth();hi.push(+Math.max(...v).toFixed(1));lo.push(+Math.min(...v).toFixed(1));c[m]++;for(let h=0;h<48;h++)p[m][h]+=v[h]}
  W[k]=[hi,lo,p.map((q,m)=>q.map(v=>+(v/c[m]).toFixed(2)))]});
fs.writeFileSync(O+'.'+I,JSON.stringify(W));
