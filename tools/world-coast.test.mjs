import test from 'node:test';import assert from 'node:assert/strict';import{WORLD_MAP_GRAPH}from'../assets/world-map-graph.js';import{buildWorldRouteGeometry}from'../assets/world-route-geometry.js';import{createWorldCoastline}from'../assets/world-coast.js';
test('every road stays on land with room for a coastal strip',()=>{const g=buildWorldRouteGeometry(WORLD_MAP_GRAPH),points=g.segments.flatMap(s=>s.mapPoints.map(([x,z])=>({x,z}))),coast=createWorldCoastline(points);for(const p of points)assert.ok(coast(p.x)-p.z>=40,`road in sea at ${p.x},${p.z}`);});
test('coastline changes continuously between cells',()=>{const coast=createWorldCoastline([{x:0,z:3000}]);for(let x=-900;x<900;x+=5)assert.ok(Math.abs(coast(x+5)-coast(x))<15);});

// A deep synthetic desert road can legitimately push the shoreline envelope
// far toward the low coastal region. Losing that influence at a local reach
// cutoff leaves a one-cell seawall in the visible road-side beach.
test('distant road keeps its protective shoreline influence across the low coast',()=>{
 const coast=createWorldCoastline([{x:-7500,z:4500}]);
 assert.ok(Math.abs(coast(-3600)-1860)<1e-8,'the still-dominant protective envelope must not disappear');
 assert.ok(Math.abs(coast(-3680)-coast(-3600))<=56+1e-8);
});

test('full virtual road network produces no shoreline slope beyond the configured .7 envelope',async()=>{
 const {makeRoadSamples}=await import('../assets/world-roadbed.js');
 const {createElevationProfileSampler}=await import('../assets/world-route-runtime.js');
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),samplers=new WeakMap();
 const points=makeRoadSamples(graph.segments,(profile,s)=>{
  if(!samplers.has(profile))samplers.set(profile,createElevationProfileSampler(profile));
  return samplers.get(profile)(s);
 });
 const coast=createWorldCoastline(points);
 for(let x=-14000;x<=17000;x+=80)assert.ok(Math.abs(coast(x+80)-coast(x))<=56+1e-7,`steep shoreline at x=${x}`);
 for(const p of points)assert.ok(coast(p.x)-p.z>=80,`coastal buffer at ${p.segmentId||p.kind}`);
});
