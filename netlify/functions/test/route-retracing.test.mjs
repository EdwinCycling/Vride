import test from 'node:test';
import assert from 'node:assert/strict';
import {analyseRouteRetracing} from '../outdoor-routing/retracing.mjs';
import {calculateOutdoorRoutes} from '../outdoor-routing/core.mjs';
import {destination} from '../../../assets/outdoor-routing-model.mjs';

const origin=[4.4,52.07],earth=6371008.8,rad=Math.PI/180;
const xy=(x,y)=>[origin[0]+x/(earth*rad*Math.cos(origin[1]*rad)),origin[1]+y/(earth*rad)];
const line=(...points)=>points.map(([x,y])=>xy(x,y));

test('detects an out-and-back spur even with sparse, uneven route points',()=>{
 const q=analyseRouteRetracing(line([0,0],[40,0],[100,0],[100,0],[67,0],[0,0],[0,100]));
 assert.ok(q.retracedMeters>=70,JSON.stringify(q));assert.equal(q.spurCount,1);
 assert.ok(q.spurs[0].meters>=70);assert.ok(Math.abs(q.spurs[0].turn[0]-xy(100,0)[0])<.0002);
});

test('does not flag crossings, normal loops or distinct parallel roads',()=>{
 for(const path of [line([0,0],[100,0],[100,100],[0,100],[0,0]),
  line([0,0],[100,0],[100,25],[0,25],[0,0]),
  line([0,0],[100,100],[0,100],[100,0])]){
  assert.equal(analyseRouteRetracing(path).retracedMeters,0);
 }
});

test('handles a spur across the antimeridian and repeated points',()=>{
 const q=analyseRouteRetracing([[179.999,0],[-179.999,0],[-179.999,0],[179.999,0]]);
 assert.ok(q.retracedMeters>150,JSON.stringify(q));
 assert.equal(analyseRouteRetracing([[4,52],[4,52]]).retracedMeters,0);
});

test('retries a loop with a shifted generated waypoint and prefers the cleaner route',async()=>{
 const calls=[];
 const fetchImpl=async url=>{
  const points=new URL(url).searchParams.get('lonlats').split('|').map(p=>p.split(',').map(Number));
  calls.push(points);
  const coordinates=calls.length===1?[points[0],points[1],destination(points[1],.45,80),points[1],points[2],points[3]]:points;
  return Response.json({type:'Feature',geometry:{type:'LineString',coordinates}});
 };
 const result=await calculateOutdoorRoutes({mode:'loop',points:[origin],profile:'road',avoidFerries:true,
  speedKmh:25,sendToRouter:true,targetKm:50,wind:'any'},{fetchImpl});
 assert.ok(calls.length>=2&&calls.length<=4);
 assert.ok(Math.abs(calls[0][1][0]-calls[1][1][0])>1e-5||Math.abs(calls[0][1][1]-calls[1][1][1])>1e-5);
 assert.ok(result.routes.length>0&&result.routes.every(r=>r.retracedMeters===0),JSON.stringify(result.routes.map(r=>r.retracedMeters)));
 assert.ok(result.routes.every(r=>!('retracing' in r)));
});

test('keeps explicit via points and reports unavoidable retracing',async()=>{
 const points=line([0,0],[200,0],[0,0]);let calls=0;
 const fetchImpl=async url=>{
  calls++;const sent=new URL(url).searchParams.get('lonlats').split('|').map(p=>p.split(',').map(Number));
  assert.deepEqual(sent,points);
  return Response.json({type:'Feature',geometry:{type:'LineString',coordinates:sent}});
 };
 const result=await calculateOutdoorRoutes({mode:'via',points,profile:'road',avoidFerries:true,speedKmh:25,sendToRouter:true},{fetchImpl});
 assert.equal(calls,1);assert.ok(result.routes[0].retracedMeters>150);assert.match(result.warning,/heen en terug/);
});
