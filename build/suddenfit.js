// Teach each place how suddenly its weather cools: 36 leanings (numbers.sudden), 12 each towards days with a sharp fall, towards afternoons much cooler than yesterday's, and towards days with a sharp rise.
// Simulates, compares with the levels in suddenreal.py, nudges, and repeats. usage: node suddenfit.js SITE REAL.json all|odd KEYS.json OUT part parts [ROUNDS]
// PRESET=file.json skips the fitting for places it names, and only does their practice run.
// SHAPES=file.json and BASIS=file.json (from dayshape.py) also replace each place's usual day.
// With odd, airports also use their odd-year profile (air/n), so that even years stay unseen.
const fs=require('fs'),path=require('path'),[,,SITE,RF,WHICH,KF,O,I,P,N]=process.argv,S=path.resolve(SITE)+'/data/',E=require(process.env.ENGINE||path.resolve(SITE,'engine.js')),J=f=>JSON.parse(String(fs.readFileSync(f)).replace(/NaN/g,'null')),shape=J(process.env.BASIS||S+'shape.json'),REAL=J(RF),W={},cache=new Map(),rounds=+N||5,YEARS=16;let done=0;const SHAPES=process.env.SHAPES?J(process.env.SHAPES):null,PRE=process.env.PRESET?J(process.env.PRESET):null;
const day=i=>{if(!cache.has(i)){const q=fs.readFileSync(S+'days/'+i+'.bin');cache.set(i,q.buffer.slice(q.byteOffset,q.byteOffset+q.length))}return cache.get(i)};
const MON=[];for(let y=0;y<YEARS;y++)for(let d=0;d<(y%4==3?366:365);d++)MON.push(new Date(Date.UTC(2001+y,0,1+d)).getUTCMonth());
const PART=[.5,.3,.2],GAIN=[1,.5,1],CAP=2;
function made(v,days,target){                       // how often the model passes the recorded levels, against how often the records do; 12 months for each of the three kinds
  const hit=[0,1,2].map(()=>Array.from({length:12},()=>[0,0,0])),n=new Array(12).fill(0);let before=NaN;
  for(let d=0;d<days;d++){let top=-99,f=-9,w=-9;for(let h=d*48;h<d*48+48;h++){if(v[h]>top)top=v[h];if(h>=d*48+15&&v[h-3]-v[h]>f)f=v[h-3]-v[h];if(h>2&&v[h]-v[h-3]>w)w=v[h]-v[h-3]}
    const g=before-top;before=top;for(const m of[(MON[d]+11)%12,MON[d],(MON[d]+1)%12]){n[m]++;for(let l=0;l<3;l++){if(f>=target[0][m][0][l]-.01)hit[0][m][l]++;if(g>=target[1][m][0][l]-.01)hit[1][m][l]++;if(w>=target[2][m][0][l]-.01)hit[2][m][l]++}}}
  return hit.map((H,q)=>H.map((c,m)=>PART.reduce((s,p,l)=>s+p*(c[l]+.5)/(target[q][m][1][l]*n[m]+.5),0)))}
J(KF).filter((_,i)=>i%P==I).forEach(k=>{const T=REAL[k]&&REAL[k][WHICH];if(!(PRE&&PRE[k])&&(!T||!T[0]||!T[1]))return;
 const c=J([S+'air/'+k+'.json',S+'city/'+k+'.json'].find(fs.existsSync)),n=c.numbers;if(WHICH==='odd')delete n.sudden;if(WHICH==='odd'&&fs.existsSync('air/n/'+k+'.json')){const o=J('air/n/'+k+'.json').odd;for(const q of['max','min','sdmax','sdmin','skmax','skmin','lag','drop'])n[q]=o[q]}
 const NEW=SHAPES&&SHAPES[k]&&SHAPES[k][WHICH];if(NEW)n.shape=NEW;const rain=n.rain;delete n.rain;const ids=[...new Set(n.near.flat().map(x=>x[0]))],lib=E.gather(Object.fromEntries(ids.map(i=>[i,day(i)])),shape),r=E.prepare(lib,n,null,{max:c.trim.max,min:c.trim.min,wet:null});
 const warm=n.sudden&&WHICH==='all';n.sudden=[0,1,2].map(q=>warm&&n.sudden[q]||new Array(12).fill(0));const log=[],keep=[0,1,2].map(()=>new Array(12).fill(0));let used=0;
 const preset=PRE&&PRE[k];for(let t=0;t<(preset?0:rounds);t++){const s=E.simulate(r,{year:2001,years:YEARS,seed:100+t}),L=made(s.values,s.days,T);log.push(L.map(x=>+(x.reduce((a,b)=>a+b)/12).toFixed(3)));
  n.sudden=n.sudden.map((v,q)=>v.map((a,m)=>Math.max(-CAP,Math.min(CAP,a-(t||warm?.6:.9)*Math.log(L[q][m])/GAIN[q]))));if(t>=rounds-2){used++;keep.forEach((v,q)=>v.forEach((_,m)=>v[m]+=n.sudden[q][m]))}}
 n.sudden=preset||keep.map(v=>v.map(a=>+(a/used).toFixed(2)));if(WHICH==='all')n.rain=rain;const z=E.prepare(lib,n,null,null,WHICH==='all'?30:20),f=v=>v.map(x=>+x.toFixed(3));W[k]={sudden:n.sudden,shape:n.shape,trim:Object.assign({max:f(z.trimMax),min:f(z.trimMin)},z.wet?{wet:z.wet}:{}),log};if(++done%100===0)console.log(I,done)});
fs.writeFileSync(O+'.'+I,JSON.stringify(W));
