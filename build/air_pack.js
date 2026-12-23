// The practice run for each airport, a short check, and one small file each. usage: node air_pack.js ROOT part parts
const fs=require('fs'),[,,ROOT,I,P]=process.argv,R=ROOT+'/site/data/',E=require(require('path').resolve(ROOT,'site/engine.js'));
const ub=f=>{const b=Buffer.from(JSON.parse(fs.readFileSync(R+f)).base64,'base64');return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
const D=JSON.parse(fs.readFileSync(R+'cities.json')),lib=E.openLibrary(JSON.parse(fs.readFileSync(R+'library.json')),ub('patterns.json'),D.library,ub('weather.json')),S=JSON.parse(fs.readFileSync(ROOT+'/build/air_sets.json')),f=v=>v.map(x=>+x.toFixed(3));fs.mkdirSync(R+'air',{recursive:true});const bad=[];
Object.keys(S).filter((_,i)=>i%P==I).forEach(k=>{
  const o=S[k],r=E.prepare(lib,o.numbers,k,null,30);o.trim={max:f(r.trimMax),min:f(r.trimMin),wet:r.wet};
  const s=E.simulate(r,{year:2001,years:5,seed:3}),n=o.wind.real.length,h=new Array(n).fill(0);let mm=0,no=0;
  for(let i=0;i<s.wind.length;i++){const v=s.wind[i]/.5144,b=v<1.5?0:Math.floor((v-1.5)/2)+1;if(b<n)h[b]++;mm+=s.rain[i];if(!isFinite(s.values[i]+s.wind[i]+s.rain[i]+s.humidity[i]+s.solar[i]))no++}
  o.wind.made=h.map(v=>+(v/s.wind.length).toFixed(4));if(no)bad.push([k,no]);const want=o.numbers.rain.reduce((a,b)=>a+b);if(Math.abs(mm/5-want)>60&&(mm/5>want*1.5||mm/5<want*.6))bad.push([k,'rain',Math.round(mm/5),Math.round(want)]);
  fs.writeFileSync(R+'air/'+k+'.json',JSON.stringify(o))});
console.log(JSON.stringify(bad));
