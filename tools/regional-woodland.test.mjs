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

test('designed Flemish hills receive varied hedges and woodland while farm access stays clear',()=>{
 const input={segments:[{...segment('flanders-net-koppenberg'),flandersNetwork:true},
  {...segment('flanders-net-farm-a-lane'),flandersNetwork:true}],nearest,ground};
 const trees=planRegionalWoodland(input),hedges=planRegionalFieldMargins(input);
 assert.ok(trees.length>30&&hedges.length>30);
 assert.ok(trees.every(p=>p.edge==='flanders-net-koppenberg'&&p.biome==='flanders'));
 assert.ok(hedges.every(p=>p.edge==='flanders-net-koppenberg'&&p.biome==='flanders'));
});
import {createPolylineSampler} from '../assets/world-scenery.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {hillGateRenderedGraph} from '../assets/hill-gate-graph-provider.mjs';
import {createPineTrailheadRoundabout} from '../assets/pine-trailhead-roundabout.mjs';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {planPienzaCypressAvenues} from '../assets/pienza-cypress-avenue.mjs';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';

test('native Pine first brook grove appends at most eight mixed trees, preserving existing owner rows',()=>{
 const graph=createPineTrailheadRoundabout(hillGateRenderedGraph(buildWorldRouteGeometry(WORLD_MAP_GRAPH),true)),segments=graph.segments,pine=segments.find(s=>s.id==='pine-hollow-mtb');
 const profiles=new Map(segments.filter(s=>s.elevationProfile).map(s=>[s.elevationProfile,createElevationProfileSampler(s.elevationProfile)]));
 const samples=makeRoadSamples(segments,(p,m)=>profiles.get(p)?.(m)??0),index=makeRoadIndex(samples),near=(x,z,r=60)=>index.nearest(x,z,r),ground=()=>205;
 const bridge=createPolylineSampler(pine.mapPoints)(pine.scenery.footbridges[0].at);
 assert.ok(Math.hypot(bridge[0]-4003.4315622445,bridge[1]-91.92477029916166)<1);
 const audit=[];const args={segments,nearest:near,ground};
 const before=planRegionalWoodland({...args,segments:segments.filter(s=>s.id!==pine.id)}),after=planRegionalWoodland({...args,pineGroveAudit:audit}),newTrees=after.slice(before.length);
 assert.deepEqual(after.slice(0,before.length),before);
 assert.ok(newTrees.length>=4&&newTrees.length<=8);assert.equal(audit.length,8);assert.equal(audit[0].accepted.x,4028.939373217444);assert.equal(audit[0].accepted.z,29.6825074755637);assert.ok(audit.every(row=>row.accepted&&row.accepted.relief<=1.1));assert.equal(new Set(newTrees.map(t=>t.ownerId)).size,newTrees.length);
 assert.deepEqual(after,planRegionalWoodland(args));
 const oldMargins=planRegionalFieldMargins({...args,existing:before}),newMargins=planRegionalFieldMargins({...args,existing:after});
 assert.deepEqual(oldMargins,newMargins);
 const pienzaBefore=planPienzaCypressAvenues({...args,existing:[...before,...oldMargins]}),pienzaAfter=planPienzaCypressAvenues({...args,existing:[...after,...newMargins]});
 assert.equal(pienzaBefore.length,12);assert.deepEqual(pienzaBefore,pienzaAfter);
 for(const t of newTrees){assert.ok(['spruce','larch'].includes(t.type));assert.ok(t.edge==='pine-hollow-mtb'&&t.y===204.91);assert.ok(Math.hypot(t.x-bridge[0],t.z-bridge[1])>=40+t.radius);assert.ok(near(t.x,t.z).d>=12+t.radius);}
 const first=newTrees[0],blocked=planRegionalWoodland({...args,protectedLand:(x,z)=>Math.hypot(x-first.x,z-first.z)<40});const moved=blocked.find(t=>t.ownerId===first.ownerId);assert.ok(!moved||Math.hypot(moved.x-first.x,moved.z-first.z)>=40);const originalAudit=[];const originalOnly=planRegionalWoodland({...args,pineGroveAudit:originalAudit,pineGroveOriginalOnly:true});assert.deepEqual(originalOnly,after);assert.ok(originalAudit.every(d=>d.tried<=3));
 assert.equal(planRegionalWoodland({...args,segments:[pine],ground:()=>NaN}).length,0);
 assert.equal(planRegionalWoodland({...args,segments:[pine],ground:(x,z)=>x*2+z}).length,0);
 const diagnostic=[];planRegionalWoodland({...args,segments:[pine],ground:(x,z)=>200+x*.7,pineGroveAudit:diagnostic});assert.equal(diagnostic.length,8);assert.ok(diagnostic.some(d=>d.reasons['terrain-relief']>0));assert.ok(diagnostic.every(d=>!d.accepted));assert.ok(diagnostic.every(d=>d.attempts.every(a=>a.offset>=16&&a.offset<=52)));
 const changed={...pine,scenery:{...pine.scenery,footbridges:[{...pine.scenery.footbridges[0],at:.45}]}};assert.equal(planRegionalWoodland({...args,segments:[changed]}).length,0);
 console.log('Pine grove candidate trees',newTrees.map(t=>({id:t.ownerId,x:t.x,z:t.z,road:near(t.x,t.z).d,bridge:Math.hypot(t.x-bridge[0],t.z-bridge[1])})), 'old woodland rows',before.length,'old margins',oldMargins.length,'Pienza',pienzaBefore.length);
});
