import test from 'node:test';
import assert from 'node:assert/strict';
import {allowSnowridgeJunctionReflector,roadsideCandidates} from '../assets/world-roadside.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {harmonizeWorldRouteElevations} from '../assets/world-elevation-harmonize.mjs';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {connectStreetFanLevels} from '../assets/world-junctions.js';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),map=new WeakMap();harmonizeWorldRouteElevations(graph);
const h=(p,m)=>{if(!map.has(p))map.set(p,createElevationProfileSampler(p));return map.get(p)(m)};
const hubs=connectStreetFanLevels(graph,h),pts=makeRoadSamples(graph.segments.filter(e=>!e.mountainCatalogueManaged),h),index=makeRoadIndex(pts);
for(const n of [0,3])test(`Snowridge n${n} removes only overlapping endpoint-marker groups in existing fan`,()=>{
 const hub=hubs.get('scenicloop-snowridge-n'+n);let throat=0,kept=0;
 for(const road of roadsideCandidates(pts,hub.x,hub.z,380))for(const side of [-1,1]){
  const px=road.x-road.tz*side*5.1,pz=road.z+road.tx*side*5.1,near=index.nearest(px,pz);
  if(!near||near.d<4)continue;
  const visible=allowSnowridgeJunctionReflector(road,hubs,px,pz),d=Math.hypot(road.x-hub.x,road.z-hub.z);
  if(d<5){assert.equal(visible,false);throat++;}
  if(d>40&&d<100){assert.equal(visible,true);kept++;}
 }
 assert.ok(throat>=4&&kept>=4);
});
test('absence of audited fan or elevated foreign road preserves existing marker behavior',()=>{
 const h=hubs.get('scenicloop-snowridge-n3'),road={x:h.x,z:h.z,y:h.y+6,segmentId:'foreign-bridge'};
 assert.equal(allowSnowridgeJunctionReflector(road,null,h.x,h.z),true);
 assert.equal(allowSnowridgeJunctionReflector(road,hubs,h.x,h.z),true);
});
