import {sourceSampler} from './placement-context.mjs';

// One reviewed physical estate approach, no graph or ride-surface alteration.
// This is an optional local terrain candidate; it is not a rideable road.
export const HERRIOT_PRIVATE_MOUTH=Object.freeze({segment:'herriot-upper-dale',ownerAnchor:'upper-manor-hall',station:1050,maxLift:.65,spacing:.5,radius:14});
export const HERRIOT_WENSLEY_MOUTH=Object.freeze({segment:'herriot-wensleydale',ownerAnchor:'wensley-field-barn',station:85,maxLift:.65,spacing:.5,radius:14});
const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
export function createHerriotPrivateMouth({samples=[],pads=[],nearest,roadSurfaceY,spec=HERRIOT_PRIVATE_MOUTH}){
 const pad=pads.find(p=>p.anchor===spec.ownerAnchor&&p.segment===spec.segment),frame=sourceSampler(samples)(spec.segment,spec.station);
 if(!pad?.access||!frame||typeof nearest!=='function'||typeof roadSurfaceY!=='function')return null;
 const dx=pad.x-frame.x,dz=pad.z-frame.z,l=dx*frame.tx+dz*frame.tz,n=-dx*frame.tz+dz*frame.tx,side=Math.sign(n),skew=l/Math.abs(n);
 if(!side||!Number.isFinite(skew)||Math.abs(skew)>.35||Math.abs(n)<12)return null;
 // A micro area snapped to the existing terrain parent cells. The field only
 // modifies the outer shoulder by a bounded amount; the inner feather is below
 // the unchanged road skin, so a new terrain edge cannot intrude into tyre contact.
 function shape(x,z,base){
  if(!Number.isFinite(base)||Math.hypot(x-frame.x,z-frame.z)>spec.radius)return base;
  const r=nearest(x,z,20),p=samples[r?.i];if(!r||p?.segmentId!==spec.segment||!Number.isFinite(p.roadWidthMeters))return base;
  const half=p.roadWidthMeters/2,v=r.side*side-half,u=r.segmentProgressMeters-spec.station-skew*(half+Math.max(0,v));
  if(v< -1.5||v>6.8||Math.abs(u)>5.2)return base;
  const w=(smooth(-1.5,-.45,v)*(1-smooth(.75,6.8,v)))*(1-smooth(1.7,5.2,Math.abs(u)));
  if(!w)return base;
  const y=roadSurfaceY(x,z,frame,spec.segment),target=y-.075-.018*Math.max(0,v),lift=target-base;
  // Refuse cuts or invented major structures. The final path still needs its
  // independent mouth, grade, scene obstacle, and shared owner checks.
  if(!Number.isFinite(y)||lift<=0||lift>spec.maxLift)return base;
  return base+lift*w;
 }
 return {...spec,x:frame.x,z:frame.z,side,skew,shape};
}
