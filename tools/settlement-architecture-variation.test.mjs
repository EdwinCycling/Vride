import test from 'node:test';
import assert from 'node:assert/strict';
import {civicArchetype,buildingPalette} from '../assets/settlement-architecture-variation.js';
test('civic choice is stable for an existing physical site and varies with road-site identity',()=>{
 const s={style:'lowlands',id:'coast-west',station:4800};
 assert.equal(civicArchetype(s),civicArchetype({...s}));
 assert.notEqual(civicArchetype(s),civicArchetype({...s,station:9000}));
});
test('palette remains regional and role-aware without changing placement',()=>{
 for(const style of ['lowlands','paris','italy','borderlands']){
  const a=buildingPalette(style,1,'house'),b=buildingPalette(style,1,'barn');
  assert.notEqual(a.wall,undefined);assert.notEqual(a.roof,b.roof);
 }
 assert.throws(()=>civicArchetype({style:'unknown',id:'x',station:0}),RangeError);
});
import {readFileSync} from 'node:fs';
import {planSettlementKit} from '../assets/ride-settlement-kit.js';
test('new civic is added only after the old village layout is solved, preserving existing house/square positions',()=>{
 const samples=Array.from({length:240},(_,i)=>({x:i*15,y:1,z:0,tx:1,tz:0,segmentProgressMeters:i*15,segmentId:'coast-west'}));
 const site=planSettlementKit({samples,ground:()=>1,near:(x,z)=>({d:Math.abs(z)}),isWater:()=>false,zones:[['coast-west',.4,'lowlands','village']]})[0];
 const existing=site.objects.filter(o=>o.kind!=='civic').map(o=>[o.kind,o.x,o.y,o.z,o.w,o.d]);
 assert.deepEqual(existing,[['house',1429,1,-15,6.1,6],['house',1439,1,-14,6.1,6],['house',1449,1,-13,6.1,6],['square',1462,1,-13,6,6],['house',1475,1,-14,6.1,6],['house',1487,1,-15,6.1,6],['house',1480,1,-27,6.1,6],['house',1437,1,-29,6.1,6]]);
 const civic=site.objects.filter(o=>o.kind==='civic');assert.equal(civic.length,1);
 for(const c of civic){assert.ok(Math.abs(c.z)-c.d/2>5.1);assert.ok(Math.abs(c.x-site.objects[0].x)>0);for(const q of existing){const dx=c.x-q[1],dz=c.z-q[3],clear=Math.hypot(dx,dz)-c.radius-Math.hypot(q[4]/2,q[5]/2);assert.ok(clear>=1.49,`civic overlaps ${q[0]} by ${clear}`);}}
});
test('all newly referenced model files are valid GLB binaries and stay within the variation folder',()=>{
 for(const file of ['paris.balkon','paris.entree','paris.luifel','como.duomo','como.loggia','glas-Lite','laadpoort-Lite','hoek-Lite','kop-links-Lite','kop-rechts-Lite','entree-Lite','wand-Lite','poort-Lite']){
  const data=readFileSync(new URL('../assets/settlement-kit/variation/'+file+'.glb',import.meta.url));assert.equal(data.subarray(0,4).toString(),'glTF',file);
 }
});


test('civic lot prefers visible opposite verge, its access never crosses the cycling road',()=>{
 const samples=Array.from({length:240},(_,i)=>({x:i*15,y:1,z:0,tx:1,tz:0,segmentProgressMeters:i*15,segmentId:'hill-to-bay'}));
 const site=planSettlementKit({samples,ground:()=>1,near:(x,z)=>({d:Math.abs(z)}),isWater:()=>false,zones:[['hill-to-bay',.4,'lowlands','village']]})[0];
 const civic=site.objects.find(o=>o.kind==='civic');assert.ok(civic);assert.ok(civic.across<0,'visible opposite side');
 assert.equal(civicArchetype(site),'reading-room');assert.ok(Math.abs(civic.z)-civic.d/2>.55+7.2);
 const entry=site.yard.paths.find(p=>p.kind==='civic-entry');assert.ok(entry);
 for(const row of entry.sections)for(const pt of row){assert.ok(Math.abs(pt.z)>5.1);assert.equal(Math.sign(pt.z),Math.sign(civic.z));}
});
test('unsafe civic lots fail closed and neither move nor replace the village buildings',()=>{
 const samples=Array.from({length:240},(_,i)=>({x:i*15,y:1,z:0,tx:1,tz:0,segmentProgressMeters:i*15,segmentId:'hill-to-bay'}));
 const opt={samples,ground:()=>1,near:(x,z)=>({d:Math.abs(z)}),zones:[['hill-to-bay',.4,'lowlands','village']]};
 const baseline=planSettlementKit({...opt,isWater:()=>false})[0];
 const blocked=planSettlementKit({...opt,isWater:(x,z)=>z>0||Math.abs(z)>35})[0];
 assert.ok(blocked);assert.equal(blocked.objects.filter(o=>o.kind==='house').length,baseline.objects.filter(o=>o.kind==='house').length);
 for(const o of blocked.objects.filter(o=>o.kind==='civic'))assert.ok(o.across>0&&Math.abs(o.z)+o.d/2<=35);
});

test('civic retaining perimeter follows the measured ground rather than a floating rectangle',()=>{
 const samples=Array.from({length:240},(_,i)=>({x:i*15,y:1,z:0,tx:1,tz:0,segmentProgressMeters:i*15,segmentId:'hill-to-bay'}));
 const site=planSettlementKit({samples,ground:(x,z)=>1+z*.035+x*.0001,near:(x,z)=>({d:Math.abs(z)}),isWater:()=>false,zones:[['hill-to-bay',.4,'lowlands','village']]})[0];
 const c=site.objects.find(o=>o.kind==='civic');assert.ok(c?.foundation);assert.ok(c.foundation.ring.length>=56);
 const f=c.foundation;assert.ok(f.w<c.w&&f.d<c.d);assert.ok(Math.max(...f.ring.map(q=>q.bottom))-Math.min(...f.ring.map(q=>q.bottom))>.2);
 for(const q of f.ring){assert.ok(Number.isFinite(q.bottom)&&q.bottom<=-.0649);assert.ok(Math.abs((q.ground-c.y-q.bottom)-.065)<1e-10);}
});
