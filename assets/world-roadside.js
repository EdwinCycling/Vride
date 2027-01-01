import {pointOnStreetFan} from './world-junctions.js?v=19';

/** Pick stable, evenly spaced road markers from nearby route samples. */
export function roadsideCandidates(points, x, z, radius = 360, spacing = 70) {
  const bins = new Map();
  for (const p of points) {
    if ((p.kind === 'trail' || p.kind === 'sand') || !Number.isFinite(p.segmentProgressMeters)) continue;
    if ((p.x-x)**2+(p.z-z)**2 > radius*radius) continue;
    const station = Math.round(p.segmentProgressMeters / spacing);
    const key = `${p.segmentId}:${station}`, error = Math.abs(p.segmentProgressMeters-station*spacing);
    if (!bins.has(key) || error < bins.get(key).error) bins.set(key,{point:p,error});
  }
  return [...bins.values()].map(entry=>entry.point).sort((a,b)=>((a.x-x)**2+(a.z-z)**2)-((b.x-x)**2+(b.z-z)**2));
}

// A modern roadside reflector is not a period Dales object. Leave the
// shared candidate available for natural verge stones and keep the access
// road contemporary. Placement remains tied to the physical segment ID.
export function allowModernRoadsideReflector(road){
  return !road.segmentId?.startsWith('herriot-') || road.segmentId==='herriot-access';
}

// Independently binned road ends meet at the same shaped junction; placing a
// reflector at every end creates clusters in the mouth of a junction. Suppress
// only the audited Snowridge throats, on the same physical road level. Ordinary
// 70m markers and the separately generated natural stones are unaffected.
export function allowSnowridgeJunctionReflector(road,hubs,x,z){
 if(!Number.isFinite(road.y)||!/^scenic(?:loop|link)-snowridge-/.test(road.segmentId??''))return true;
 for(const id of ['scenicloop-snowridge-n0','scenicloop-snowridge-n3']){
  const h=hubs?.get(id);if(!h?.shaped||Math.abs(road.y-h.y)>1||Math.hypot(road.x-h.x,road.z-h.z)>h.radius+6)continue;
  if(pointOnStreetFan(h,road.x,road.z))return false;
  // The actual post is 0.16m by 0.12m; its yaw-independent radius is 0.1m.
  if(pointOnStreetFan(h,x,z))return false;
  for(let i=0;i<h.patch.length;i++){
   const a=h.patch[i],b=h.patch[(i+1)%h.patch.length],dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)));
   if((x-a[0]-dx*t)**2+(z-a[2]-dz*t)**2<=.1**2)return false;
  }
 }
 return true;
}

// Only the audited, ordinary Snowridge post stations outside these two fan
// throats use the existing rendered verge sampler. Other stations stay intact.
export function resolveSnowridgeMarkerGround({road,hubs,x,z,groundAt,vergeAt}){
 if(!Number.isFinite(road.y)||!/^scenic(?:loop|link)-snowridge-/.test(road.segmentId??''))return undefined;
 const h=['scenicloop-snowridge-n0','scenicloop-snowridge-n3'].some(id=>{const hub=hubs?.get(id);if(!hub)return false;const d=Math.hypot(road.x-hub.x,road.z-hub.z);return d>=20&&d<=110;});if(!h)return undefined;
 let center,lo=Infinity,hi=-Infinity,onVerge=false;
 for(const [dx,dz] of [[0,0],[.1,0],[-.1,0],[0,.1],[0,-.1],[.071,.071],[-.071,.071],[.071,-.071],[-.071,-.071]]){
  const g=groundAt(x+dx,z+dz),v=vergeAt(x+dx,z+dz);if(!Number.isFinite(g))return null;
  const y=Number.isFinite(v)?Math.max(g,v):g;if(Number.isFinite(v)&&v>g+.015)onVerge=true;
  if(dx===0&&dz===0)center=y;lo=Math.min(lo,y);hi=Math.max(hi,y);
 }
 if(!onVerge)return undefined;return hi-lo<=.22?center:null;
}
