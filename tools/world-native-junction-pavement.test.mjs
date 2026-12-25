import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {connectStreetFanLevels,mergeStreetFanPavement} from '../assets/world-junctions.js';
import {createWorldRoadLayout,WORLD_ROAD_LIFT} from '../assets/ride-surface.js';
import {makeRoadSamples} from '../assets/world-roadbed.js';
import {fitNativeJunctionRoadbeds} from '../assets/native-junction-roadbed.mjs';
import {createRigidRegionFrame} from '../assets/native-loop-region.mjs';

const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),cache=new WeakMap();
const height=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m);};
const original=graph.segments.filter(s=>s.nativeRouteSection).map(s=>JSON.stringify(s.elevationProfile));
const hubs=connectStreetFanLevels(graph,height);
const near=(a,b,tolerance=1e-4)=>assert.ok(Math.abs(a-b)<tolerance,`${a} versus ${b}`);

test('native junctions meet on one pavement and retain measured elevations away from the join',()=>{
 for(const id of ['alpine-valley-a','leckhampton-b']){
  const hub=hubs.get(id);assert.ok(hub);
  for(const segment of graph.segments.filter(s=>s.from===id||s.to===id)){
   const layout=createWorldRoadLayout(segment,height),atStart=segment.from===id;
   for(const d of [0,2,4]){
    const r=atStart?d/layout.mapLength:1-d/layout.mapLength,row=layout.row(r);
    near(row.a[1],hub.y);near(row.b[1],hub.y);
   }
   if(segment.nativePoseAt){
    const ratio=.5,row=layout.row(ratio);
    near((row.a[1]+row.b[1])/2,segment.nativePoseAt(ratio*segment.lengthMeters).y+WORLD_ROAD_LIFT);
   }
  }
 }
 assert.deepEqual(graph.segments.filter(s=>s.nativeRouteSection).map(s=>JSON.stringify(s.elevationProfile)),original);
});

test('the extended Pienza approach stays level through the coast fork and clips overlapping pavement',()=>{
 const hub=hubs.get('bay-junction'),edge=graph.segments.find(s=>s.id==='bay-to-pienza-high');
 const layout=createWorldRoadLayout(edge,height);
 for(const m of [30,70,100,145]){
  const row=layout.row(m/layout.mapLength);near(row.a[1],hub.y);near(row.b[1],hub.y);
 }
 const r=400/layout.mapLength;
 near((layout.row(r).a[1]+layout.row(r).b[1])/2,height(edge.elevationProfile,r*edge.lengthMeters)+WORLD_ROAD_LIFT);
 const layouts=new Map(graph.segments.filter(s=>s.from===hub.id||s.to===hub.id).map(s=>[s.id,createWorldRoadLayout(s,height)]));
 const clips=new Map();mergeStreetFanPavement(layouts,new Map([[hub.id,hub]]),clips);
 const clip=clips.get(edge.id);assert.ok(clip?.isSeam(70/layout.mapLength));
 const area=p=>Math.abs(p.reduce((sum,a,i)=>{const b=p[(i+1)%p.length];return sum+a[0]*b[2]-b[0]*a[2];},0))/2;
 let removed=0;
 for(let m=35;m<140;m+=2){
  const a=layout.row(m/layout.mapLength),b=layout.row((m+2)/layout.mapLength);
  for(const tri of [[a.a,a.b,b.a],[a.b,b.b,b.a]])removed+=area(tri)-clip.clip((m+2)/layout.mapLength,tri).reduce((n,p)=>n+area(p),0);
 }
 assert.ok(removed>1,`overlap removed ${removed}`);
});

test('native terrain samples follow the rendered elevation and never bridge disconnected roads',()=>{
 const segment={id:'native',kind:'gpx-route',lengthMeters:100,mapPoints:[[0,0],[100,0]],nativeStationSamples:[[0],[50],[100]],
  nativePoseAt:m=>({x:m,y:12,z:0,tx:1,tz:0}),surfaceElevation:r=>7+r};
 const points=makeRoadSamples([segment],()=>0);
 assert.deepEqual(points.map(p=>p.y),[7,7.5,8]);
 const frame=createRigidRegionFrame({x:20,z:30,rotationRad:Math.PI/2});
 const heights=new Float32Array(51*51).fill(10);
 const samples=[...[-35,-15].map(x=>frame.toWorld({x,y:2,z:0,tx:1,tz:0,segmentId:'a'})),
  ...[15,35].map(x=>frame.toWorld({x,y:2,z:0,tx:1,tz:0,segmentId:'b'}))];
 const result=fitNativeJunctionRoadbeds(heights,50,100,samples,['a','b'],frame);
 assert.ok(result.changed>0);assert.ok(heights[25*51+15]<3);
 assert.equal(heights[25*51+25],10);
});
