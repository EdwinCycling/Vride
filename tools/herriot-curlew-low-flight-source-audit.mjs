import fs from 'node:fs';
import {createPlacementPlan} from '../assets/landscape-objects/placement-coordinator.mjs';
import {roadHalfWidthForKind,makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {herriotRelief,shapeHerriotRoadHeight,HERRIOT_BOUNDS} from '../assets/james-herriot-terrain.mjs';
import {shapeHerriotPadHeight,HERRIOT_PADS} from '../assets/james-herriot-pads.mjs';
import {planHabitatStations} from '../assets/landscape-habitats.js';
import {herriotCrossingFrames,herriotWaterProtection,shapeBeckHeight} from '../assets/james-herriot-water.mjs';
import {curlewFlightPose,CURLEW_FLIGHT as F} from '../assets/landscape-objects/herriot/curlew-overflight-pilot.mjs';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),map=new Map(),sampleHeight=(p,m)=>{if(!map.has(p))map.set(p,createElevationProfileSampler(p));return map.get(p)(m);};
const edges=graph.segments.filter(e=>e.id.startsWith('herriot-')&&!e.logicalOnly),samples=makeRoadSamples(graph.segments,sampleHeight),physical=samples.filter(p=>p.segmentId.startsWith('herriot-')),roads=makeRoadIndex(samples),frames=herriotCrossingFrames(samples);
const shaped=(x,z)=>shapeHerriotRoadHeight(x,z,frames.reduce((h,f)=>shapeBeckHeight(f,x,z,h),shapeHerriotPadHeight(x,z,herriotRelief(x,z))),roads.nearest,samples);
function ground(x,z){let hi=shaped(x,z);for(const step of [58,65.21739130434783,125]){const i=Math.floor((x+20000)/step),j=Math.floor((z+20000)/step),bx=-20000+i*step,bz=-20000+j*step,u=(x-bx)/step,v=(z-bz)/step,a=shaped(bx,bz),b=shaped(bx,bz+step),c=shaped(bx+step,bz+step),d=shaped(bx+step,bz),q=u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);hi=Math.max(hi,q);}return hi;}
const tall=planHabitatStations({segments:edges,nearRoad:(x,z,d)=>roads.nearest(x,z,d),groundHeight:shaped,water:(x,z)=>herriotWaterProtection(frames,x,z,2)>.03}).filter(p=>p.range==='tall');
const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url))),plan=createPlacementPlan({routeId:'herriot-overflight-proof',frameAt:()=>null,herriotSamples:physical,herriotFrames:frames,herriotManifest:manifest,ground:shaped,roadDistance:(x,z)=>{const n=roads.nearest(x,z,50);if(!n)return 100;const a=samples[n.i];return Math.max(0,n.d-(a.roadWidthMeters??2*roadHalfWidthForKind(n.kind))/2)},water:(x,z)=>herriotWaterProtection(frames,x,z,2)>.03,season:'summer'});
const layouts=new Map(edges.map(e=>[e.id,createWorldRoadLayout(e,sampleHeight)])),surface=createWorldRideSurface(layouts);
function candidate(begin,end){const start=curlewFlightPose(begin),d=end-begin,stop={x:start.x-F.tz*18*d,z:start.z+F.tx*18*d},endY=ground(stop.x,stop.z)+6.5;
 const path=t=>{const u=(t-begin)/d,S=10*u**3-15*u**4+6*u**5,V=u-6*u**3+8*u**4-3*u**5,y=start.y+(endY-start.y)*S+1.25*d*V;return{x:start.x-F.tz*18*(t-begin),z:start.z+F.tx*18*(t-begin),y};};
 let minGround=Infinity,minRoad=Infinity,minTree=Infinity,minPad=Infinity,minOwner=Infinity,maxStep=0,maxVerticalSpeed=0,maxVerticalAccel=0,lastVelocity=1.25,last=null,rejected=[],otherRoad=false;
 for(let i=Math.round(begin*50);i<=Math.round(end*50);i++){const t=i/50,p=path(t),g=ground(p.x,p.z);if(last){maxStep=Math.max(maxStep,Math.hypot(p.x-last.x,p.y-last.y,p.z-last.z));const v=(p.y-last.y)*50;maxVerticalSpeed=Math.max(maxVerticalSpeed,Math.abs(v));maxVerticalAccel=Math.max(maxVerticalAccel,Math.abs(v-lastVelocity)*50);lastVelocity=v;}last=p;
  const clear=p.y-g;minGround=Math.min(minGround,clear);if(clear<4.5)rejected.push({t,reason:'terrain',clear});if(p.x<HERRIOT_BOUNDS.minX||p.x>HERRIOT_BOUNDS.maxX||p.z<HERRIOT_BOUNDS.minZ||p.z>HERRIOT_BOUNDS.maxZ)rejected.push({t,reason:'outside source'});
  for(const tr of tall){if(Math.hypot(p.x-tr.x,p.z-tr.z)-tr.radius<2.1){const c=p.y-tr.y-tr.height;minTree=Math.min(minTree,c);if(c<=2.1)rejected.push({t,reason:'tree',clear:c});}}
  for(const o of plan.items){if(![o.x,o.y,o.z,o.width,o.depth,o.height].every(Number.isFinite))continue;if(Math.hypot(p.x-o.x,p.z-o.z)<Math.hypot(o.width,o.depth)/2+1.6){const c=p.y-Math.max(o.y,...(Array.isArray(o.points)?o.points.map(q=>q[1]):[]))-o.height;minOwner=Math.min(minOwner,c);if(c<=2.1)rejected.push({t,reason:'owner',id:o.objectId,clear:c});}}
  for(const pad of HERRIOT_PADS)minPad=Math.min(minPad,Math.hypot(p.x-pad.x,p.z-pad.z)-Math.hypot(pad.width,pad.depth)/2-(pad.feather??0));
  const r=roads.nearest(p.x,p.z,20);if(r){const road=samples[r.i],edge=edges.find(e=>e.id===road.segmentId),q=edge&&surface.sample({id:road.segmentId,ratio:r.segmentProgressMeters/edge.lengthMeters,direction:1},0,{});if(!q){rejected.push({t,reason:'unverified other road'});continue;}const c=p.y-q.y;minRoad=Math.min(minRoad,c);if(road.segmentId!==F.edge)otherRoad=true;if(c<5.5)rejected.push({t,reason:'road',clear:c});}
 }
 return {begin,end,stop:{...stop,y:endY},minGround,minRoad:Number.isFinite(minRoad)?minRoad:null,minTree:Number.isFinite(minTree)?minTree:null,minPad,minOwner:Number.isFinite(minOwner)?minOwner:null,maxStep,maxVerticalSpeed,maxVerticalAccel,otherRoad,rejected:rejected.length,firstRejected:rejected[0]??null,sourceGO:rejected.length===0&&minPad>20&&maxStep<=.5&&!otherRoad};
}
console.log(JSON.stringify({source:'inactive candidate, quintic C2 descent only; all camera/natural retirement must be independently proven',candidates:process.argv.includes("--early")?[65,68,70,72,74,76,78].flatMap(end=>[24,30].map(begin=>candidate(begin,end))):[78,80,82,84,86,90].flatMap(end=>[35,40].map(begin=>candidate(begin,end)))},null,2));
