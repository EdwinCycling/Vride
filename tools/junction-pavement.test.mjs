import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry,routePolylineLength} from '../assets/world-route-geometry.js';
import {createPolylineSampler} from '../assets/world-scenery.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {createSharedRoadCorridor,sharedRoadOptionsFor,makeRoadSeamClipper} from '../assets/road-corridor.js';
import {applyWorldConnectorDetours} from '../assets/world-connector-detours.js';
import {measureConnectorStraightness} from '../assets/world-connector-curves.js';

const armsAt=(graph,id,distance)=>graph.segments.flatMap(s=>{
  const sample=createPolylineSampler(s.mapPoints), ratio=distance/routePolylineLength(s.mapPoints);
  return [...(s.from===id?[{id:s.id,xy:sample(ratio)}]:[]),...(s.to===id?[{id:s.id,xy:sample(1-ratio)}]:[])];
});
const minimumGap=arms=>Math.min(...arms.flatMap((a,i)=>arms.slice(i+1).map(b=>Math.hypot(a.xy[0]-b.xy[0],a.xy[1]-b.xy[1]))));

test('major paved branches fan apart instead of drawing two full-width roads on top of each other',()=>{
  const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  for(const id of ['bay-junction','track-alpine-junction','hill-gate']){
    assert.ok(minimumGap(armsAt(graph,id,17))>7.6,`${id} keeps overlapping 7m asphalt arms at 17m`);
  }
  for(const node of graph.junctions) {
    const source=WORLD_MAP_GRAPH.junctions.filter(x=>x.id===node.id);
    for(const direction of ['branches','reverseBranches']) {
      const expected=[...new Map(source.flatMap(x=>x[direction]??[]).map(b=>[`${b.edge}:${b.side}`,b])).values()];
      assert.deepEqual(node[direction]??[],expected,`${node.id} graph topology / actions`);
    }
  }
});

test('the paved junction clips a duplicated triangle but keeps an unrelated higher road',async()=>{
  const {createJunctionDeckClipper,pointOnStreetFan}=await import('../assets/world-junctions.js');
  const square=[[-3,0,-3,0,0],[3,0,-3,1,0],[3,0,3,1,1],[-3,0,3,0,1]];
  const hub={x:0,z:0,y:0,patch:square};
  const curb=createJunctionDeckClipper(hub);
  const flat=[[-2,0,-2,0,0],[2,0,-2,1,0],[0,0,2,.5,1]];
  assert.deepEqual(curb.clip(flat),[]);
  const bridge=flat.map(([x,_,z,u,v])=>[x,5,z,u,v]);
  assert.deepEqual(curb.clip(bridge),[bridge]);
  assert.equal(curb.height(0,0),0);
  assert.equal(curb.height(3.1,0),undefined);
  assert.equal(pointOnStreetFan(hub,2.95,2.95),true);
  assert.equal(pointOnStreetFan(hub,3.01,2.95),false);
});


test('synthetic bends preserve endpoint, logical length and rider profile',()=>{
  const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
  const original=graph.segments.map(leg=>({id:leg.id,from:leg.from,to:leg.to,length:leg.lengthMeters,
    profile:leg.elevationProfile,points:leg.mapPoints}));
  for(const leg of graph.segments.filter(leg=>leg.kind==='gpx-route')){
    const elevation=createElevationProfileSampler(leg.elevationProfile);
    const shared=createSharedRoadCorridor(leg.mapPoints,r=>elevation(r*leg.lengthMeters),sharedRoadOptionsFor(leg));
    if(shared.ranges.length)leg.sharedRoad=shared;
  }
  const changes=applyWorldConnectorDetours(graph);
  assert.deepEqual(changes.filter(change=>change.changed).map(change=>change.id),['tuesday-flanders-close','tuesday-border-close','leuven-city-close']);
  const flanders=changes.find(change=>change.id==='tuesday-flanders-close');
  assert.equal(flanders.after.owners['tuesday-flanders-route'],1);
  assert.ok(flanders.before.owners['tuesday-flanders-route']>flanders.after.owners['tuesday-flanders-route']);
  for(const [i,leg] of graph.segments.entries()){
    const old=original[i];
    assert.deepEqual([leg.id,leg.from,leg.to,leg.lengthMeters], [old.id,old.from,old.to,old.length]);
    assert.strictEqual(leg.elevationProfile,old.profile);
    assert.deepEqual([leg.mapPoints[0],leg.mapPoints.at(-1)],[old.points[0],old.points.at(-1)]);
    if(leg.kind==='gpx-route')assert.strictEqual(leg.mapPoints,old.points);
  }
  for(const [id,maxStraight] of Object.entries({'coast-to-track':310,'alpine-junction-to-stelvio-gate':220,
    'tuesday-flanders-close':450,'tuesday-border-close':1010})){
    const {mapPoints}=graph.segments.find(leg=>leg.id===id);
    assert.ok(measureConnectorStraightness(mapPoints).length<maxStraight,id);
  }
});


