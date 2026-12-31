import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {compileWorldCircuit} from '../assets/world-circuits.js';
import {HERRIOT_CIRCUITS} from '../assets/james-herriot-itineraries.mjs';
import {CAMERA_VIEWS,extraCameraPose} from '../assets/ride-view-controls.mjs';
import {graphicsProfile} from '../assets/graphics-settings.js';
import {curlewFlightPose,CURLEW_FLIGHT as F} from '../assets/landscape-objects/herriot/curlew-overflight-pilot.mjs';
import {HERRIOT_BOUNDS,herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {shapeHerriotPadHeight} from '../assets/james-herriot-pads.mjs';
import {herriotCrossingFrames,shapeBeckHeight} from '../assets/james-herriot-water.mjs';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import assert from 'node:assert/strict';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),map=new Map(),sampleHeight=(p,m)=>{if(!map.has(p))map.set(p,createElevationProfileSampler(p));return map.get(p)(m);};
const route=compileWorldCircuit(graph,HERRIOT_CIRCUITS.find(c=>c.id===F.routeId));assert.equal(route.recordKey,F.recordKey);
const edges=new Map(graph.segments.map(e=>[e.id,e])),layouts=new Map(route.legs.map(l=>[l.edgeId,createWorldRoadLayout(edges.get(l.edgeId),sampleHeight)])),surface=createWorldRideSurface(layouts);
const frameAt=(s,lane=0)=>{s=Math.max(0,Math.min(route.distanceMeters-.001,s));let remaining=s;for(const l of route.legs){const e=edges.get(l.edgeId),L=e.lengthMeters;if(remaining<=L){const ratio=(l.reverse?L-remaining:remaining)/L;return surface.sample({id:e.id,ratio,direction:l.reverse?-1:1},lane,{});}remaining-=L;}return null;};
const samples=makeRoadSamples(graph.segments,sampleHeight),roads=makeRoadIndex(samples),frames=herriotCrossingFrames(samples);
const shaped=(x,z)=>shapeHerriotRoadHeight(x,z,frames.reduce((h,f)=>shapeBeckHeight(f,x,z,h),shapeHerriotPadHeight(x,z,herriotRelief(x,z))),roads.nearest,samples);
// Conservative source lower and upper terrain in the three known raster phases.
function ground(x,z){let lo=shaped(x,z),hi=lo;for(const step of [58,65.21739130434783,125]){const i=Math.floor((x+20000)/step),j=Math.floor((z+20000)/step),bx=-20000+i*step,bz=-20000+j*step,u=(x-bx)/step,v=(z-bz)/step,a=shaped(bx,bz),b=shaped(bx,bz+step),c=shaped(bx+step,bz+step),d=shaped(bx+step,bz),q=u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);lo=Math.min(lo,q);hi=Math.max(hi,q);}return {lo,hi};}
const far=graphicsProfile(85).cameraFar;
function views(s,speed,lane,aspect){const rider=frameAt(s,lane),forward=frameAt(s+9,lane);if(!rider||!forward)return [];const look=new T.Vector3(forward.x,forward.y+.3,forward.z);return CAMERA_VIEWS.map((v,i)=>{const camera=new T.PerspectiveCamera(62+Math.min(speed,20)*.75,aspect,.05,far);if(i===0){camera.position.set(rider.x,rider.y+1.52,rider.z);camera.lookAt(look);}else if(i===1){camera.position.set(rider.x,rider.y+1.52,rider.z);camera.lookAt(rider.x-rider.tx*9,rider.y+1.45,rider.z-rider.tz*9);camera.fov=72;}else if(i>=4){const p=extraCameraPose(v.id,rider,s,q=>frameAt(q,lane));camera.position.set(p.position.x,p.position.y,p.position.z);camera.lookAt(p.target.x,p.target.y,p.target.z);camera.fov=p.fov;}else{const heli=i===3,behind=frameAt(s-(heli?14:10),lane)??rider,offset=heli?6:0;camera.position.set(behind.x-behind.tz*offset,behind.y+(heli?16:10),behind.z+behind.tx*offset);if(heli)camera.lookAt(rider.x+rider.tx*3,rider.y+1,rider.z+rider.tz*3);else camera.lookAt(look.x,look.y+.5,look.z);camera.fov=heli?66:68;}camera.updateProjectionMatrix();camera.updateMatrixWorld();return {id:v.id,camera,frustum:new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))};});}
const point=curlewFlightPose(60),sphere=p=>new T.Sphere(new T.Vector3(p.x,p.y+.17,p.z),.6),start=F.station-12*6;
const endpoint=[];for(const speed of [0,4,6,9,12,20])for(const lane of [-1.75,0,1.75])for(const aspect of [9/16,16/9,21/9]){const s=start+72*speed,visible=views(s,speed,lane,aspect).filter(v=>v.frustum.intersectsSphere(sphere(point))).map(v=>v.id);endpoint.push({speed,lane,aspect,station:s,visible});}
assert.ok(endpoint.some(v=>v.visible.length>0),'Need reassess endpoint coverage');
// Straight continuation from t60 until the finite authored region boundary.
// This is an upper-bound search, not an accepted trajectory: existing path
// velocity is (tx*0-tz*18, tz*0+tx*18), climb1.25m/s. Any actual extension would
// also require full native terrain/tree/road/owner swept-envelope proof.
const candidates=[];for(let t=70;t<=210;t+=10){const dt=t-60,p={x:point.x-F.tz*18*dt,z:point.z+F.tx*18*dt,y:point.y+1.25*dt};if(p.x<HERRIOT_BOUNDS.minX||p.x>HERRIOT_BOUNDS.maxX||p.z<HERRIOT_BOUNDS.minZ||p.z>HERRIOT_BOUNDS.maxZ)break;const all=[];for(const speed of [0,4,6,9,12,20])for(const lane of [-1.75,0,1.75])for(const aspect of [9/16,16/9,21/9]){const s=start+(t+12)*speed,visible=views(s,speed,lane,aspect).filter(v=>v.frustum.intersectsSphere(sphere(p))).map(v=>v.id);all.push({speed,lane,aspect,visible});}const g=ground(p.x,p.z);candidates.push({t,p,sourceGroundHighest:g.hi,visibleCases:all.filter(v=>v.visible.length).length,totalCases:all.length,examples:all.filter(v=>v.visible.length).slice(0,3)});}
// A terminal low flight may leave the angular view via a genuine source ridge.
// Search only endpoints on the continuous southward line; no unmeasured flight
// path or landing approved. All currently visible camera cases require the
// full enclosure behind one conservative lower-terrain section.
function terrainOccluded(p,c){const view=c.position,dx=p.x-view.x,dz=p.z-view.z,steps=Math.ceil(Math.hypot(dx,dz)/8);for(let i=1;i<steps;i++){const f=i/steps,x=view.x+dx*f,z=view.z+dz*f,y=view.y+(p.y+.77-view.y)*f;if(ground(x,z).lo<=y+.6)continue;const corners=[];for(const dx of [-.6,.6])for(const dz of [-.6,.6])for(const dy of [-.6,.6])corners.push({x:view.x+(p.x+dx-view.x)*f,z:view.z+(p.z+dz-view.z)*f,y:view.y+(p.y+.17+dy-view.y)*f});if(corners.every(q=>ground(q.x,q.z).lo>q.y+.25))return true;}return false;}
const lowered=[];for(const c of candidates.filter(c=>c.t>=80&&c.t<=160)){
 const p={...c.p,y:c.sourceGroundHighest+6.5},cases=[];for(const speed of [0,4,6,9,12,20])for(const lane of [-1.75,0,1.75])for(const aspect of [9/16,16/9,21/9]){const s=start+(c.t+12)*speed,visible=views(s,speed,lane,aspect).filter(v=>v.frustum.intersectsSphere(sphere(p)));const uncovered=visible.filter(v=>!terrainOccluded(p,v.camera)).map(v=>v.id);cases.push({speed,lane,aspect,station:s,uncovered});}
 lowered.push({t:c.t,p,uncoveredCases:cases.filter(v=>v.uncovered.length).length,totalCases:cases.length,witness:cases.filter(v=>v.uncovered.length).slice(0,3)});
}
// Stricter than fixed-speed projections: every sampled reachable station in
// the first 4.1km (roughly 40m/s average in 102s), every lane, all eight cameras,
// maximal tested 32:9 aspect and widest POV FOV. This is still a finite source
// screen rather than unrestricted continuous user proof.
const corridor=[];for(const t of (process.argv.includes("--early")?[65,68,70,72,74,76,78]:[78,80,82,84,86,90])){
 const dt=t-60,p={x:point.x-F.tz*18*dt,z:point.z+F.tx*18*dt};p.y=ground(p.x,p.z).hi+6.5;const fail=[];let checked=0,failedTotal=0;for(let s=493;s<=5000;s+=50)for(const lane of [-1.75,0,1.75]){const visibles=views(s,20,lane,32/9).filter(v=>v.frustum.intersectsSphere(sphere(p)));for(const v of visibles){checked++;if(!terrainOccluded(p,v.camera)){failedTotal++;if(fail.length<20)fail.push({s,lane,camera:v.id});}}}
 corridor.push({t,p,checkedVisibleCameras:checked,failedTotal,failedWitnesses:fail});
}
console.log(JSON.stringify({routeKey:route.recordKey,cameraFarD85:far,authoredBounds:HERRIOT_BOUNDS,endpoint:point,endpointVisibleCases:endpoint.filter(v=>v.visible.length).length,endpointCases:endpoint.length,endpointWitness:endpoint.filter(v=>v.visible.length).slice(0,12),speed6Desktop:endpoint.filter(v=>v.speed===6&&v.lane===0&&v.aspect===16/9),continuationUpperBound:candidates,lowEndpointOcclusion:lowered,reachableCorridor:corridor,normalDecision:'HOLD: no universal frustum retirement; no extrapolated or frozen actor'},null,2));
