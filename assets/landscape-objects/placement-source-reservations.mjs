import {ObjectIndex} from './placement-engine.mjs';
const copy=v=>structuredClone(v);
const validBounds=b=>b&&[b.minX,b.maxX,b.minZ,b.maxZ].every(Number.isFinite)&&b.maxX>=b.minX&&b.maxZ>=b.minZ;
export const validSourceReservation=r=>r&&[r.x,r.z,r.width,r.depth,r.yaw].every(Number.isFinite)&&r.width>0&&r.depth>0;
// Conservative envelope verification, not a physical collision rule. Caller
// declares the maximum existing reservation/sight/access halo for its planner.
export function reservationWithinEnvelope(r,bounds,halo){
 if(!validSourceReservation(r)||!validBounds(bounds)||!Number.isFinite(halo)||halo<0)return false;
 const c=Math.abs(Math.cos(r.yaw)),s=Math.abs(Math.sin(r.yaw));
 const dx=(c*r.width+s*r.depth)/2+halo,dz=(s*r.width+c*r.depth)/2+halo;
 return r.x-dx>=bounds.minX&&r.x+dx<=bounds.maxX&&r.z-dz>=bounds.minZ&&r.z+dz<=bounds.maxZ;
}
const deferred=reason=>({ok:false,reason,items:[],decisions:[],reservations:[]});
// QA-only transaction for existing ObjectIndex planners. Source reservations
// are already normalized by the original static adapter; prior reservations
// include every physical part/path the earlier planner reserved, NOT merely
// visible result items. Keep the existing index/measurePlacement algorithms
// and order unchanged. No caller-owned index or source array can be mutated.
export function runSourceReservationTransaction({sourceReservations,priorReservations,bounds,halo,env,plan}){
 if(!Array.isArray(sourceReservations)||!Array.isArray(priorReservations)||![...sourceReservations,...priorReservations].every(validSourceReservation)||!validBounds(bounds)||!Number.isFinite(halo)||halo<0||!env||typeof plan!=='function')return deferred('reservation-input-incomplete');
 const index=new ObjectIndex();
 try{for(const r of [...sourceReservations,...priorReservations])index.reserve(copy(r));}
 catch{return deferred('reservation-input-incomplete');}
 const priorCount=index.items.length,prefix=JSON.stringify(index.items),local={...env,index};let result;
 try{result=plan(local);}catch{return deferred('planner-error');}
 if(index.items.length<priorCount||JSON.stringify(index.items.slice(0,priorCount))!==prefix)return deferred('prior-reservation-mutated');
 if(!Array.isArray(result?.items)||!Array.isArray(result?.decisions))return deferred('invalid-planner-result');
 const reservations=index.items.slice(priorCount);
 if(!reservations.every(r=>reservationWithinEnvelope(r,bounds,halo)))return deferred('reservation-outside-envelope');
 try{return {ok:true,items:copy(result.items),decisions:copy(result.decisions),reservations:copy(reservations)};}
 catch{return deferred('invalid-planner-result');}
}
