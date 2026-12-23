"""The page's projections against published regional ones, and the what-if dials against what they promise."""
import subprocess,sys
J=r'''
const fs=require('fs'),R=process.argv[1],E=require(R+'/site/engine.js'),B=R+'/build/',b=f=>{const x=fs.readFileSync(B+f);return x.buffer.slice(x.byteOffset,x.byteOffset+x.length)},j=f=>JSON.parse(fs.readFileSync(f)),N=j(B+'numbers.json'),D={cities:['singapore','perth','london'].map(k=>j(R+'/site/data/city/'+k+'.json'))},G=j(R+'/site/data/gmst.json');
const L=E.openLibrary(j(B+'library.json'),b('library.bin'),N,b('weather.bin')),W=(p,y,w='best')=>G[p][w][y-2000],avg=(p,a,z,w)=>{let s=0;for(let y=a;y<=z;y++)s+=W(p,y,w);return s/(z-a+1)};
function st(r,Y,hot){let s=0,h=0,q=0,w=0,m=0,hi=[];for(let d=0;d<r.days;d++){let x=-99,p=0;for(let k=d*48;k<d*48+48;k++){s+=r.values[k];x=Math.max(x,r.values[k]);p+=r.rain[k];m+=r.humidity[k]}hi.push(x);if(x>hot)h++;q+=p;if(p>=1)w++}hi.sort((a,b)=>a-b);return {mean:+(s/r.days/48).toFixed(2),hot:+(h/Y).toFixed(0),rain:+(q/Y).toFixed(0),wet:+(w/Y).toFixed(0),rh:+(m/r.days/48).toFixed(0),sd:+(hi[Math.floor(.95*hi.length)]-hi[Math.floor(.05*hi.length)]).toFixed(1)}}
const run=(c,g,dial,hot,Y=30)=>{const P=D.cities.find(x=>x.key===c),r=E.prepare(L,N[c],c,P.trim);return st(E.simulate(r,Object.assign({year:2025,years:Y,seed:3},E.changes(P,N[c],g,dial))),Y,hot)};
const P=c=>D.cities.find(x=>x.key===c),g0=(c,p)=>avg(p,P(c).period[0],P(c).period[1],'best');
if(process.argv[2]==='sg')for(const p of['ssp126','ssp245','ssp585'])console.log('Singapore 2080-99',p,['low','best','high'].map(w=>JSON.stringify(run('singapore',avg(p,2080,2099,w)-g0('singapore',p),{},34.1))).join(' '));
if(process.argv[2]==='per'){console.log('Perth now',JSON.stringify(run('perth',0,{},35)));for(const p of['ssp126','ssp585'])console.log('Perth 2080-99',p,JSON.stringify(run('perth',avg(p,2080,2099)-g0('perth',p),{},35)))}
if(process.argv[2]==='dial')for(const c of['perth','singapore','london'])for(const d of[{},{warm:3},{rain:.4},{rain:2},{swings:1.5},{seasons:1.4},{humid:1},{sun:2}])console.log(c,JSON.stringify(d),JSON.stringify(run(c,0,d,30,20)));
'''
P=[subprocess.Popen(['node','-e',J,__import__('os').path.abspath(sys.argv[1]),k],stdout=subprocess.PIPE,text=True) for k in('sg','per','dial')]
for p in P: print(p.communicate()[0])
