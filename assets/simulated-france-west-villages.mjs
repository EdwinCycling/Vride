import {FRANCE_WEST_VILLAGE_SOURCE as source} from './simulated-france-west-village-source.mjs?v=1';
import {planGalibierVillages,mountGalibierVillages} from './simulated-galibier-villages.mjs?v=3';
// Some source features represent narrow tall building subparts. A detached
// generic extruded tower implies a specific structure we have not established.
// Retain the audited source data; quarantine only the ambiguous visual massing.
export function ambiguousWestPart(m){return m.usage!=='Religieux'&&m.height>=8&&m.areaM2<100&&m.parts.every(p=>{const projected=p.rings[0].map(([x,z])=>(-Math.sin(p.angle)*x+Math.cos(p.angle)*z)*.01),w=Math.max(...projected)-Math.min(...projected);return w<2.8&&m.height/Math.max(.01,w)>3.5;});}
const quarantined=source.models.filter(ambiguousWestPart),buildingSource={...source,models:source.models.filter(m=>!ambiguousWestPart(m))};
export const planFranceWestVillages=options=>{const plan=planGalibierVillages({...options,buildingSource});if(plan)plan.stats={...plan.stats,sourceModels:source.models.length,ambiguousSubpartsQuarantined:quarantined.length};return plan;};
export const mountFranceWestVillages=(THREE,scene,plan,options)=>mountGalibierVillages(THREE,scene,plan,{...options,groupName:'IGN representative France west village massing'});
