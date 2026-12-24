import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import * as bridge from '../assets/tuscan-connector-viaduct.mjs';
const upper='border-start-to-pienza-low',lower='border-finish-to-pienza-low';
const points=[...Array.from({length:161},(_,i)=>({x:-400+5*i,y:300,z:0,tx:1,tz:0,kind:'gpx-connector',segmentId:upper,segmentProgressMeters:12400+5*i})),...Array.from({length:41},(_,i)=>({x:-160,y:275,z:-100+5*i,tx:0,tz:1,kind:'gpx-connector',segmentId:lower,segmentProgressMeters:6200+5*i})),...Array.from({length:41},(_,i)=>({x:290,y:275,z:-100+5*i,tx:0,tz:1,kind:'gpx-connector',segmentId:lower+'-other',segmentProgressMeters:6200+5*i}))];
test('adds load-bearing viaduct only over certified grade-separated crossing, retaining lower road clearance',()=>{
 const ground=(x,z)=>275;const snapshot=JSON.stringify(points),result=bridge.buildTuscanViaducts({samples:points,index:makeRoadIndex(points),groundHeight:ground});
 assert.ok(result.length===1);const v=result[0];assert.ok(v.deck.length>0&&v.piers.length>0&&v.parapets.length>0);assert.ok(v.maxUnsupportedSpan<60);
 assert.equal(JSON.stringify(points),snapshot);for(const p of v.pierCenters){assert.ok(Math.abs(p.x+160)>7.5);assert.ok(Math.abs(p.x-290)>7.5);assert.ok(p.bottom<=ground(p.x,p.z)-.25);assert.ok(p.top>299);}
 assert.ok(v.headroom>20);
});
test('does not emit any bridge or replace earth when the lower road is not grade separated',()=>{
 const changed=points.map(p=>p.segmentId===lower?{...p,y:298.5}:p);
 assert.equal(bridge.buildTuscanViaducts({samples:changed,index:makeRoadIndex(changed),groundHeight:()=>275}).length,0);
});
test('places piers immediately before and after an oblique crossing rather than rejecting a valid short bridge span',()=>{
 const upperRoad=points.filter(p=>p.segmentId===upper),angle=.30,diag=Array.from({length:101},(_,i)=>({x:-130+(i-50)*3*Math.cos(angle),z:(i-50)*3*Math.sin(angle),y:275,tx:Math.cos(angle),tz:Math.sin(angle),kind:'gpx-connector',segmentId:lower,segmentProgressMeters:6200+i*3}));
 const road=[...upperRoad,...diag],v=bridge.buildTuscanViaducts({samples:road,index:makeRoadIndex(road),groundHeight:()=>275});assert.equal(v.length,1);assert.ok(v[0].maxUnsupportedSpan<=60);
});
