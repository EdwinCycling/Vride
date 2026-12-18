import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_GPX_ROUTES} from '../assets/world-gpx-route-data.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createWorldRouteRuntime,createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {createSharedRoadCorridor,sharedRoadOptionsFor} from '../assets/road-corridor.js';
test('the Pienza forward route bypasses the reversal, keeps its old endpoints and climbs, and returns to the start',()=>{
 const original=WORLD_GPX_ROUTES.find(r=>r.id==='pienza');
 const g=buildWorldRouteGeometry(WORLD_MAP_GRAPH),c=compileWorldCircuit(g,WORLD_CIRCUITS.find(a=>a.id==='pienza'));
 const r=createWorldRouteRuntime({graph:g,startNodeId:c.start,itinerary:c.legs});
 const edge=g.segments.find(a=>a.id==='pienza-route');
 assert.equal(original.lengthMeters,27563);
 assert.ok(c.distanceMeters>17000&&c.distanceMeters<18500);
 assert.ok(c.ascentMeters>450);
 const head=s=>{ const a=r.sampleAt(s-4),b=r.sampleAt(s+4); return Math.atan2(b.x-a.x,-(b.z-a.z))*180/Math.PI;};
 const separation=(a,b)=>Math.abs(((a-b+540)%360)-180);
 for(let d=20;d<edge.lengthMeters-20;d+=2) assert.ok(separation(head(d-10),head(d+10))<95,'excessive heading change at '+d);
 for(let d=15100;d<15600;d+=5) assert.ok(Math.abs((r.sampleAt(d+10).y-r.sampleAt(d-10).y)*5)<10,'splice grade spike at '+d);
 const start=r.sampleAt(0),finish=r.sampleAt(c.distanceMeters);
 assert.ok(Math.hypot(start.x-finish.x,start.z-finish.z)<.01);
 assert.equal(sharedRoadOptionsFor(edge).calibratedReplays.length,1);
 const height=createElevationProfileSampler(edge.elevationProfile);
 edge.sharedRoad=createSharedRoadCorridor(edge.mapPoints,ratio=>height(ratio*edge.lengthMeters),sharedRoadOptionsFor(edge));
 const layout=createWorldRoadLayout(edge,(_,metres)=>height(metres));
 const surface=createWorldRideSurface(new Map([[edge.id,layout]]));
 let last=null;
 for(let d=15120;d<15500;d++) {
   const ref=r.sampleSurfaceAt(d);
   for(const lane of [-1.75,0,1.75]){
     const sample=surface.sample(ref,lane);
     assert.ok(sample,'road contact for lane '+lane+' at '+d);
     assert.ok(Math.abs(surface.heightAt(sample,sample.x,sample.z,sample.y)-sample.y)<.01);
     if(lane===0){
       if(last) assert.ok(Math.abs(sample.y-last.y)<.32,'optical vertical jump at '+d+': '+Math.abs(sample.y-last.y));
       last=sample;
     }
   }
 }
});
