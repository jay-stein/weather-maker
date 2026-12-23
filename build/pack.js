// Choose the real months each place borrows, do its practice run once, and write one small file per place and per borrowed month.
// usage: node pack.js ROOT SITE place part parts   (cities also get a 60-year run in ROOT/build/sim)   |   node pack.js ROOT SITE days
const fs=require('fs'),[,,ROOT,SITE,WHAT,I,P]=process.argv,path=require('path'),B=path.resolve(ROOT,'build')+'/',S=path.resolve(SITE)+'/data/',E=require(path.resolve(SITE,'engine.js'));
const J=f=>JSON.parse(fs.readFileSync(f)),raw=f=>{const b=fs.readFileSync(f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)},f3=v=>v.map(x=>+x.toFixed(3)),L=B+'lib300/',where=J(L+'where.json');
const lib=E.openLibrary(J(L+'library.json'),raw(L+'library.bin'),J(L+'sources.json'),raw(L+'weather.bin'));lib.shape=J(S+'shape.json');
if(WHAT==='days'){
  const used=new Set();for(const d of ['city','air'])for(const f of fs.readdirSync(S+d))for(const m of J(S+d+'/'+f).numbers.near)for(const [id] of m)used.add(id);
  fs.rmSync(S+'days',{recursive:true,force:true});fs.mkdirSync(S+'days');let size=0;
  for(const id of used){const s=lib.byId[id],n=s.rows.length,take=(a,k)=>{const o=Buffer.alloc(n*k);s.rows.forEach((r,i)=>Buffer.from(a.buffer,a.byteOffset+r*k,k).copy(o,i*k));return o};
    const b=Buffer.concat([Buffer.from(Float32Array.from([...s.profile,...s.scale]).buffer),take(lib.state,6),take(lib.z,48),take(lib.w,34)]);size+=b.length;fs.writeFileSync(S+'days/'+id+'.bin',b)}
  console.log(used.size,'months of',lib.months.length,(size/1e6).toFixed(1),'MB');process.exit()}
const shapes=J(ROOT+'/air/shapes.json'),airs=J(B+'air_sets.json'),spots=Object.fromEntries(J(S+'airports.json').map(a=>[a[0],[a[4],a[5]]])),bad=[];
const far=([a,b],[c,d])=>Math.hypot((a-c)*111,(((b-d+540)%360)-180)*111*Math.cos(a*Math.PI/180));
const jobs=[...fs.readdirSync(S+'city').map(f=>['city',f.slice(0,-5)]),...Object.keys(airs).filter(k=>spots[k]).map(k=>['air',k])].filter((_,i)=>i%P==I);fs.mkdirSync(S+'air',{recursive:true});fs.mkdirSync(B+'sim',{recursive:true});
for(const [kind,k] of jobs){
  const o=kind==='city'?J(S+'city/'+k+'.json'):airs[k],n=o.numbers,at=kind==='city'?[o.lat,o.lon]:spots[k],near=new Set(Object.keys(where).filter(s=>far(at,where[s])<40));   // a place never borrows its own days
  delete n.near;n.shape=shapes[k]&&shapes[k].all||undefined;if(!n.shape)bad.push([k,'no shape']);
  n.near=Array.from({length:12},(_,m)=>{const q=E.search(lib,n,m,s=>near.has(s.key));return q.near.map((x,i)=>[x.s.key+'-'+(x.s.m+1),+(q.w[i]/q.total).toFixed(3)])});
  const r=E.prepare(lib,n,null,null,30);o.trim={max:f3(r.trimMax),min:f3(r.trimMin),wet:r.wet};const Y=kind==='city'?60:5,s=E.simulate(r,{year:2001,years:Y,seed:kind==='city'?1:3});
  if(kind==='city'){fs.writeFileSync(`${B}sim/${k}.f32`,Buffer.from(s.values.buffer));fs.writeFileSync(`${B}sim/${k}.wx`,Buffer.concat(['humidity','rain','wind','solar','cloud'].map(q=>Buffer.from(s[q].buffer))))}
  const z=o.wind.real.length,h=new Array(z).fill(0);let mm=0,no=0;
  for(let i=0;i<s.wind.length;i++){const v=s.wind[i]/.5144,b=v<1.5?0:Math.floor((v-1.5)/2)+1;if(b<z)h[b]++;mm+=s.rain[i];if(!isFinite(s.values[i]+s.wind[i]+s.rain[i]+s.humidity[i]+s.solar[i]))no++}
  o.wind.made=h.map(v=>+(v/s.wind.length).toFixed(4));if(no)bad.push([k,no]);const want=n.rain.reduce((a,b)=>a+b);if(Math.abs(mm/Y-want)>60&&(mm/Y>want*1.5||mm/Y<want*.6))bad.push([k,'rain',Math.round(mm/Y),Math.round(want)]);
  fs.writeFileSync(`${S}${kind}/${k}.json`,JSON.stringify(o))}
console.log(JSON.stringify(bad));
