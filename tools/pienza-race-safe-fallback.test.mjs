import test from 'node:test';import assert from 'node:assert/strict';
import {ObjectIndex} from '../assets/landscape-objects/placement-engine.mjs';
import {planRacePlacement} from '../assets/landscape-objects/race-placement-planner.mjs';
const frameAt=s=>s<0?null:{x:0,y:0,z:-s,yaw:0,halfWidth:3.5};
const env=(extra={})=>({index:new ObjectIndex(),ground:()=>0,roadDistance:x=>Math.max(0,Math.abs(x)-3.5),water:()=>false,walkMargin:.15,obstacleAt:()=>false,...extra});
const events=[{kind:'finish',id:'finish',station:45079,lap:2}];
// A real bank occupies the near roadside footprint; an outer measured strip exists.
const bank=(x,z,lo)=>Math.abs(x)>3.5&&Math.abs(x)<8&&lo<.5;
const plan=(routeId,extra={},ev=events)=>planRacePlacement({routeId,events:ev,frameAt,env:env(extra),countryCodes:['IT']});
test('Pienza finite 1km fallback measures wider at exact timing station; never forces arch or affects other markers',()=>{
 const p=plan('pienza',{obstacleAt:bank}),other=plan('greenfell',{obstacleAt:bank});
 const q=p.items.filter(x=>x.meters===1000);assert.equal(q.length,1);assert.equal(q[0].kind,'distanceBoard');assert.equal(q[0].station,44079);assert.equal(q[0].goalStation,45079);assert.equal(q[0].lap,2);assert(Math.abs(q[0].x)>8);
 assert.equal(other.items.filter(x=>x.meters===1000).length,0);assert.equal(p.items.filter(x=>x.kind==='inflatable').length,0);
 assert.deepEqual(p.items.filter(x=>x.meters&&x.meters!==1000).map(x=>x.meters),other.items.filter(x=>x.meters&&x.meters!==1000).map(x=>x.meters));
 assert.equal(plan('pienza-reverse',{obstacleAt:()=>true}).items.filter(x=>x.meters===1000).length,0);
 assert.equal(plan('pienza',{obstacleAt:bank,water:x=>Math.abs(x)>8}).items.filter(x=>x.meters===1000).length,0);
 assert.equal(plan('pienza',{obstacleAt:bank},[]).items.length,0);
});
test('normal near 1km candidate and all existing accepted flags/barriers remain preferred; extra flags retry last',()=>{
 const orig=plan('greenfell'),p=plan('pienza');const simple=x=>({kind:x.kind,station:x.station,side:x.side,meters:x.meters,x:x.x,z:x.z});
 for(const a of orig.items)if(['barrier','feather','distanceBoard','arch','inflatable'].includes(a.kind))assert(p.items.some(b=>JSON.stringify(simple(a))===JSON.stringify(simple(b))),JSON.stringify(a));
 const rejected=plan('pienza',{obstacleAt:bank});assert(rejected.items.some(x=>x.kind==='feather'&&Math.abs(x.x)>8));
 const seen=new Set();for(const x of rejected.items.filter(x=>x.kind==='feather')){const k=x.station+':'+x.side;assert(!seen.has(k));seen.add(k);}
});

test('Flanders/Borderlands retries only source-witnessed failed final passage flag offsets; all other reservations stay preferred',()=>{
 const expected={
   'scenic-flanders-border':new Map([['125:-1',6.5],['112.5:-1',5.2],['75:1',6.5],['62.5:1',5.2],['62.5:-1',5.2],['50:1',5.2],['37.5:1',5.2],['37.5:-1',5.2],['12.5:1',5.2]]),
   'scenic-flanders-border-return':new Map([['37.5:-1',6.5],['25:1',5.2],['25:-1',5.2]])
 };
 // A flat outer strip, bank obstruction over all near flag/board placements.
 // This is a deterministic contract test, not the native source verification.
 const bank=(x,z,lo,hi)=>(Math.abs(x)>3.5&&Math.abs(x)<8&&lo<.5)||(Math.abs(x)>8&&lo<.5&&(hi>4.5||(hi>3.2&&hi<3.6)));
 const base=plan('greenfell',{obstacleAt:bank});
 const simpler=x=>({kind:x.kind,station:x.station,side:x.side,meters:x.meters,x:x.x,z:x.z});
 for(const [id,sites] of Object.entries(expected)){
   const p=plan(id,{obstacleAt:bank});
   const extra=p.items.filter(x=>x.kind==='feather'&&Math.abs(x.x)>8);
   assert(extra.length>=1,id);
   for(const x of extra){const key=`${x.goalStation-x.station}:${x.side}`,offset=sites.get(key);assert(offset!==undefined,key);assert.equal(Math.abs(x.x),3.5+offset);assert.equal(x.lap,2);}
   for(const a of base.items)if(['barrier','distanceBoard','arch','inflatable','feather','canopy'].includes(a.kind))assert(p.items.some(b=>JSON.stringify(simpler(a))===JSON.stringify(simpler(b))),JSON.stringify(a));
   assert.equal(p.items.filter(x=>x.meters===1000).length,base.items.filter(x=>x.meters===1000).length);
   assert.equal(plan(id,{obstacleAt:()=>true}).items.length,0);
   assert.equal(plan(id,{obstacleAt:bank,water:x=>Math.abs(x)>8}).items.filter(x=>x.kind==='feather').length,0);
   assert.equal(plan(id,{obstacleAt:bank},[]).items.length,0);
   assert(!plan(id,{obstacleAt:bank},[{kind:'summit',id:'s',station:events[0].station,lap:2}]).items.some(x=>x.kind==='feather'&&Math.abs(x.x)>8));
 }
});