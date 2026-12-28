import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createWorldRouteRuntime,createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {connectStreetFanLevels,mergeStreetFanPavement} from '../assets/world-junctions.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {createExpeditionJunctionTrajectory} from '../assets/expedition-junction-trajectory.mjs';
const ids=['east-bay-to-pine-trailhead','pine-trailhead-to-hill'],node='pine-trailhead';
const angle=(a,b,c)=>{const u=[b.x-a.x,b.z-a.z],v=[c.x-b.x,c.z-b.z],theta=Math.abs(Math.atan2(u[0]*v[1]-u[1]*v[0],u[0]*v[0]+u[1]*v[1]));return {degrees:theta*180/Math.PI,radius:theta>1e-8?(Math.hypot(...u)+Math.hypot(...v))/(2*theta):Infinity};};
test('Pine Trailhead paved through-connector both directions follows existing road with no contact fallback or source change',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),source=JSON.stringify(graph),cache=new WeakMap(),h=(p,d)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(d);},hubs=connectStreetFanLevels(graph,h),layouts=new Map(),clippers=new Map();
 for(const e of graph.segments.filter(e=>e.from===node||e.to===node))layouts.set(e.id,createWorldRoadLayout(e,h));mergeStreetFanPavement(layouts,hubs,clippers);const surface=createWorldRideSurface(layouts,{clippers,aprons:hubs});
 const edge=id=>graph.segments.find(e=>e.id===id);
 const make=(a,b,finite=false)=>{const e=edge(a),direction=e.to===node?'forward':'reverse',start=direction==='forward'?e.from:e.to;return createWorldRouteRuntime({graph:{...graph,startSegments:{...graph.startSegments,[start]:a}},startNodeId:start,direction,...(finite?{finite:true,itinerary:[{edgeId:a,fromNodeId:start,reverse:direction==='reverse'}]}:{})});};
 for(const [a,b] of [ids,ids.slice().reverse()]){const e=edge(a),out=edge(b),rt=make(a,b),singleA=make(a,b,true),outDir=out.from===node?'forward':'reverse',singleB=createWorldRouteRuntime({graph,startNodeId:node,direction:outDir,finite:true,itinerary:[{edgeId:b,fromNodeId:node,reverse:outDir==='reverse'}]});const n=e.lengthMeters;
  const rawAt=m=>m<=n?singleA.sampleAt(m):singleB.sampleAt(m-n);
  const original=angle(rawAt(n-.05),rawAt(n),rawAt(n+.05));assert(original.degrees>40);
  rt.advance(n-40);const choice=rt.getState().junction.choices.find(c=>c.edgeId===b);assert(choice);assert(rt.selectNextBranch(choice.choiceId,node));let checks=0,fallback=0,axle=0,maxYaw=0,minR=Infinity;
  const poses=[];for(let i=0;i<=360;i++){const m=n-9+i*.05,ref=rt.sampleSurfaceAt(m),p=rt.sampleAt(m),base=rawAt(m);poses.push(p);assert(Math.abs(p.y-base.y)<1e-7);assert.equal(p.segmentProgressMeters,base.segmentProgressMeters);for(const lane of [-1.85,0,1.85]){const fit={},c=surface.sample(ref,lane,{});assert(Number.isFinite(c?.y));if(ref.expeditionTurn&&!c.expeditionTurn)fallback++;if(!surface.fitBicycle(ref,lane,1,fit,x=>[rt.sampleSurfaceAt(m-x),rt.sampleSurfaceAt(m+x)])||fit.laneUsed!==lane)axle++;checks++;}}
  for(let i=1;i<poses.length-1;i++){const a=angle(poses[i-1],poses[i],poses[i+1]);maxYaw=Math.max(maxYaw,a.degrees);minR=Math.min(minR,a.radius);}
  assert(maxYaw<.3);assert(minR>10);assert.equal(fallback,0);assert.equal(axle,0);assert.equal(checks,1083);rt.advance(56);assert.equal(rt.getState().segmentId,b);assert.equal(e.lengthMeters,a===ids[0]?2500:4800);assert.equal(out.lengthMeters,b===ids[0]?2500:4800);console.log({a,b,beforeYaw:original.degrees,afterYaw:maxYaw,minR,checks,fallback,axle});
 }
 assert.equal(JSON.stringify(buildWorldRouteGeometry(WORLD_MAP_GRAPH)),source);
});
test('Pine trajectory refuses changed authored anchor and does not smooth the MTB loop',()=>{
 const bad={edgeId:ids[0],lengthMeters:2500,samplePosition:t=>[t,0]},other={edgeId:ids[1],lengthMeters:4800,samplePosition:t=>[1,t]};assert.equal(createExpeditionJunctionTrajectory(bad,other,node),null);
 const g=buildWorldRouteGeometry(WORLD_MAP_GRAPH),a=g.segments.find(e=>e.id==='pine-hollow-mtb'),rt=createWorldRouteRuntime({graph:{...g,startSegments:{...g.startSegments,[node]:a.id}},startNodeId:node,direction:'forward'});rt.advance(a.lengthMeters-40);const pick=rt.getState().junction.choices.find(c=>c.edgeId===ids[1]);assert(pick);assert(rt.selectNextBranch(pick.choiceId,node));assert(!rt.sampleSurfaceAt(a.lengthMeters-.25).expeditionTurn);
});

test('finite combined ride uses same paved through-turn and keeps exact station total',()=>{
 const g=buildWorldRouteGeometry(WORLD_MAP_GRAPH),find=id=>g.segments.find(e=>e.id===id);
 for(const [a,b] of [ids,ids.slice().reverse()]){const one=find(a),two=find(b),start=one.to===node?one.from:one.to,reverse=one.from===node,rt=createWorldRouteRuntime({graph:g,startNodeId:start,direction:reverse?'reverse':'forward',finite:true,itinerary:[{edgeId:a,fromNodeId:start,reverse},{edgeId:b,fromNodeId:node,reverse:two.to===node}]});
 assert(rt.sampleSurfaceAt(one.lengthMeters-1).expeditionTurn);assert(rt.sampleSurfaceAt(one.lengthMeters+1).expeditionTurn);const expected=one.lengthMeters+two.lengthMeters;rt.advance(expected);assert(rt.getState().finished);assert.equal(rt.getState().progressMeters,expected);}
});
