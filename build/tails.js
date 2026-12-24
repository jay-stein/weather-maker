// Long runs of every place, without any tail correction: the yearly hottest day and coldest night, and the marks for the hottest and coldest 5%. usage: node tails.js ROOT SITE YEARS OUT part parts [bent]
const fs=require('fs'),path=require('path'),[,,ROOT,SITE,Y,O,I,P,BENT]=process.argv,S=path.resolve(SITE)+'/data/',L=path.resolve(ROOT,'build/lib300')+'/',E=require(path.resolve(SITE,'engine.js'));
const J=f=>JSON.parse(fs.readFileSync(f)),raw=f=>{const b=fs.readFileSync(f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)},lib=E.openLibrary(J(L+'library.json'),raw(L+'library.bin'),J(L+'sources.json'),raw(L+'weather.bin'));lib.shape=J(S+'shape.json');const W={};
[...fs.readdirSync(S+'city').map(f=>'city/'+f),...(process.env.ONLY=='city'?[]:fs.readdirSync(S+'air').map(f=>'air/'+f))].filter((_,i)=>i%P==I).forEach(f=>{
  const o=J(S+f),n=o.numbers;if(!n.near)return;if(!BENT)delete n.tail;const r=E.simulate(Object.assign(E.prepare(lib,n,null,o.trim),{wet:null}),{year:2001,years:+Y,seed:BENT?77:5}),top=[],low=[],hi=[],lo=[];
  for(let d=0;d<r.days;d++){let a=-99,b=99;for(let h=d*48;h<d*48+48;h++){const v=r.values[h];if(v>a)a=v;if(v<b)b=v}hi.push(a);lo.push(-b);const y=new Date(Date.UTC(2001,0,1)+d*864e5).getUTCFullYear()-2001;top[y]=Math.max(top[y]??-99,a);low[y]=Math.max(low[y]??-99,-b)}
  const q=v=>v.sort((a,b)=>a-b)[Math.floor(.95*(v.length-1))],R=v=>v.map(x=>+x.toFixed(2));W[f.slice(0,-5)]={hot:[+q(hi).toFixed(2),R(top)],cold:[+q(lo).toFixed(2),R(low)]}});
fs.writeFileSync(O+'.'+I,JSON.stringify(W));
