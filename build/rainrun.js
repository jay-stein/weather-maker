// Yearly wettest day, rain and wet days in long runs. usage: ENGINE=file node rainrun.js SITE KEYS.json YEARS OUT part parts [warming]
const fs=require('fs'),path=require('path'),[,,SITE,KF,Y,O,I,P,G]=process.argv,S=path.resolve(SITE)+'/data/',E=require(process.env.ENGINE||path.resolve(SITE,'engine.js')),J=f=>JSON.parse(fs.readFileSync(f)),shape=J(S+'shape.json'),W={};
J(KF).filter((_,i)=>i%P==I).forEach(k=>{const f=[S+'air/'+k+'.json',S+'city/'+k+'.json'].find(fs.existsSync),c=J(f),n=c.numbers,ids=[...new Set(n.near.flat().map(x=>x[0]))],lib=E.gather(Object.fromEntries(ids.map(i=>{const q=fs.readFileSync(S+'days/'+i+'.bin');return [i,q.buffer.slice(q.byteOffset,q.byteOffset+q.length)]})),shape);
 const r=E.simulate(E.prepare(lib,n,'x',c.trim),Object.assign({year:2001,years:+Y,seed:9},G?E.changes(c,n,+G):{})),top=new Array(+Y).fill(0);let mm=0,wet=0,half=0;
 for(let d=0;d<r.days;d++){let q=0;for(let h=d*48;h<d*48+48;h++){q+=r.rain[h];if(r.rain[h]>half)half=r.rain[h]}const y=new Date(Date.UTC(2001,0,1)+d*864e5).getUTCFullYear()-2001;mm+=q;wet+=q>=1;if(q>top[y])top[y]=q}
 W[k]={top:top.map(v=>+v.toFixed(1)),mm:mm/Y,wet:wet/Y,half}});fs.writeFileSync(O+'.'+I,JSON.stringify(W));
