import {herriotRelief} from './james-herriot-terrain.mjs';
import {makeRoadIndex} from './world-roadbed.js';
import {pointOnStreetFan} from './world-junctions.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const IDS=['herriot-dales-road','herriot-swaledale','herriot-moor-return'];
// Correct only the uninhabited fork. Restore the authored relief where the
// coarse roadbed was lowered by intersecting branches and cut/fill its true
// paved shelf into that relief. Existing buildings/approaches stay well clear.
export function createReethJunctionGround(hub,samples,layouts,surface){
 if(hub?.id!=='herriot-reeth'||typeof hub.heightAt!=='function'||IDS.some(id=>!layouts.has(id)))return null;
 const radius=80,points=samples.filter(p=>IDS.includes(p.segmentId)&&Math.hypot(p.x-hub.x,p.z-hub.z)<radius+25),idx=makeRoadIndex(points,16);
 if(points.length<6)return null;
 return {id:hub.id,x0:hub.x-radius,x1:hub.x+radius,z0:hub.z-radius,z1:hub.z+radius,shape(x,z,base){
  const d=Math.hypot(x-hub.x,z-hub.z),influence=1-smooth(52,radius,d);if(!influence)return base;
  const raw=herriotRelief(x,z),n=idx.nearest(x,z,18);let target=raw;
  if(n){const p=points[n.i],half=p.roadWidthMeters*.5,id=p.segmentId,l=layouts.get(id),road=surface.sample({id,ratio:n.segmentProgressMeters/l.segment.lengthMeters,direction:1},clamp(n.side,-half,half),{});if(road){const shelf=1-smooth(half+.9,half+8,n.d);target=mix(raw,road.y-.52,shelf);}}
  if(pointOnStreetFan(hub,x,z))target=hub.heightAt(x,z)-.52;
  return mix(base,target,influence);
 }};
}
