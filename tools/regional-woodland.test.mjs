import test from 'node:test';
import assert from 'node:assert/strict';
import {planRegionalWoodland,planRegionalFieldMargins} from '../assets/regional-woodland.mjs';

const segment=id=>({id,lengthMeters:4000,mapPoints:[[0,0],[4000,0]]});
const nearest=(_x,z)=>({d:Math.abs(z)});
const ground=()=>120;

test('regional copses are reproducible, varied and clear of every road',()=>{
 const input={segments:[segment('greenfell-climb'),segment('bay-to-pienza-high'),segment('native')],nearest,ground};
 const trees=planRegionalWoodland(input);
 assert.deepEqual(trees,planRegionalWoodland(input));
 assert.ok(trees.length>100);
 assert.ok(new Set(trees.map(t=>t.type)).size>=3);
 assert.ok(trees.every(t=>t.edge!=='native'&&Math.abs(t.z)>=12+t.radius&&t.y===119.91));
 for(let i=0;i<trees.length;i++)for(let j=0;j<i;j++){
  const a=trees[i],b=trees[j];
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=a.radius+b.radius+1.1);
 }
});

test('existing objects, protected ground and steep slopes remain undisturbed',()=>{
 const input={segments:[segment('leck-south-valley-link')],nearest,ground};
 const original=planRegionalWoodland(input),block=original[0];
 assert.ok(block);
 const existing=[{x:block.x,z:block.z,radius:12}];
 const trees=planRegionalWoodland({...input,existing,protectedLand:x=>x<1000});
 assert.ok(trees.length>0&&trees.length<original.length);
 assert.ok(trees.every(t=>t.x>=1000&&Math.hypot(t.x-block.x,t.z-block.z)>=t.radius+13.1));
 assert.deepEqual(existing,[{x:block.x,z:block.z,radius:12}]);
 assert.deepEqual(planRegionalWoodland({...input,ground:(x,z)=>120+x*2}),[]);
});

test('field boundaries have open entrances and leave roads, structures and steep land clear',()=>{
 const input={segments:[segment('greenfell-climb'),segment('native')],nearest,ground};
 const margins=planRegionalFieldMargins(input);
 assert.deepEqual(margins,planRegionalFieldMargins(input));
 assert.ok(margins.length>30&&margins.every(p=>p.edge==='greenfell-climb'&&Math.abs(p.z)>=9+p.radius));
 assert.ok(margins.some((p,i)=>i>0&&p.station-margins[i-1].station>80));
 const first=margins[0],existing=[{x:first.x,z:first.z,radius:12}];
 const restricted=planRegionalFieldMargins({...input,existing,protectedLand:x=>x<1000});
 assert.ok(restricted.length>0&&restricted.every(p=>p.x>=1000&&Math.hypot(p.x-first.x,p.z-first.z)>=p.radius+12+.65));
 assert.deepEqual(planRegionalFieldMargins({...input,ground:(x,z)=>120+x*.8}),[]);
});

test('Flanders receives broadleaf copses and field hedges along its route and closure',()=>{
 const input={segments:[segment('tuesday-flanders-route'),segment('native')],nearest,ground};
 const trees=planRegionalWoodland(input),margins=planRegionalFieldMargins(input);
 assert.ok(trees.length>20&&margins.length>20);
 assert.ok(trees.every(p=>p.biome==='flanders'&&['oak','willow','pollard'].includes(p.type)&&Math.abs(p.z)>=12+p.radius));
 assert.ok(margins.every(p=>p.biome==='flanders'&&p.edge==='tuesday-flanders-route'&&Math.abs(p.z)>=9+p.radius));
 assert.deepEqual(trees,planRegionalWoodland(input));
});
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';

