import test from 'node:test';
import assert from 'node:assert/strict';
import {MARKET_WALK,marketWalkSeconds,marketWalkPose,marketWalkAnchor,allowsMarketWalkStart,marketWalkFeet} from '../assets/landscape-objects/herriot/rare-pedestrian-pilot.mjs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {compileWorldCircuit} from '../assets/world-circuits.js';
import {HERRIOT_CIRCUITS} from '../assets/james-herriot-itineraries.mjs';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),edgeInfo=id=>graph.segments.find(e=>e.id===id);
test('exact forward/reverse course identity; no other itinerary',()=>{
 for(const c of HERRIOT_CIRCUITS){const route=compileWorldCircuit(graph,c),anchor=marketWalkAnchor(route,edgeInfo);if(c.id==='herriot-swaledale'){assert.equal(anchor,271)}else if(c.id==='herriot-swaledale-reverse'){assert.ok(Math.abs(anchor-(route.distanceMeters-271))<.001)}else assert.equal(anchor,null);assert.equal(marketWalkAnchor({...route,recordKey:'unknown'},edgeInfo),null)}
});
test('QA-only solo gate and clear hidden staged actor / time margin',()=>{
 const session={mode:'single',activity:'free-ride',peloton:false,pacers:false,live:false,paused:false,race:false};const fixture={qa:true,session,distance:60,speed:4,lap:1,graphicsDetail:85,stagedHidden:true,clear:true,alreadySeen:false,occupied:false};
 assert.ok(allowsMarketWalkStart(fixture));for(const patch of [{qa:false},{speed:7},{speed:0},{distance:30},{distance:61},{lap:2},{stagedHidden:false},{clear:false},{alreadySeen:true},{occupied:true},{graphicsDetail:20}])assert.equal(allowsMarketWalkStart({...fixture,...patch}),false);
 for(const field of ['peloton','pacers','live','paused','race'])assert.equal(allowsMarketWalkStart({...fixture,session:{...session,[field]:true}}),false);
 assert.equal(allowsMarketWalkStart({...fixture,session:{...session,pacers:undefined}}),false);assert.equal(allowsMarketWalkStart({...fixture,session:{...session,activity:'time-trial'}}),false);
});
test('continuous actual direction with smooth start, stop and no extrapolation',()=>{
 const first=marketWalkPose(0),last=marketWalkPose(marketWalkSeconds);assert.equal(first.speed,0);assert.equal(last.speed,0);assert.ok(Math.hypot(last.x-MARKET_WALK.b.x,last.z-MARKET_WALK.b.z)<1e-8);let prev=first;
 for(let t=.01;t<marketWalkSeconds;t+=.01){const p=marketWalkPose(t);assert.ok(p.distance>=prev.distance&&p.distance-prev.distance<=.012501);assert.ok(p.speed<=1.25);prev=p;}
 assert.equal(marketWalkPose(-.01),null);assert.equal(marketWalkPose(marketWalkSeconds+.01),null);
});
test('actual sole sampler rejects missing surfaces and discontinuity, no fabricated heights',()=>{
 const p=marketWalkPose(1);assert.equal(marketWalkFeet(p,.3,()=>null),null);const flat=marketWalkFeet(p,.3,()=>({y:12}));assert.deepEqual(flat.footY,{L:0,R:0});let index=0;assert.equal(marketWalkFeet(p,.3,()=>({y:index++===2?12.04:12})),null);
});
