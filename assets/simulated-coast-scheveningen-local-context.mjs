import {COAST_SCHEVENINGEN_LOCAL_SOURCE as source,COAST_SCHEVENINGEN_LOCAL_MASK_META as meta,COAST_SCHEVENINGEN_LOCAL_MASK_RLE as rle} from './simulated-coast-scheveningen-local-source.mjs?v=1';
import {createCoastLocalSource,createCoastLocalMaterial} from './simulated-coast-kijkduin-local-context.mjs?v=3';
import {planSimulatedCoastCity,mountSimulatedCoastCity} from './simulated-coast-city.mjs?v=4';
// Reviewed exact source IDs only; broad near-road roof and one meter-conflicting
// footprint stay held, along with all six source trees. No buffer relaxation.
export const COAST_SCHEVENINGEN_APPROVED_BUILDINGS=Object.freeze([
 'G0518.08d6e6f3c03f653ae0502a0a313c2ff8','G0518.08d6e6f3c584653ae0502a0a313c2ff8','G0518.08d6e6f3c6ff653ae0502a0a313c2ff8','G0518.08d6e6f407a2653ae0502a0a313c2ff8','G0518.08d6e6f40d3c653ae0502a0a313c2ff8','G0518.08d6e6f4118b653ae0502a0a313c2ff8','G0518.08d6e6f414d6653ae0502a0a313c2ff8'
]);
const ids=new Set(COAST_SCHEVENINGEN_APPROVED_BUILDINGS),approved={...source,models:source.models.filter(m=>ids.has(m.id))};
export const COAST_SCHEVENINGEN_LOCAL_ROUTE_IDS=Object.freeze(source.routeIds.slice());
export function createCoastScheveningenLocalSource(origin,id){return createCoastLocalSource(origin,id,COAST_SCHEVENINGEN_LOCAL_ROUTE_IDS,meta,rle);}
export function createCoastScheveningenLocalMaterial(T,s){return createCoastLocalMaterial(T,s,'ScheveningenLocal');}
export function planCoastScheveningenLocalCity(args){
 // Same existing 10m BGT near-city centreline, full grid cut/foundation tests.
 return planSimulatedCoastCity({...args,sourceData:approved,minimumRoadM:10});
}
export function mountCoastScheveningenLocalCity(T,scene,plan,document,opts={}){
 return plan?mountSimulatedCoastCity(T,scene,plan,document,{name:'Scheveningen BGT/AHN6 local context',regionalStyle:true,...opts}):null;
}
