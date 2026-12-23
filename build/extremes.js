// Every city at extreme settings: are all numbers finite and plausible? usage: node extremes.js ROOT
const fs=require('fs'),path=require('path'),R=path.resolve(process.argv[2]),E=require(R+'/site/engine.js'),j=f=>JSON.parse(fs.readFileSync(R+'/'+f)),b=f=>{const x=fs.readFileSync(R+'/build/'+f);return x.buffer.slice(x.byteOffset,x.byteOffset+x.length)};
const N=j('build/numbers.json'),L=E.openLibrary(j('build/library.json'),b('library.bin'),N,b('weather.bin')),I=j('site/data/cities.json').cities;let bad=0,top={};
const OK={values:[-80,75],humidity:[0,100],rain:[0,400],wind:[0,70],solar:[0,1150],cloud:[0,1]};
for(const c of I){const P=j('site/data/city/'+c.key+'.json'),r=E.prepare(L,P.numbers,c.key,P.trim);
 for(const [g,d,y] of [[0,{},{}],[8,{warm:10,rain:2,swings:1.6,seasons:1.6,wind:2,humid:1.5},{nino:2.5,iod:2.5,nao:2.5}],[0,{warm:-10,rain:.2,swings:.5,seasons:.4,sun:.25,wind:.4,humid:-1.5},{nino:-2.5,iod:-2.5,nao:-2.5}]]){
  const o=E.simulate(r,Object.assign({year:2025,years:1,seed:4},E.changes(P,P.numbers,g,d,y)));for(const k in OK){let lo=1e9,hi=-1e9,nan=0;for(const v of o[k]){if(!isFinite(v))nan++;if(v<lo)lo=v;if(v>hi)hi=v}if(nan||lo<OK[k][0]-1e-6||hi>OK[k][1]+1e-6){bad++;console.log(c.key,k,nan,lo.toFixed(1),hi.toFixed(1),JSON.stringify(d).slice(0,30))}}}}
console.log(I.length,'cities, out of range:',bad);
