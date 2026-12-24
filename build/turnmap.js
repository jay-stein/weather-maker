// Corrects the mix of wind directions. Runs a place for 20 years, compares how often the wind comes from each direction with its reports, and stores the smallest turns that make the two match (optimal transport on a circle).
// usage: node turnmap.js SITE ROSES part parts [KEYS.json]   ROSES.bin and .json come from roses.py. Adds 1,152 bytes to data/wind/KEY.bin; running it again starts afresh.
const fs=require('fs'),path=require('path'),[,,SITE,RO,I,P,KF]=process.argv,S=path.resolve(SITE)+'/data/',E=require(path.resolve(SITE,'engine.js')),J=f=>JSON.parse(fs.readFileSync(f)),shape=J(S+'shape.json'),bin={},load=i=>bin[i]||(bin[i]=(q=>q.buffer.slice(q.byteOffset,q.byteOffset+q.length))(fs.readFileSync(S+'days/'+i+'.bin')));
const keys=J(RO+'.json'),R=(b=>new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)))(fs.readFileSync(RO+'.bin')),want=KF&&new Set(J(KF)),N=36,BASE=12*48*13,CELLS=32,YEARS=20;
const at=(F,v)=>{let a=0,b=F.length-1;while(b-a>1){const c=(a+b)>>1;if(F[c]<=v)a=c;else b=c}return a+(F[b]>F[a]?(v-F[a])/(F[b]-F[a]):0)};
const cum=h=>{const n=h.reduce((a,b)=>a+b,0)||1,F=[0];for(const v of h)F.push(F[F.length-1]+v/n*.98+.02/N);return F};
const soft=h=>Array.from(h,(v,i)=>.5*v+.25*(h[(i+1)%N]+h[(i+N-1)%N]));
// turns, in steps of 10 degrees, at the edges of the 36 directions
function turns(s,t){const a=cum(soft(s)),b=cum(soft(t)),d=a.slice(0,N).map((v,i)=>v-b[i]).sort((x,y)=>x-y),off=(d[N/2-1]+d[N/2])/2,big=[];for(let r=-1;r<3;r++)for(let i=0;i<N;i++)big.push(b[i]+r);return a.slice(0,N).map((v,i)=>at(big,v-off)-N-i)}
let n=0;keys.forEach((k,q)=>{if(q%P!=I||want&&!want.has(k))return;const f=[S+'air/'+k+'.json',S+'city/'+k+'.json'].find(fs.existsSync),w=S+'wind/'+k+'.bin';if(!f||!fs.existsSync(w))return;
 const c=J(f),T=R.subarray(q*CELLS*N,(q+1)*CELLS*N),plain=new Uint8Array(fs.readFileSync(w)).subarray(0,BASE),lib=E.gather(Object.fromEntries([...new Set(c.numbers.near.flat().map(x=>x[0]))].map(i=>[i,load(i)])),shape),ready=E.prepare(lib,c.numbers,'x',c.trim);ready.turns=plain;
 const s=E.simulate(ready,{year:2001,years:YEARS,seed:23}),D=s.direction,V=s.wind,z=Date.UTC(2001,0,1),day=Array.from({length:s.days},(_,d)=>{const t=new Date(z+d*864e5);return [((t.getUTCMonth()+1)%12)/3|0,((t-Date.UTC(t.getUTCFullYear(),0,1))/864e5-15)/91.3]}),B=new Float64Array(CELLS*N),out=new Int8Array(CELLS*N);
 for(let round=0;round<4;round++){const H=Array.from({length:CELLS},()=>new Float64Array(N));
  for(let i=0;i<D.length;i++){if(V[i]<=1.5)continue;const h=i%48,[se,x]=day[i/48|0];let v=D[i];if(round)v=(v+E.bent(new Uint8Array(out.buffer),(x+4)%4,h,v)+360)%360;H[se*8+(h/6|0)][Math.min(35,v/10|0)]++}
  for(let j=0;j<CELLS;j++){const g=turns(H[j],T.subarray(j*N,j*N+N)),r=j*N,old=B.slice(r,r+N);for(let i=0;i<N;i++){const x=((i+old[i])%N+N)%N,a=Math.floor(x)%N,e=x-Math.floor(x);B[r+i]=old[i]+(g[a]*(1-e)+g[(a+1)%N]*e)}}
  for(let i=0;i<B.length;i++){B[i]=Math.max(-17,Math.min(17,B[i]));out[i]=Math.round(B[i]*2560/360)}}
 fs.writeFileSync(w,Buffer.concat([Buffer.from(plain),Buffer.from(out.buffer)]));n++});console.log(n,'places');
