import test from 'node:test';
import assert from 'node:assert/strict';
import {analyseRouteRetracing,removeExactRetracing} from '../outdoor-routing/retracing.mjs';
import {calculateOutdoorRoutes} from '../outdoor-routing/core.mjs';
import {destination,distanceMeters} from '../../../assets/outdoor-routing-model.mjs';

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

test('removes exact reversed edges and preserves real loops and full out-and-back trips',()=>{
 const [a,b,c,d,e]=line([0,0],[100,0],[200,0],[300,0],[100,100]);
 assert.deepEqual(removeExactRetracing([a,b,c,d,c,b,e]),[a,b,e]);
 assert.deepEqual(removeExactRetracing([a,b,c,e,a]),[a,b,c,e,a]);
 const outAndBack=[a,b,c,b,a];assert.deepEqual(removeExactRetracing(outAndBack),outAndBack);
 const near=destination(b,.002,0);assert.deepEqual(removeExactRetracing([a,b,c,near,e]),[a,b,c,near,e]);
 const otherLevel=[...b,12];assert.deepEqual(removeExactRetracing([a,[...b,0],c,otherLevel,e]),[a,[...b,0],c,otherLevel,e]);
});

test('automatically planned loops discard exact spurs and recalculate metrics',async()=>{
 const fetchImpl=async url=>{
  const p=new URL(url).searchParams.get('lonlats').split('|').map(v=>v.split(',').map(Number));
  const tip=destination(p[1],.45,80);
  return Response.json({type:'Feature',geometry:{type:'LineString',coordinates:[p[0],p[1],tip,p[1],p[2],p[3]]}});
 };
 const result=await calculateOutdoorRoutes({mode:'loop',points:[origin],profile:'road',avoidFerries:true,
  speedKmh:25,sendToRouter:true,targetKm:50,wind:'any'},{fetchImpl});
 assert.ok(result.routes.length>0&&result.routes.every(r=>r.retracedMeters===0));
 assert.ok(!result.warning.includes('heen en terug'));
});

test('retries a loop with a shifted generated waypoint and prefers the cleaner route',async()=>{
 const calls=[];let base;
 const fetchImpl=async url=>{
  const points=new URL(url).searchParams.get('lonlats').split('|').map(p=>p.split(',').map(Number));
  calls.push(points);
  if(calls.length===1)base=destination(points[1],.45,260);
  const coordinates=calls.length===1?[points[0],base,points[1],destination(base,.002,0),points[2],points[3]]:points;
  return Response.json({type:'Feature',geometry:{type:'LineString',coordinates}});
 };
 const result=await calculateOutdoorRoutes({mode:'loop',points:[origin],profile:'road',avoidFerries:true,
  speedKmh:25,sendToRouter:true,targetKm:50,wind:'any'},{fetchImpl});
 assert.ok(calls.length>=2&&calls.length<=5);
 assert.ok(distanceMeters(calls[0][1],calls[1][1])>300);
 assert.ok(distanceMeters(calls[1][1],base)<100);
 assert.ok(result.routes.length>0&&result.routes.every(r=>r.retracedMeters===0),JSON.stringify(result.routes.map(r=>r.retracedMeters)));
 assert.ok(result.routes.every(r=>!('retracing' in r)));
});

test('corrects the target distance when a routed loop is longer than expected',async()=>{
 const calls=[];
 const fetchImpl=async url=>{
  const points=new URL(url).searchParams.get('lonlats').split('|').map(p=>p.split(',').map(Number));
  calls.push(points);
  const coordinates=calls.length===1?[points[0],destination(points[0],38,180),...points.slice(1)]:points;
  return Response.json({type:'Feature',geometry:{type:'LineString',coordinates}});
 };
 await calculateOutdoorRoutes({mode:'loop',points:[origin],profile:'road',avoidFerries:true,
  speedKmh:25,sendToRouter:true,targetKm:50,wind:'any'},{fetchImpl});
 assert.ok(calls.length>=2&&calls.length<=5);
 const before=distanceMeters(origin,calls[0][1]),after=distanceMeters(origin,calls[1][1]);
 assert.ok(after<before*.9&&after>=before*.64);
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
