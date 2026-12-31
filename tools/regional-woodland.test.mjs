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
