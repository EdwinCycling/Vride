import test from 'node:test';
import assert from 'node:assert/strict';
import {habitatProfile, planHabitatStations, habitatDrawRange, cardBounds, habitatView} from '../assets/landscape-habitats.js';
const seg=(id,z=0)=>({id,kind:id==='sahara-dunes'?'sand':id==='pine-hollow-mtb'?'trail':'gpx-route',lengthMeters:3300,mapPoints:[[0,z],[1300,z+40],[3000,z]]});
const ids=['tuesday-flanders-route','pienza-route','sahara-dunes','pine-hollow-mtb','stelvio-ai-climb','coast-east','leuven-city-route'];
test('regional assemblages use different native plant characters rather than one interchangeable hedge',()=>{
 const keys=ids.map(id=>habitatProfile(seg(id),64).name); assert.deepEqual(keys,['flanders','tuscan','sand','forest','alpine','coastal','urban']);
 assert.ok(!habitatProfile(seg('sahara-dunes'),40).tall.includes('spruce'));
 assert.deepEqual(habitatProfile(seg('stelvio-ai-climb'),1550).tall,[]);
});
test('all generated card corners stay outside both roads & clear the true drivable envelope',()=>{
 const edges=ids.map((id,i)=>seg(id,i*600));
 const nearRoad=(x,z)=>({d:Math.min(...edges.flatMap((e,i)=>[Math.abs(z-i*600),Math.abs(z-i*600-35)]))});
 const options={segments:edges,nearRoad,groundHeight:()=>115};
 const p=planHabitatStations(options); assert.ok(p.length>600);
 assert.deepEqual(p,planHabitatStations(options));
 assert.ok(p.every(v=>Number.isFinite(v.x+v.z+v.y+v.rank)&&nearRoad(v.x,v.z).d-v.radius>=5.2));
 assert.equal(new Set(p.map(v=>v.biome)).size,7);
 assert.deepEqual(planHabitatStations({...options,groundHeight:()=>NaN}),[]);
 assert.deepEqual(planHabitatStations({...options,groundHeight:()=>-10}),[]);
 assert.deepEqual(planHabitatStations({...options,groundHeight:(x,z)=>x*7+z*2}),[]);
 assert.equal(planHabitatStations({...options,nearRoad:()=>({d:1})}).length,0);
});
test('one sorted pool makes higher detail a superset, and limits remain ordered & hard-capped',()=>{
 const p=[{rank:.01},{rank:.25},{rank:.51},{rank:.69},{rank:.98}];
 assert.ok(habitatDrawRange(p,0)<habitatDrawRange(p,50)); assert.ok(habitatDrawRange(p,50)<habitatDrawRange(p,100)); assert.equal(habitatDrawRange(p,100),p.length);
 assert.ok(habitatView(20,'short')<habitatView(75,'short')); assert.ok(habitatView(75,'short')<habitatView(75,'tall'));
 for(const biome of ['willow','marram','spruce','cypress','stone','umbels','hedge','oak'])assert.ok(cardBounds(biome).every(x=>x>0&&x<=1));
});
test('stable seasonal distribution and plant centre stay fixed at more detail',()=>{
 const pts=planHabitatStations({segments:[seg('tuesday-flanders-route'),seg('pienza-route',800)],nearRoad:()=>null,groundHeight:()=>36});
 const sorted=pts.sort((a,b)=>a.rank-b.rank);
 const sample=d=>sorted.slice(0,habitatDrawRange(sorted,d)).map(p=>[p.x,p.z,p.type]);
 assert.deepEqual(sample(15),sample(55).slice(0,sample(15).length));
 assert.deepEqual(sample(55),sample(90).slice(0,sample(55).length));
});
test('public atlas and sky are compact local files, registered in the same offline shell',async()=>{
 const fs=await import('node:fs');const sw=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');
 for(const [name,max] of [['vride-regional-habitats.webp',790000],['vride-cloudbanks.webp',46000]]){
   const f=fs.readFileSync(new URL('../assets/'+name,import.meta.url));
   assert.ok(f.length>4096&&f.length<max);assert.equal(f.toString('utf8',8,12),'WEBP');assert.ok(sw.includes('/assets/'+name+'?v=1'));
 }
});
