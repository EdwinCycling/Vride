import {COAST_SCHEVENINGEN_EXACT_ROW_SOURCE as source} from './simulated-coast-scheveningen-exact-row-source.mjs?v=1';
import {planSimulatedCoastCity,mountSimulatedCoastCity} from './simulated-coast-city.mjs?v=4';
export const COAST_SCHEVENINGEN_EXACT_ROW_IDS=Object.freeze(source.routeIds.slice());
export function planCoastScheveningenExactRow(args){
 // A coherent row, not scattered houses: hold all if any exact source owner
 // fails unchanged road/terrain gates or adjacent support lifts diverge.
 const plan=planSimulatedCoastCity({...args,sourceData:source,minimumRoadM:10});
 if(!plan||plan.buildings.length!==source.models.length)return null;
 const byId=new Map(plan.buildings.map(b=>[b.id,b])),b=source.models.map(m=>byId.get(m.id));
 if(b.some(x=>!x))return null;
 const maxStep=Math.max(...b.slice(1).map((x,i)=>Math.abs(x.lift-b[i].lift)));
 if(maxStep>source.maxPartyLiftStepM)return null;
 return {...plan,stats:{...plan.stats,contiguousRow:true,exactLoD:'2.2',maxPartyLiftStepM:maxStep,hiddenPartyWallTriangles:source.models.reduce((n,m)=>n+m.hiddenPartyWallTriangles.length,0),internalFoundationEdges:source.models.reduce((n,m)=>n+m.internalFoundationEdges.length,0)}};
}
export function mountCoastScheveningenExactRow(T,scene,plan,document,opts={}){
 return plan?mountSimulatedCoastCity(T,scene,plan,document,{name:'Scheveningen exact PDOK LoD2.2 row',regionalStyle:true,...opts}):null;
}
