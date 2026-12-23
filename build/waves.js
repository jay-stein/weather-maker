// daily max/min of simulated years for a list of cities. usage: node waves.js YEARS OUT part parts [engine]
const fs=require('fs'),path=require('path'),R=path.resolve(__dirname,'../site/data')+'/',[,,Y,O,I,P,ENG]=process.argv,E=require(ENG||path.resolve(__dirname,'../site/engine.js'));
const ub=f=>{const b=Buffer.from(JSON.parse(fs.readFileSync(R+f)).base64,'base64');return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
const D=JSON.parse(fs.readFileSync(R+'cities.json')),lib=E.openLibrary(JSON.parse(fs.readFileSync(R+'library.json')),ub('patterns.json'),D.library,ub('weather.json')),W={};
D.cities.filter((c,i)=>i%P==I).forEach(c=>{const f=JSON.parse(fs.readFileSync(R+'city/'+c.key+'.json')),r=E.simulate(E.prepare(lib,f.numbers,c.key,f.trim),{year:2001,years:+Y,seed:7}),hi=[],lo=[];
for(let d=0;d<r.days;d++){const v=r.values.subarray(d*48,d*48+48);hi.push(+Math.max(...v).toFixed(2));lo.push(+Math.min(...v).toFixed(2))}W[c.key]=[hi,lo]});fs.writeFileSync(O+'.'+I,JSON.stringify(W));
