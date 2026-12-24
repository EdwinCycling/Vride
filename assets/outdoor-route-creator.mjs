/** Pure route-creator intent and candidate verification. No map provider, filesystem, user data or network access. */
export const ROUTE_SHAPES=Object.freeze(['loop','figure8','square','triangle','star','hexagon','zigzag','boomerang','kerstboom','kerstman','pashaas','dieren']);
export const ROUTE_CREATOR_DEFAULTS=Object.freeze({distanceKm:50,averageSpeedKmh:25,windStrategy:'headwind_first',shape:'loop',bendingOutbound:0,bendingInbound:0,randomnessOutbound:2,randomnessInbound:2,maximizeElevation:false,avoidFerries:true,surfacePreference:'paved',distanceTolerancePct:10,minPavedPct:90,minUnpavedPct:70});
const valid=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const position=a=>{if(!Array.isArray(a)||a.length!==2||!valid(a[0],-180,180)||!valid(a[1],-90,90))throw new RangeError('coordinate [lon,lat] required');return Object.freeze(a.slice());};
const allowedSource=new Set(['owner-original-file','owner-saved-outdoor-route']);
function sourceOf(s){
 if(!s||!['new','ride','gpx','combine'].includes(s.kind))throw new RangeError('outdoor creator source required');
 const refs=s.references??[];
 if(!Array.isArray(refs)||refs.length>20)throw new RangeError('source references limit');
 const expected=s.kind==='new'?0:s.kind==='combine'?2:1;
 if(s.kind==='combine'?refs.length<expected:refs.length!==expected)throw new RangeError('source reference count mismatch');
 const ids=new Set();
 const references=refs.map(x=>{
   if(typeof x?.id!=='string'||!x.id.trim()||ids.has(x.id)||!allowedSource.has(x.source)||x.permission!==true||x.world!=='outdoor')throw new RangeError('verified owner-authorized original outdoor route required');
   // A previous actual ride needs original-file provenance. A saved design is only planned geometry.
   if(s.kind==='ride'&&x.source!=='owner-original-file')throw new RangeError('original GPS for earlier ridden route required');
   ids.add(x.id);return Object.freeze({id:x.id,source:x.source,permission:true,world:'outdoor'});
 });
 return Object.freeze({kind:s.kind,references:Object.freeze(references)});
}
function zonedInstant(t){
 if(typeof t!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(t)||!Number.isFinite(Date.parse(t)))throw new RangeError('explicit zoned departure required');
 return new Date(Date.parse(t)).toISOString();
}
export function compileRouteCreatorIntent(input={}){
 const f={...ROUTE_CREATOR_DEFAULTS,...input};
 if(!['headwind_first','tailwind_first','crosswind','custom','no_preference'].includes(f.windStrategy)||!ROUTE_SHAPES.includes(f.shape)||!['paved','any','unpaved'].includes(f.surfacePreference))throw new RangeError('invalid route creator choice');
 if(!valid(f.distanceKm,25,200)||f.distanceKm%5!==0||!valid(f.averageSpeedKmh,15,45)||!Number.isInteger(f.averageSpeedKmh)||!valid(f.distanceTolerancePct,0,50)||!valid(f.minPavedPct,0,100)||!valid(f.minUnpavedPct,0,100))throw new RangeError('invalid route distance/speed/surface limits');
 for(const k of ['bendingOutbound','bendingInbound'])if(!Number.isInteger(f[k])||!valid(f[k],0,45))throw new RangeError('invalid bending');
 for(const k of ['randomnessOutbound','randomnessInbound'])if(!Number.isInteger(f[k])||!valid(f[k],0,10))throw new RangeError('invalid adventure');
 for(const k of ['maximizeElevation','avoidFerries'])if(typeof f[k]!=='boolean')throw new RangeError('boolean route filters required');
 const custom=f.windStrategy==='custom',start=position(f.start),turnaround=custom?position(f.turnaround):null;
 if(turnaround&&start.every((v,i)=>v===turnaround[i]))throw new RangeError('turnaround must differ from start');
 const ignoredControls=custom?['distanceKm','shape']:[];
 const filters={};for(const k of Object.keys(ROUTE_CREATOR_DEFAULTS))filters[k]=f[k];
 if(custom){filters.distanceKm=null;filters.shape='loop';}
 return Object.freeze({kind:'outdoor-route-intent-v1',start,turnaround,source:sourceOf(f.source),filters:Object.freeze(filters),
   departureAt:f.departureAt==null?null:zonedInstant(f.departureAt),ignoredControls:Object.freeze(ignoredControls),
   geometryPurpose:'planned-outdoor-route-not-proof-of-ride'});
}
function candidateAssessment(intent,c){
 const f=intent.filters,rejected=[],unknown=[];
 if(typeof c.id!=='string'||!c.id.trim())throw new RangeError('candidate ID required');
 if(c.roadVerified===false)rejected.push('not-road-verified');else if(c.roadVerified!==true)unknown.push('road-verification-missing');
 if(c.closed===false)rejected.push('not-closed');else if(c.closed!==true)unknown.push('closure-unknown');
 if(f.windStrategy==='custom'){if(c.turnaroundVerified===false)rejected.push('turnaround-not-reached');else if(c.turnaroundVerified!==true)unknown.push('turnaround-unverified');}
 if(!valid(c.actualDistanceKm,0.01,2000))unknown.push('distance-missing');
 else if(f.distanceKm!==null&&Math.abs(c.actualDistanceKm-f.distanceKm)>f.distanceKm*f.distanceTolerancePct/100)rejected.push('distance-outside-tolerance');
 if(f.avoidFerries){if(c.hasFerries===true)rejected.push('ferry-present');else if(c.hasFerries!==false)unknown.push('ferry-status-unknown');}
 if(f.maximizeElevation&&!valid(c.actualAscentMeters,0,100000))unknown.push('elevation-missing');
 if(f.surfacePreference!=='any'){
   const s=c.surface;
   if(!s||![s.pavedPct,s.unpavedPct,s.unknownPct].every(x=>valid(x,0,100))||Math.abs(s.pavedPct+s.unpavedPct+s.unknownPct-100)>0.05)unknown.push('surface-missing');
   else{
     const target=f.surfacePreference==='paved'?s.pavedPct:s.unpavedPct,threshold=f.surfacePreference==='paved'?f.minPavedPct:f.minUnpavedPct;
     if(target+s.unknownPct<threshold)rejected.push('surface-below-minimum');
     else if(target<threshold)unknown.push('surface-unverified');
   }
 }
 let windQuality=0;
 if(f.windStrategy!=='custom'&&f.windStrategy!=='no_preference'){
   const a=c.windFirstHalfHeadwindKmh,b=c.windSecondHalfHeadwindKmh,cross=c.windAverageCrosswindKmh;
   if(!valid(a,-500,500)||!valid(b,-500,500)||!valid(cross,0,500))unknown.push('route-wind-forecast-missing');
   else if(f.windStrategy==='headwind_first'){
     windQuality=a-b;if(a<0||windQuality<=0)rejected.push('headwind-first-not-achieved');
   }else if(f.windStrategy==='tailwind_first'){
     windQuality=b-a;if(a>0||windQuality<=0)rejected.push('tailwind-first-not-achieved');
   }else {windQuality=cross-(Math.abs(a)+Math.abs(b))/2;if(windQuality<=0)rejected.push('crosswind-not-dominant');}
 }
 return {id:c.id,state:rejected.length?'rejected':unknown.length?'unverified':'qualified',rejected,unknown,
   actualDistanceKm:c.actualDistanceKm??null,actualAscentMeters:c.actualAscentMeters??null,windQuality,
   distanceDeviationKm:f.distanceKm!==null&&valid(c.actualDistanceKm,0.01,2000)?Math.abs(c.actualDistanceKm-f.distanceKm):null};
}
/** A route is only 'qualified' against explicit supported filters. Artistic shape/bend/randomness
 * remain generation requests and map previews; no claim exact road-graph shape. More ascent ranks actual elevation. */
export function rankRouteCandidates(intent,candidates){
 if(intent?.kind!=='outdoor-route-intent-v1'||!Array.isArray(candidates)||candidates.length>100)throw new TypeError('validated intent and bounded candidates required');
 const ids=new Set(),r=candidates.map(c=>{const a=candidateAssessment(intent,c);if(ids.has(a.id))throw new RangeError('duplicate candidate ID');ids.add(a.id);return a;});
 const states={qualified:0,unverified:1,rejected:2};
 return r.sort((a,b)=>states[a.state]-states[b.state]||(intent.filters.maximizeElevation&&(b.actualAscentMeters??-Infinity)-(a.actualAscentMeters??-Infinity))||(a.distanceDeviationKm??Infinity)-(b.distanceDeviationKm??Infinity)||b.windQuality-a.windQuality||a.id.localeCompare(b.id));
}
