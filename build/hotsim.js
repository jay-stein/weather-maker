// Daily highs and lows from 40-year runs of the main cities: records period, then 2080-99 on two emissions paths, as the page makes them. usage: node hotsim.js SITE OUT part parts [emissions path ...]
const fs=require('fs'),path=require('path'),[,,SITE,OUT,I,P,...PATHS]=process.argv,S=path.resolve(SITE)+'/data/',E=require(path.resolve(SITE,'engine.js')),J=f=>JSON.parse(fs.readFileSync(f)),shape=J(S+'shape.json'),G=J(S+'gmst.json');
const avg=(p,a,z)=>{let s=0;for(let y=a;y<=z;y++)s+=G[p].best[y-2000];return s/(z-a+1)};
fs.readdirSync(S+'city').filter((_,i)=>i%P==I).forEach(f=>{const c=J(S+'city/'+f),k=f.slice(0,-5),ids=[...new Set(c.numbers.near.flat().map(x=>x[0]))],lib=E.gather(Object.fromEntries(ids.map(i=>{const q=fs.readFileSync(S+'days/'+i+'.bin');return [i,q.buffer.slice(q.byteOffset,q.byteOffset+q.length)]})),shape);
 const r=E.prepare(lib,c.numbers,null,c.trim);
 for(const p of ["now",...(PATHS[0]=="now"?[]:PATHS.length?PATHS:["ssp245","ssp585"])]){const g=p=='now'?0:avg(p,2080,2099)-avg(p,c.period[0],c.period[1]);
  const s=E.simulate(r,Object.assign({year:2001,years:40,seed:+(process.env.SEED||1)},g?E.changes(c,c.numbers,g):{})).values,n=s.length/48,o=new Float32Array(2*n);
  for(let d=0;d<n;d++){let a=-99,b=99;for(let h=d*48;h<d*48+48;h++){if(s[h]>a)a=s[h];if(s[h]<b)b=s[h]}o[d]=a;o[n+d]=b}
  fs.writeFileSync(`${OUT}/${k}.${p}.f32`,Buffer.from(o.buffer));if(p!='now')fs.writeFileSync(`${OUT}/${k}.${p}.g`,String(g))}});