test('the authored Pienza loop bypasses the legacy closure roadbed adjustment',async()=>{
 const {connectPienzaRoadSurface}=await import('../assets/ride-surface.js');
 const profile=[[0,319],[100,330],[200,340]],points=[[0,0],[100,0],[200,0]];
 const link={id:'pienza-close',from:'low',to:'high',lengthMeters:200,mapPoints:points,elevationProfile:profile,pienzaAuthoredLoop:true};
 const route={id:'pienza-route',from:'high',to:'low',lengthMeters:200,mapPoints:[...points].reverse(),elevationProfile:[...profile].reverse()};
 connectPienzaRoadSurface([link,route],p=>{const target=p===profile?profile:profile;return m=>target[0][1]+(target.at(-1)[1]-target[0][1])*m/200;});
 assert.equal(link.surfaceElevation,undefined);
});
import { createWorldRoadLayout,connectBorderlandsRoadSurface,connectPienzaRoadSurface } from '../assets/ride-surface.js';
import { connectWorldCrossingHeights } from '../assets/world-crossing-heights.js';
import { connectStreetFanLevels } from '../assets/world-junctions.js';
import { buildBorderlandsBridge } from '../assets/world-crossing-bridge.js';

test('Borderlands smooth closing approaches join the physical road tangent and retain a real cleared bridge',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),map=new WeakMap();
 const heightAt=(p,s)=>{if(!map.has(p))map.set(p,createElevationProfileSampler(p));return map.get(p)(s);};
 for(const edge of graph.segments.filter(e=>e.kind==='gpx-route')){
  const shared=createSharedRoadCorridor(edge.mapPoints,r=>heightAt(edge.elevationProfile,r*edge.lengthMeters),sharedRoadOptionsFor(edge));if(shared.ranges.length)edge.sharedRoad=shared;
 }
 const rec=graph.segments.find(e=>e.id==='tuesday-border-route'),close=graph.segments.find(e=>e.id==='tuesday-border-close');
 const original=JSON.stringify(rec.elevationProfile);applyWorldConnectorDetours(graph);connectPienzaRoadSurface(graph.segments,heightAt);connectBorderlandsRoadSurface(graph.segments,heightAt);connectWorldCrossingHeights(graph.segments,heightAt);connectStreetFanLevels(graph,heightAt);
 const rs=r=>{const p=rec.sharedRoad.sample(r);return[p.x,p.z]},cs=createPolylineSampler(close.mapPoints),L=routePolylineLength(close.mapPoints);
 const diff=(a,b,c,d)=>{const x=b[0]-a[0],z=b[1]-a[1],u=d[0]-c[0],v=d[1]-c[1];return Math.abs(Math.atan2(x*v-z*u,x*u+z*v))*180/Math.PI;};
 assert.ok(diff(rs(1-1/rec.lengthMeters),rs(1),cs(0),cs(1/L))<10,'connector departure follows incoming tangent');
 assert.ok(diff(cs(1-1/L),cs(1),rs(0),rs(1/rec.lengthMeters))<10,'lap seam follows outgoing tangent');
 assert.equal(JSON.stringify(rec.elevationProfile),original);
 assert.equal(rec.lengthMeters,30240);assert.equal(close.lengthMeters,3648);
 const layouts=new Map([rec,close].map(edge=>[edge.id,createWorldRoadLayout(edge,heightAt)]));
 const bridge=buildBorderlandsBridge(layouts,()=>190);
 assert.ok(bridge?.headroom>=4,'actual redesigned crossing has safe clearance');
 assert.ok(bridge.supports.every(s=>s.clearance>4.65));
 assert.ok(bridge.crossing.lower>17545&&bridge.crossing.lower<17580);
});
