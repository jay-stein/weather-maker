// What "Describe a place" needs to choose which places to borrow from. usage: node borrow.js SITE   Writes data/borrow.json.
// One row a place: key, latitude, longitude, share of days with reports, the clues (wind, breeze, sudden; 0 to 2), then 12 monthly highs and 12 lows in tenths of a degree.
const fs=require('fs'),path=require('path'),S=path.resolve(process.argv[2]),{clueOf}=require(S+'/station.js'),o=[];
for(const d of['city','air'])for(const f of fs.readdirSync(S+'/data/'+d).sort()){const c=JSON.parse(fs.readFileSync(S+'/data/'+d+'/'+f)),n=c.numbers;if(!n||!n.near)continue;const q=clueOf(n),t=v=>v.map(x=>Math.round(10*x));o.push([f.slice(0,-5),+c.lat.toFixed(2),+c.lon.toFixed(2),+(c.cover||1).toFixed(2),''+q.wind+q.breeze+q.sudden,...t(n.max),...t(n.min)])}
fs.writeFileSync(S+'/data/borrow.json',JSON.stringify(o));console.log(o.length,'places',Math.round(fs.statSync(S+'/data/borrow.json').size/1000),'kB');
