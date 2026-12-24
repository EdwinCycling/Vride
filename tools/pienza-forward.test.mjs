import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_GPX_ROUTES} from '../assets/world-gpx-route-data.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createWorldRouteRuntime,createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {createSharedRoadCorridor,sharedRoadOptionsFor} from '../assets/road-corridor.js';
test('Pienza is one new single loop with original GPX retained and the intended climb ascent',()=>{
 const original=WORLD_GPX_ROUTES.find(r=>r.id==='pienza');
 const g=buildWorldRouteGeometry(WORLD_MAP_GRAPH),c=compileWorldCircuit(g,WORLD_CIRCUITS.find(a=>a.id==='pienza'));
 assert.equal(original.lengthMeters,27563);
 assert.equal(c.start,'pienza-finish');
 assert.ok(c.distanceMeters>19000&&c.distanceMeters<25000);
 assert.ok(c.ascentMeters>=230&&c.ascentMeters<=250);
 const edges=g.segments.filter(e=>['pienza-route','pienza-close'].includes(e.id));
 assert.equal(edges.length,2);
 const layouts=new Map(edges.map(edge=>{
   const height=createElevationProfileSampler(edge.elevationProfile);
   return [edge.id,createWorldRoadLayout(edge,(_,metres)=>height(metres))];
 }));
 const surface=createWorldRideSurface(layouts);
 for(const id of ['pienza','pienza-reverse']){
   const route=compileWorldCircuit(g,WORLD_CIRCUITS.find(a=>a.id===id));
   const runtime=createWorldRouteRuntime({graph:g,startNodeId:route.start,itinerary:route.legs});
   const begin=runtime.sampleAt(0),finish=runtime.sampleAt(route.distanceMeters);
   assert.ok(Math.hypot(begin.x-finish.x,begin.z-finish.z)<.01);
   assert.ok(Math.abs(begin.y-finish.y)<.01);
   const head=s=>{const a=runtime.sampleAt(Math.max(0,s-4)),b=runtime.sampleAt(s+4);return Math.atan2(b.x-a.x,-(b.z-a.z))*180/Math.PI;};
   const separation=(a,b)=>Math.abs(((a-b+540)%360)-180);
   for(let d=20;d<route.distanceMeters-20;d+=2){
     assert.ok(separation(head(d-10),head(d+10))<95,'excessive heading change at '+id+' '+d);
     assert.ok(Math.abs((runtime.sampleAt(d+10).y-runtime.sampleAt(d-10).y)*5)<14,'grade spike at '+id+' '+d);
   }
   for(let d=25;d<route.distanceMeters-25;d+=25){
     const ref=runtime.sampleSurfaceAt(d);
     for(const lane of [-1.75,0,1.75]){
       const sample=surface.sample(ref,lane);
       assert.ok(sample,'road contact for '+id+' lane '+lane+' at '+d);
       assert.ok(Math.abs(surface.heightAt(sample,sample.x,sample.z,sample.y)-sample.y)<.01);
     }
   }
 }
});
