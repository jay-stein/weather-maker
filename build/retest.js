// Engine steps of retest.py. usage: node retest.js SITE ROOT DIR near|wet|run part parts
const fs=require('fs'),path=require('path'),[,,SITE,ROOT,D,STEP,I,P]=process.argv,S=path.resolve(D)+'/data/',E=require(path.resolve(SITE,'engine.js')),J=f=>JSON.parse(fs.readFileSync(f)),raw=f=>{const b=fs.readFileSync(f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)},K=J(D+'/keys.json').filter((_,i)=>i%P==I),shape=J(S+'shape.json'),L=path.resolve(ROOT,'build/lib300')+'/',bin={},load=i=>bin[i]||(bin[i]=raw(S+'days/'+i+'.bin')),f3=v=>v.map(x=>+x.toFixed(3));
const lib=STEP=='near'&&E.openLibrary(J(L+'library.json'),raw(L+'library.bin'),J(L+'sources.json'),raw(L+'weather.bin')),of=n=>E.gather(Object.fromEntries([...new Set(n.near.flat().map(x=>x[0]))].map(i=>[i,load(i)])),shape);
for(const k of K){const f=S+'air/'+k+'.json',c=J(f),n=c.numbers;
 if(STEP=='near'){const m=Object.assign({},n);delete m.rain;const r=E.prepare(lib,m,k,{max:new Array(12).fill(0),min:new Array(12).fill(0)});n.near=r.plans.map(p=>p.near.map(x=>[x.key+'-'+(x.month+1),+x.share.toFixed(3)]));delete n.sudden;c.trim={max:new Array(12).fill(0),min:new Array(12).fill(0)}}
 if(STEP=='wet'){const s=J(D+'/run/sudden.json')[k];if(s){n.sudden=s.sudden;n.shape=s.shape}const z=E.prepare(of(n),n,null,null,30);c.trim={max:f3(z.trimMax),min:f3(z.trimMin),wet:z.wet}}
 if(STEP=='run'){const R=E.prepare(of(n),n,'x',c.trim),b=S+'wind/'+k+'.bin';if(fs.existsSync(b))R.turns=new Uint8Array(fs.readFileSync(b));const s=E.simulate(R,{year:2001,years:28,seed:41}),O=path.resolve(D)+'/out/'+k;
  for(const q of['values','rain','wind','gust','thunder','direction','humidity'])if(s[q])fs.writeFileSync(O+'.'+q,Buffer.from(Float32Array.from(s[q]).buffer));continue}
 fs.writeFileSync(f,JSON.stringify(c))}
