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

import {createPolylineSampler} from '../assets/world-scenery.js';
import {planPienzaCypressAvenues} from '../assets/pienza-cypress-avenue.mjs';
test('new margin search zones cannot displace the twelve native verified Pienza cypresses',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),segments=graph.segments;
 // Prior .22 actual WebGL F/R identical coordinates, rounded to 0.01 mm.
 const actualPienza=[[10815.24060,8771.26655],[10808.51429,8764.50071],[10801.63883,8758.03195],[10793.80587,8751.07270],[10786.36837,8744.91432],[10779.92462,8739.75446],[10771.77784,8733.99617],[10587.27046,6065.51194],[10592.31335,6057.19469],[10597.37594,6049.16168],[10603.39245,6038.90194],[10609.38810,6031.34042]];
 let min=Infinity;
 for(const [id,stations] of [['bay-to-coast-start',[650,1550,2600,3400]],['tuesday-border-route',[15050,15300]]]){
  const e=segments.find(s=>s.id===id),at=createPolylineSampler(e.mapPoints);
  for(const s of stations)for(let m=s;m<=s+21;m+=.25){const [x,z]=at(m/e.lengthMeters);for(const [tx,tz] of actualPienza)min=Math.min(min,Math.hypot(x-tx,z-tz));}
 }
 // Maximum hedge lateral offset <56m from centre; 80m includes full footprint, interpolation and cypress guard.
 assert.ok(min-80>3300,`minimum conservative separation ${min-80}m`);
 const profiles=new Map(segments.filter(s=>s.elevationProfile).map(s=>[s.elevationProfile,createElevationProfileSampler(s.elevationProfile)]));
 const samples=makeRoadSamples(segments,(p,m)=>profiles.get(p)?.(m)??0),index=makeRoadIndex(samples),near=(x,z,r=150)=>index.nearest(x,z,r),ground=(x,z)=>near(x,z)?.y??NaN;
 const args={segments,nearest:near,ground};
 const old=planRegionalFieldMargins({...args,segments:segments.filter(s=>!['bay-to-coast-start','tuesday-border-route'].includes(s.id))}),added=planRegionalFieldMargins(args);
 // Both calls preserve .23's actual production order: Pienza owns only after the prior margins.
 const treeArgs={...args,ground:()=>120};
 const before=planPienzaCypressAvenues({...treeArgs,existing:old}),after=planPienzaCypressAvenues({...treeArgs,existing:added});
 assert.equal(before.length,12);assert.deepEqual(before,after);
 console.log('Pienza actual root conservative separation',min-80,'m; 12 CPU cypresses exact');
});

import {hillGateRenderedGraph} from '../assets/hill-gate-graph-provider.mjs';
import {createPineTrailheadRoundabout} from '../assets/pine-trailhead-roundabout.mjs';
test('native Pine first brook grove appends at most eight mixed trees, preserving existing owner rows',()=>{
 const graph=createPineTrailheadRoundabout(hillGateRenderedGraph(buildWorldRouteGeometry(WORLD_MAP_GRAPH),true)),segments=graph.segments,pine=segments.find(s=>s.id==='pine-hollow-mtb');
 const profiles=new Map(segments.filter(s=>s.elevationProfile).map(s=>[s.elevationProfile,createElevationProfileSampler(s.elevationProfile)]));
 const samples=makeRoadSamples(segments,(p,m)=>profiles.get(p)?.(m)??0),index=makeRoadIndex(samples),near=(x,z,r=60)=>index.nearest(x,z,r),ground=()=>205;
 const bridge=createPolylineSampler(pine.mapPoints)(pine.scenery.footbridges[0].at);
 assert.ok(Math.hypot(bridge[0]-4003.4315622445,bridge[1]-91.92477029916166)<1);
 const args={segments,nearest:near,ground};
 const before=planRegionalWoodland({...args,segments:segments.filter(s=>s.id!==pine.id)}),after=planRegionalWoodland(args),newTrees=after.slice(before.length);
 assert.deepEqual(after.slice(0,before.length),before);
 assert.ok(newTrees.length>=4&&newTrees.length<=8);assert.equal(new Set(newTrees.map(t=>t.ownerId)).size,newTrees.length);
 assert.deepEqual(after,planRegionalWoodland(args));
 const oldMargins=planRegionalFieldMargins({...args,existing:before}),newMargins=planRegionalFieldMargins({...args,existing:after});
 assert.deepEqual(oldMargins,newMargins);
 const pienzaBefore=planPienzaCypressAvenues({...args,existing:[...before,...oldMargins]}),pienzaAfter=planPienzaCypressAvenues({...args,existing:[...after,...newMargins]});
 assert.equal(pienzaBefore.length,12);assert.deepEqual(pienzaBefore,pienzaAfter);
 for(const t of newTrees){assert.ok(['spruce','larch'].includes(t.type));assert.ok(t.edge==='pine-hollow-mtb'&&t.y===204.91);assert.ok(Math.hypot(t.x-bridge[0],t.z-bridge[1])>=40+t.radius);assert.ok(near(t.x,t.z).d>=12+t.radius);}
 const first=newTrees[0],blocked=planRegionalWoodland({...args,protectedLand:(x,z)=>Math.hypot(x-first.x,z-first.z)<40});assert.ok(!blocked.some(t=>t.ownerId===first.ownerId));
 assert.equal(planRegionalWoodland({...args,segments:[pine],ground:()=>NaN}).length,0);
 assert.equal(planRegionalWoodland({...args,segments:[pine],ground:(x,z)=>x*2+z}).length,0);
 const changed={...pine,scenery:{...pine.scenery,footbridges:[{...pine.scenery.footbridges[0],at:.45}]}};assert.equal(planRegionalWoodland({...args,segments:[changed]}).length,0);
 console.log('Pine grove candidate trees',newTrees.map(t=>({id:t.ownerId,x:t.x,z:t.z,road:near(t.x,t.z).d,bridge:Math.hypot(t.x-bridge[0],t.z-bridge[1])})), 'old woodland rows',before.length,'old margins',oldMargins.length,'Pienza',pienzaBefore.length);
});

