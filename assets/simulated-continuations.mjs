import {SIMULATED_EXTRA_ROUTES} from './simulated-route-catalogue.mjs';

// Existing static roads only: these are pre-ride choices, never live junctions.
// A regional graph/physical handoff is a separate capability.
export const PRECOMPOSED_LABEL='Vooraf samengestelde route';
const entries=[
 ...SIMULATED_EXTRA_ROUTES.filter(spec=>spec.region==='sellaronda'&&[2,3,4].includes(spec.legs.length)).map(spec=>({baseId:spec.legs[0],targetId:spec.id,package:'sellaronda'})),
 {baseId:'sim-coast-hoeken-scheveningen',targetId:'sim-coast-hoeken-noordwijk',package:'coast'},
 {baseId:'sim-coast-noordwijk-scheveningen',targetId:'sim-coast-noordwijk-hoeken',package:'coast'}
];
const findUnique=(routes,id)=>{
 const matches=routes.filter(r=>r.id===id);
 return matches.length===1?matches[0]:null;
};
const isActive=r=>Boolean(r&&r.id?.startsWith('sim-')&&r.startable===true&&r.originKey==='simulated-route'&&r.availability==='simulated');
function allowedTarget(rows,base,id){
 const entry=entries.find(e=>e.baseId===base?.id&&e.targetId===id);
 const target=findUnique(rows,id);
 return entry&&isActive(base)&&isActive(target)&&base.betaPackage===entry.package&&target.betaPackage===entry.package?target:null;
}

/** Attach only explicitly verified catalogue identities, not arbitrary segments.
 * Rows are immutable; unrelated origins retain their own connection rules.
 */
export function withSimulatedContinuations(rows){
 return rows.map(base=>{
  if(base.originKey!=='simulated-route')return base;
  const connectionIds=isActive(base)&&findUnique(rows,base.id)?entries.filter(e=>e.baseId===base.id&&allowedTarget(rows,base,e.targetId)).map(e=>e.targetId):[];
  return {...base,rideOptions:{...base.rideOptions,connectionIds}};
 });
}

/** Resolve a pre-ride plan once. Never silently launch the base on a stale or
 * invalid requested combo. Callers must show an error and stay in the picker.
 * Geometry, ETA, climb list, profile and round setting all use selectedSimulation.
 */
export function resolveSimulatedContinuation(rows,baseId,requestedId=null){
 const base=findUnique(rows,baseId);
 if(!isActive(base))return null;
 const hasRequest=requestedId!==null&&requestedId!==undefined;
 const effective=hasRequest?base.rideOptions?.connectionIds?.includes(requestedId)&&allowedTarget(rows,base,requestedId):base;
 if(!effective)return null;
 return {selectedSimulation:effective,routeId:effective.id,canSetRoundGoal:effective.rideOptions?.canSetRoundGoal===true,
  launch:{course:'custom',simRoute:effective.id},label:hasRequest?PRECOMPOSED_LABEL:null};
}