test('Coast Return appends only four low broken field boundaries to real source graph',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),segments=graph.segments.filter(s=>s.id!=='tuesday-border-route'),coast=segments.find(s=>s.id==='bay-to-coast-start');
 assert.equal(coast.lengthMeters,4100);
 const profiles=new Map(segments.filter(s=>s.elevationProfile).map(s=>[s.elevationProfile,createElevationProfileSampler(s.elevationProfile)]));
 const samples=makeRoadSamples(segments,(p,m)=>profiles.get(p)?.(m)??0),index=makeRoadIndex(samples);
 const near=(x,z,r=150)=>index.nearest(x,z,r),ground=(x,z)=>{const n=near(x,z);return n?.y??NaN;};
 // This is the actual graph road datum, NOT a reconstruction of browser terrain.
 const input={segments,nearest:near,ground};
 const old=planRegionalFieldMargins({...input,segments:segments.filter(s=>s.id!==coast.id)}),all=planRegionalFieldMargins(input),newRows=all.slice(old.length);
 assert.deepEqual(all.slice(0,old.length),old);
 assert.ok(newRows.length>0&&newRows.length<=40);
 assert.ok(newRows.every(p=>p.edge===coast.id&&p.kind==='hedge'&&near(p.x,p.z).d>=9+p.radius&&Number.isFinite(p.y)));
 assert.ok(new Set(newRows.map(p=>p.group)).size<=4);
 assert.deepEqual(planRegionalWoodland(input),planRegionalWoodland({...input,segments:segments.filter(s=>s.id!==coast.id)}));
 assert.deepEqual(all,planRegionalFieldMargins(input));
 const blocker=newRows[0],restricted=planRegionalFieldMargins({...input,protectedLand:(x,z)=>Math.hypot(x-blocker.x,z-blocker.z)<blocker.radius*2});
 assert.ok(!restricted.some(p=>p.edge===coast.id&&p.x===blocker.x&&p.z===blocker.z));
 assert.equal(planRegionalFieldMargins({...input,segments:[coast],protectedLand:()=>true}).length,0);
 assert.equal(planRegionalFieldMargins({...input,segments:[coast],ground:()=>NaN}).length,0);
 console.log('Coast Return physical graph/datum candidates',newRows.length,'clusters', [...new Set(newRows.map(p=>p.group))], 'previous margins',old.length);
});

test('Borderlands village exit appends only two measured source hedge groups, after all existing and Coast Return owners',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),segments=graph.segments,border=segments.find(s=>s.id==='tuesday-border-route');
 const profiles=new Map(segments.filter(s=>s.elevationProfile).map(s=>[s.elevationProfile,createElevationProfileSampler(s.elevationProfile)]));
 const samples=makeRoadSamples(segments,(p,m)=>profiles.get(p)?.(m)??0),index=makeRoadIndex(samples);
 const near=(x,z,r=150)=>index.nearest(x,z,r),ground=(x,z)=>{const n=near(x,z);return n?.y??NaN;};
 // Actual source square from prior native proof; include its full protected radius.
 const square={x:13447.114012815027,z:4226.560015575208,radius:55};
 const input={segments,nearest:near,ground,existing:[square]};
 const old=planRegionalFieldMargins({...input,segments:segments.filter(s=>s.id!==border.id)}),all=planRegionalFieldMargins(input),newRows=all.slice(old.length);
 assert.deepEqual(all.slice(0,old.length),old);
 assert.ok(newRows.length>0&&newRows.length<=20);
 assert.ok(newRows.every(p=>p.edge===border.id&&p.kind==='hedge'&&near(p.x,p.z).d>=9+p.radius&&Math.hypot(p.x-square.x,p.z-square.z)>square.radius+p.radius));
 assert.ok(newRows.every(p=>[15050,15300].some(s=>p.station>=s&&p.station<s+21)));
 assert.ok(new Set(newRows.map(p=>p.group)).size<=2);
 assert.deepEqual(all,planRegionalFieldMargins(input));
 assert.equal(planRegionalFieldMargins({...input,segments:[border],protectedLand:()=>true}).length,0);
 console.log('Borderlands actual graph/datum candidates',newRows.length,'previous margin owners',old.length, 'groups', [...new Set(newRows.map(p=>p.group))]);
});
