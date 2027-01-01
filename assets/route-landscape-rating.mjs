// An indicative, reproducible landscape score. It uses the scenery represented
// in Vride, not rider votes, difficulty, weather or a claim of field surveys.
export const LANDSCAPE_FEATURE_LABELS=Object.freeze({
 water:'kust en water',forest:'bos',hills:'heuvels',alpine:'hooggebergte en rots',
 dunes:'duinen',fields:'open akkers en weiden',heritage:'plaatsen en cultuur',built:'bebouwde omgeving'
});
const natural=new Set(['water','forest','hills','alpine','dunes','fields']);
const vistas=new Set(['water','alpine','dunes','fields']);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function worldLandscapeFeatures(edge){
 const id=typeof edge==='string'?edge:edge?.id??'';
 if(/^herriot-/.test(id))return /herriot-(swaledale|wensleydale)$/.test(id)
  ?['hills','fields','water','heritage']:['hills','fields'];
 const scenic={snowridge:['alpine','forest','hills','heritage'],mirage:['dunes','heritage'],redstone:['alpine','forest','water'],
  neon:['built','heritage'],crown:['water','heritage','built'],sakura:['forest','heritage','hills'],
  azure:['water','alpine','forest'],arches:['dunes','alpine']};
 if(edge?.scenicArea&&scenic[edge.scenicArea])return scenic[edge.scenicArea];
 if(/albula/.test(id))return ['alpine','forest','water','hills','heritage'];

 if(/sahara/.test(id))return ['dunes','fields'];
 if(/pine-hollow|pine-trailhead/.test(id))return ['forest','hills'];
 if(/coast|windy|bay-junction/.test(id))return ['water','fields'];
 if(/pienza/.test(id))return ['fields','hills','heritage'];
 if(/border/.test(id))return ['hills','forest','fields'];
 if(/flanders/.test(id))return ['hills','fields'];
 if(/leuven/.test(id))return ['heritage','hills','built'];
 if(/stelvio|mountain-death|alpine|valley|leckhampton/.test(id))return ['alpine','hills','forest'];
 if(/greenfell|hill-to-bay|hill-gate/.test(id))return ['hills','fields'];
 if(/track/.test(id))return ['built'];
 return [];
}
function regionalFeatures(route){
 if(route.betaPackage==='coast'||route.region==='Nederlandse kust')return ['water','dunes','fields'];
 if(route.betaPackage==='sellaronda'||route.region==='Dolomieten')return ['alpine','forest','hills'];
 if(route.betaPackage==='france'||route.region==='Franse Alpen')return ['alpine','forest','hills','heritage'];
 if(route.id==='valley'||route.id==='gardena')return ['alpine','forest','hills'];
 if(route.id==='leckhampton')return ['hills','forest','fields'];
 if(route.terrain==='mountain')return ['alpine','hills'];
 if(route.terrain==='hills')return ['hills','fields'];
 if(route.region==='Tidefold'||route.region==='Virtuele route')return ['fields'];
 return [];
}
export function catalogueKindOf(route){
 if(route.catalogueKind)return route.catalogueKind;
 if(route.direction==='down'||route.type==='descent')return 'descent';
 if(route.direction==='up'||route.type==='climb')return 'climb';
 if(route.type==='collection'||route.betaKind==='combination')return 'combination';
 if(route.type==='time-trial'||route.type==='segment'||route.betaKind==='segment')return 'point-to-point';
 return 'full';
}
const assessmentCache=new WeakMap();
export function landscapeAssessment(route){
 // Catalogue rows and their profile/leg arrays are immutable after loading.
 const cached=assessmentCache.get(route);
 if(cached&&cached.profile===route.profile&&cached.legs===route.landscapeLegs&&cached.region===route.region&&cached.terrain===route.terrain&&cached.package===route.betaPackage&&cached.id===route.id)return cached.result;
 const segments=Array.isArray(route.landscapeLegs)&&route.landscapeLegs.length?route.landscapeLegs:null;
 const weights=new Map();let total=0,naturalWeight=0,vistaWeight=0;
 for(const leg of segments??[{lengthMeters:1,features:regionalFeatures(route)}]){
  const length=Number.isFinite(leg.lengthMeters)&&leg.lengthMeters>0?leg.lengthMeters:1;
  const features=[...new Set((leg.features??[]).filter(f=>Object.hasOwn(LANDSCAPE_FEATURE_LABELS,f)))];
  total+=length;if(features.some(f=>natural.has(f)))naturalWeight+=length;
  if(features.some(f=>vistas.has(f)))vistaWeight+=length;
  for(const f of features)weights.set(f,(weights.get(f)??0)+length);
 }
 const heights=(route.profile??[]).map(p=>p.elevation).filter(Number.isFinite);
 const relief=heights.length>1?Math.max(...heights)-Math.min(...heights):null;
 const variety=clamp((weights.size-1)/4,0,1),naturalShare=naturalWeight/total,vistaShare=vistaWeight/total;
 // Missing elevation contributes no relief bonus. Regional features are marked
 // as an estimate so map-only cards do not imply an inspected 3D landscape.
 const value=1+4*(.30*naturalShare+.25*variety+.25*vistaShare+.20*clamp((relief??0)/700,0,1));
 const stars=weights.size?clamp(Math.round(value),1,5):null;
 const features=[...weights].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([f])=>LANDSCAPE_FEATURE_LABELS[f]);
 const result={stars,features,reliefMeters:relief,estimated:!segments||relief===null,naturalShare,vistaShare,variety};
 assessmentCache.set(route,{profile:route.profile,legs:route.landscapeLegs,region:route.region,terrain:route.terrain,package:route.betaPackage,id:route.id,result});
 return result;
}
export function landscapeStars(stars){return Number.isInteger(stars)&&stars>=1&&stars<=5?'★'.repeat(stars)+'☆'.repeat(5-stars):'—';}
