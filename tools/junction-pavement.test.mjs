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
  assert.deepEqual(changes.filter(change=>change.changed).map(change=>change.id),['pienza-to-leuven','tuesday-flanders-close','tuesday-border-close','leuven-city-close']);
  assert.equal(changes[0].after.owners['stelvio-valley-return'],undefined);
  assert.ok(changes[0].before.owners['stelvio-valley-return']>0);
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


test('Pienza shares only the near-level touching shoulder, never a higher bridge',async()=>{
  const {connectOwnedPienzaApproach}=await import('../assets/world-junctions.js');
  const owner=makeRoadSeamClipper({isSeam:()=>false,length:100},[{from:0,to:1,steps:1}],
    ratio=>[[-3,0,ratio*10,0,0],[3,0,ratio*10,1,1]]);
  const lengthMeters=7056, id='pienza-to-leuven';
  const clippers=new Map([['pienza-route',owner]]);
  connectOwnedPienzaApproach(new Map([[id,{segment:{id,lengthMeters}}]]),clippers);
  const joined=clippers.get(id), under=[[0,-.12,2,0,0],[1,-.12,3,1,1],[-1,-.12,3,0,1]];
  assert.deepEqual(joined.clip(11/lengthMeters,under),[]);
  assert.equal(joined.surfaceHeight(0,2.4,-.12),0);
  assert.deepEqual(joined.clip(5/lengthMeters,under),[under]);
  assert.deepEqual(joined.clip(32/lengthMeters,under),[under]);
  const bridge=under.map(([x,_,z,u,v])=>[x,4,z,u,v]);
  assert.deepEqual(joined.clip(11/lengthMeters,bridge),[bridge]);
  assert.equal(joined.surfaceHeight(0,2.4,4),undefined);
});
