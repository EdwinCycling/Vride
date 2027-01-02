import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';import {harmonizeWorldRouteElevations} from '../assets/world-elevation-harmonize.mjs';import {createElevationProfileSampler} from '../assets/world-route-runtime.js';import {connectStreetFanLevels} from '../assets/world-junctions.js';import {snowridgeFanAreaForCircuit,snowridgeAuditedMarkerHubs} from '../assets/swift-fan-backing.mjs';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),map=new WeakMap();harmonizeWorldRouteElevations(graph);const h=(p,m)=>{if(!map.has(p))map.set(p,createElevationProfileSampler(p));return map.get(p)(m)};const hubs=connectStreetFanLevels(graph,h);
const source=WORLD_CIRCUITS.find(c=>c.id==='scenicloop-snowridge'),forward=compileWorldCircuit(graph,source),reverse=compileWorldCircuit(graph,{...source,edges:[...source.edges].reverse().map(e=>'-'+e)});
test('production scope includes exactly authored closed Snowridge F/R, not unrelated routes, races or trials',()=>{
 for(const c of [forward,reverse])assert.equal(snowridgeFanAreaForCircuit(c,graph),'snowridge-n3');
 const eligible=WORLD_CIRCUITS.filter(r=>r.edges?.length===4&&r.start==='scenicloop-snowridge-n3').map(r=>[r.id,snowridgeFanAreaForCircuit(compileWorldCircuit(graph,r),graph)]).filter(r=>r[1]);assert.deepEqual(eligible,[['scenicloop-snowridge','snowridge-n3']]);
 for(const opts of [{race:true},{trial:true}])assert.equal(snowridgeFanAreaForCircuit(forward,graph,opts),null);
 assert.equal(snowridgeFanAreaForCircuit({...forward,legs:forward.legs.map((l,i)=>i===1?{...l,routeLengthMeters:1}:l)},graph),null);
 assert.equal(snowridgeFanAreaForCircuit({...forward,closed:false},graph),null);
});
test('only the two physically audited Snowridge hub markers are eligible; changed mesh or topology fails closed independently',()=>{
 assert.deepEqual([...snowridgeAuditedMarkerHubs(graph,hubs).keys()],['scenicloop-snowridge-n0','scenicloop-snowridge-n3']);
 const id='scenicloop-snowridge-n0',hub=hubs.get(id),changed={...hub,patch:hub.patch.map((p,i)=>i===0?[p[0]+.02,p[1],p[2]]:p)};assert.deepEqual([...snowridgeAuditedMarkerHubs(graph,new Map(hubs).set(id,changed)).keys()],['scenicloop-snowridge-n3']);
 const changedGraph={...graph,segments:graph.segments.map(e=>e.id==='sceniclink-snowridge-mirage-north'?{...e,lengthMeters:e.lengthMeters+.01}:e)};assert.deepEqual([...snowridgeAuditedMarkerHubs(changedGraph,hubs).keys()],['scenicloop-snowridge-n0']);
});
test('production scope is shared by the exact fan owner and legacy marker contact; no test-trainer override',()=>{
 const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8');assert.doesNotMatch(page,/qaSnowridge(?:FanBacking|N0Lip)/);assert.match(page,/snowridgeCandidate\?snowridgeFanAreaForCircuit:swiftFanAreaForCircuit/);assert.match(page,/if\(swiftBackingArea==='snowridge-n3'\)snowridgeMarkerHubs=snowridgeAuditedMarkerHubs/);assert.match(page,/allowSnowridgeJunctionReflector\(road,snowridgeMarkerHubs,postX,postZ\)/);assert.match(page,/hubs:snowridgeMarkerHubs,x:postX/);assert.match(page,/if\(swiftBackingArea==='snowridge-n3'\)swiftFanPlantContact=contacts.plantContact/);
});
