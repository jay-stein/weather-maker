// node run_engine.js BUILD OUTDIR YEARS city...
const fs=require('fs'),path=require('path'),E=require(path.resolve(__dirname,'../site/engine.js'));
const [B,O,Y,...C]=process.argv.slice(2),N=JSON.parse(fs.readFileSync(B+'/numbers.json')),b=fs.readFileSync(B+'/library.bin');
const L=E.openLibrary(JSON.parse(fs.readFileSync(B+'/library.json')),b.buffer.slice(b.byteOffset,b.byteOffset+b.length),N);
for(const c of C){const t=Date.now(),r=E.simulate(E.prepare(L,N[c],c),{year:2001,years:+Y,seed:1});fs.writeFileSync(`${O}/${c}.f32`,Buffer.from(r.values.buffer));
}
