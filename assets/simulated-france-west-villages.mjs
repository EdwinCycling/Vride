import {planFrenchSourceFacade} from './french-alpine-facade-atlas.mjs?v=1';
import {FRANCE_WEST_VILLAGE_SOURCE as source} from './simulated-france-west-village-source.mjs?v=1';
import {planSaintClaude,mountSaintClaude} from './simulated-saint-claude.mjs?v=1';
import {planGalibierVillages,mountGalibierVillages} from './simulated-galibier-villages.mjs?v=5';
// Some source features represent narrow tall building subparts. A detached
// generic extruded tower implies a specific structure we have not established.
// Retain the audited source data; quarantine only the ambiguous visual massing.
export function ambiguousWestPart(m){return m.usage!=='Religieux'&&m.height>=8&&m.areaM2<100&&m.parts.every(p=>{const projected=p.rings[0].map(([x,z])=>(-Math.sin(p.angle)*x+Math.cos(p.angle)*z)*.01),w=Math.max(...projected)-Math.min(...projected);return w<2.8&&m.height/Math.max(.01,w)>3.5;});}
const quarantined=source.models.filter(ambiguousWestPart),buildingSource={...source,models:source.models.filter(m=>!ambiguousWestPart(m))};
// Explicit IGN source cluster around the western approach at Marmotte ~2850m.
// This is an appearance pilot, not a blanket change to every French village.
const SOURCE_FACADE_ROWS=Object.freeze({
 'BATIMENT0000000349130862':['10',2],'BATIMENT0000000349130887':['03',2],
 'BATIMENT0000000349130878':['30',1],'BATIMENT0000000349130826':['20',2],
 'BATIMENT0000000349130854':['50',2],'BATIMENT0000000349130855':['30',1],
 'BATIMENT0000000349130858':['10',2],'BATIMENT0000000349130853':['10',2],
 'BATIMENT0000000349130872':['35',1],'BATIMENT0000000349130866':['10',1],
 'BATIMENT0000000349130919':['10',2],'BATIMENT0000000349130825':['30',2],
 'BATIMENT0000000349130857':['15',2],'BATIMENT0000000349130870':['23',1]
});
export const franceWestSourceFacadeRows=SOURCE_FACADE_ROWS;
const facadeModels=new Map(buildingSource.models.filter(m=>Object.hasOwn(SOURCE_FACADE_ROWS,m.id)).map(m=>[m.id,m]));
export const planFranceWestVillages=options=>{
 const plan=planGalibierVillages({...options,buildingSource});if(!plan)return plan;
 plan.stats={...plan.stats,sourceModels:source.models.length,ambiguousSubpartsQuarantined:quarantined.length};
 if(options.sourceFacadePilot===true){let count=0;const families={};for(const b of plan.buildings){const m=facadeModels.get(b.id),row=SOURCE_FACADE_ROWS[b.id];if(!m||m.wallMaterialCode!==row[0]||m.floors!==row[1])continue;const facade=planFrenchSourceFacade(b,m,options.nearest);if(!facade)continue;b.sourceFacade=facade;count++;families[facade.family]=(families[facade.family]??0)+1;}
  plan.stats={...plan.stats,sourceFacadePilotCount:count,sourceFacadeFamilies:families};}
 return plan;
};
export function mountFranceWestVillages(THREE,scene,plan,options={}){const target=options.saintClaudeLandmark&&plan?.buildings.find(b=>b.id==='BATIMENT0000000349131051'),model=target&&buildingSource.models.find(m=>m.id===target.id),landmark=target&&planSaintClaude(THREE,target,model),base=mountGalibierVillages(THREE,scene,landmark?{...plan,buildings:plan.buildings.filter(b=>b!==target)}:plan,{...options,groupName:'IGN representative France west village massing'});if(!landmark||!base)return base;const church=mountSaintClaude(THREE,base.group,landmark,options.document);if(!church)return base;const update=base.update,dispose=base.dispose;return {...base,stats:{...base.stats,batches:base.stats.batches+church.stats.batches,triangles:base.stats.triangles+church.stats.triangles,saintClaude:church.stats},update(x,z){update(x,z);church.group.visible=Math.hypot(x-target.center[0],z-target.center[1])<1100;},dispose(){church.dispose();dispose();}};}
