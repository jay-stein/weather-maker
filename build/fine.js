// Fine trim: long runs of every place, each month's average high and low and their day-to-day spread set beside the place's own numbers, and the leftover error put into trim.max, trim.min and trim.loud.
// usage: node fine.js SITE part parts [years passes FOLDER]   (rerun tails.js and tailfit.py afterwards)
const fs=require('fs'),path=require('path'),[,,SITE,I,P,Y=60,N=3,ONLY]=process.argv,S=path.resolve(SITE)+'/data/',E=require(path.resolve(SITE,'engine.js')),J=f=>JSON.parse(fs.readFileSync(f)),shape=J(S+'shape.json'),bin={},r3=v=>v.map(x=>+x.toFixed(3));
const load=i=>bin[i]||(bin[i]=(q=>q.buffer.slice(q.byteOffset,q.byteOffset+q.length))(fs.readFileSync(S+'days/'+i+'.bin')));
const files=(ONLY?[ONLY]:['city','air']).flatMap(d=>fs.readdirSync(S+d).map(f=>d+'/'+f)).filter((_,i)=>i%P==I);let e0=0,e1=0,n=0;
function stats(v,days,years){const a=Array.from({length:12},()=>[[],[]]),d0=Date.UTC(2001,0,1);for(let t=0;t<days;t++){let hi=-99,lo=99;for(let h=t*48;h<t*48+48;h++){if(v[h]>hi)hi=v[h];if(v[h]<lo)lo=v[h]}const q=a[new Date(d0+t*864e5).getUTCMonth()];q[0].push(hi);q[1].push(lo)}
 const M=x=>x.reduce((p,q)=>p+q,0)/x.length;return a.map(q=>q.map(x=>{const m=M(x);return [m,Math.sqrt(M(x.map(z=>(z-m)**2)))]}))}
for(const f of files){const c=J(S+f),k=c.numbers;if(!k.near||!c.trim)continue;const tail=k.tail;delete k.tail;const lib=E.gather(Object.fromEntries([...new Set(k.near.flat().map(x=>x[0]))].map(i=>[i,load(i)])),shape);
 const T=c.trim;T.loud=T.loud||[new Array(12).fill(1),new Array(12).fill(1)];
 let best=1e9,keep=null;const T0=T.max.concat(T.min);
 for(let p=0;p<=+N;p++){const s=E.simulate(Object.assign(E.prepare(lib,k,null,T),{wet:null}),{year:2001,years:+Y,seed:300}),got=stats(s.values,s.days),g=.8;let e=0,w=0;const was=JSON.stringify(T);
  for(let m=0;m<12;m++)for(const [q,a,b,l] of [[0,'max','sdmax',0],[1,'min','sdmin',1]]){const d=k[a][m]-got[m][q][0];e+=d*d/24;T[a][m]=Math.max(T0[12*q+m]-3,Math.min(T0[12*q+m]+3,T[a][m]+g*d));const r=Math.log(k[b][m]/got[m][q][1]);w+=(r*k[b][m])**2/24;T.loud[l][m]=Math.max(.6,Math.min(1.6,T.loud[l][m]*Math.exp(g*r)))}
  if(p==0)e0+=Math.sqrt(e);if(e+w<best){best=e+w;keep=[was,e]}}
 {const b=JSON.parse(keep[0]);T.max=b.max;T.min=b.min;T.loud=b.loud;e1+=Math.sqrt(keep[1])}
 T.max=r3(T.max);T.min=r3(T.min);T.loud=T.loud.map(r3);if(tail)k.tail=tail;n++;fs.writeFileSync(S+f,JSON.stringify(c))}
console.log(n,'places, monthly miss before',(e0/n).toFixed(2),'and after',(e1/n).toFixed(2));
