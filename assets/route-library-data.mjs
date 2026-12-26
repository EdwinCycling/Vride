import {catalogueKindOf,landscapeAssessment,worldLandscapeFeatures} from './route-landscape-rating.mjs';

export const normalizeSearch = value => String(value??'').toLocaleLowerCase('nl').normalize('NFD').replace(/\p{Diacritic}/gu,'');
export function isRideSelectionOption(route){
 if(route.startable===false||route.originKey==='beta-preview')return false;
 const connector=route.type==='segment'||route.catalogueKind==='point-to-point'||/connector|verbinding/i.test(route.id);
 return !(connector&&route.type!=='time-trial'&&route.type!=='climb'&&route.type!=='descent'&&
  Number.isFinite(route.distanceMeters)&&route.distanceMeters<5000);
}
const finite = Number.isFinite;
export function inclineSeries(distance,sample,count=Math.max(2,Math.min(900,1+Math.ceil(distance/50)))) {
 return Array.from({length:count},(_,i)=>{
  const d=i*distance/(count-1),lo=Math.max(0,d-50),hi=Math.min(distance,d+50);
  return {distance:d,elevation:sample(d),grade:hi>lo?100*(sample(hi)-sample(lo))/(hi-lo):0};
 });
}
const DUTCH_COAST=new Set(['hoek-f1','hoek-f1-molenslag-bypass']);
export const ROUTE_COLLECTIONS=Object.freeze([
 {id:'dutch-coast',name:'Nederlandse kust',matches:r=>DUTCH_COAST.has(r.id)||r.betaPackage==='coast'},
 {id:'alps',name:'Alpen',matches:r=>['Dolomieten','Franse Alpen'].includes(r.region)||['sellaronda','france'].includes(r.betaPackage)},
 {id:'off-road',name:'Gravel en MTB',matches:r=>r.surface==='mixed'||r.surface==='trail'},
 {id:'short',name:'Korter dan 30 min',matches:r=>Number.isFinite(r.estimatedSeconds)&&r.estimatedSeconds<1800}
]);
export function routeCollectionRows(routes,filters={}){
 // Facet counts reflect every other filter, not the current collection.
 const candidates=filterLibraryRoutes(routes,{...filters,collection:''});
 return ROUTE_COLLECTIONS.map(({id,name,matches})=>{
  const all=routes.filter(matches), available=candidates.filter(matches);
  return {id,name,total:all.length,count:available.length,startableCount:available.filter(r=>r.startable!==false).length,representative:
   available.find(r=>r.startable!==false&&r.map?.length>1)??available.find(r=>r.map?.length>1)??null};
 }).filter(x=>x.total>0||filters.collection===x.id);
}
export function filterLibraryRoutes(routes,filters={}) {
 const q=normalizeSearch(filters.q).trim(), bounds=[
 ['distanceMeters','minDistance','maxDistance',1000],['ascentMeters','minAscent','maxAscent',1],['maxGrade','minGrade','maxGrade',1]
 ];
 function num(value) { return value===undefined||String(value).trim()==='' ? null : Number(value); }
 const collection=ROUTE_COLLECTIONS.find(group=>group.id===filters.collection);
 return routes.filter(r=>{
  if(filters.view&&catalogueKindOf(r)!==filters.view)return false;
  if(filters.scenery){const stars=landscapeAssessment(r).stars;if(stars===null||stars<Number(filters.scenery))return false;}
  if(filters.collection&&(!collection||!collection.matches(r)))return false;
  if(q && !normalizeSearch([r.name,r.description,r.region,...landscapeAssessment(r).features].join(' ')).includes(q))return false;
  for(const [key,minKey,maxKey,scale] of bounds){
   const min=num(filters[minKey]),max=num(filters[maxKey]),v=r[key];
   if(min!==null&&(!finite(min)||!finite(v)||v<min*scale))return false;
   if(max!==null&&(!finite(max)||!finite(v)||v>max*scale))return false;
  }
  for(const attr of ['terrain','surface','type','direction']) if(filters[attr]&&r[attr]!==filters[attr])return false;
  if(filters.duration){
   const v=finite(r.estimatedSeconds)?r.estimatedSeconds:null;
   if(filters.duration==='unknown'){if(v!==null)return false;} else if(v===null || filters.duration==='short'&&v>=1800 || filters.duration==='middle'&&(v<1800||v>3600) || filters.duration==='long'&&v<=3600)return false;
  }
  return true;
 });
}
function terrainOf(distance,ascent) {
 if(!finite(distance)||!finite(ascent)||distance<=0)return null;
 const gradientDensity=ascent/(distance/1000);
 return gradientDensity>=28?'mountain':gradientDensity>=10?'hills':'flat';
}
function seriesRoute(fields,sample) {
 const profile=inclineSeries(fields.distanceMeters,sample);
 const maxGrade=Math.max(0,...profile.map(p=>p.grade));
 return {...fields,profile,maxGrade,terrain:terrainOf(fields.distanceMeters,fields.ascentMeters)};
}
export function worldLibraryRoutes({graph,definitions,compile,summarize,translate=x=>x}){
 return definitions.flatMap(definition=>{
  if(definition.catalogHidden)return []; // Retain graph definition for saved rides; hide only its catalogue card.
  let route;try{route=compile(graph,definition,{includeProfileLegs:true});}catch{return [];}
  const legs=route.profileLegs;
  if(!legs?.length||!(route.distanceMeters>0))return [];
  const summary=summarize(route,graph);
  const position=d=>{
   const leg=legs.find(l=>d<=l.startMeters+l.lengthMeters)||legs.at(-1);
   const p=Math.max(0,Math.min(leg.lengthMeters,d-leg.startMeters));const sample=route.catalogueKind?leg.sampleElevation:leg.sampleRecordedElevation;return sample(leg.reverse?leg.lengthMeters-p:p);
  };
  const climbs=legs.flatMap(leg=>{
   const c=leg.edge.climb, direction=leg.reverse?'reverse':'forward';
   if(Array.isArray(leg.edge.pienzaClimbRecords))return leg.edge.pienzaClimbRecords.filter(r=>r.direction===direction&&finite(r.startMeters)&&finite(r.summitMeters)&&r.startMeters>=0&&r.summitMeters<=leg.lengthMeters&&r.summitMeters>r.startMeters).map(r=>({name:r.name,category:r.category,start:leg.startMeters+r.startMeters,end:leg.startMeters+r.summitMeters}));
   return c&&!leg.reverse&&finite(c.startMeters)&&finite(c.summitMeters)&&c.summitMeters<=leg.lengthMeters?[{name:c.name,category:c.category,start:leg.startMeters+c.startMeters,end:leg.startMeters+c.summitMeters}]:[];
  });
  const map=legs.flatMap(leg=>{const points=leg.edge.mapPoints??[];return leg.reverse?[...points].reverse():points;});
  return [seriesRoute({id:route.id,name:translate(route.name??route.id),description:route.description?translate(route.description):'',region:'Tidefold',distanceMeters:route.distanceMeters,ascentMeters:summary.ascentMeters,originKey:route.type==='time-trial'?'time-trial':'world-circuit',type:route.type==='time-trial'?'time-trial':route.category==='big'||route.category==='combined'?'collection':'circuit',catalogueKind:route.catalogueKind, startLabel:route.startLabel,finishLabel:route.finishLabel,source:'Wereldkaart',surface:summary.surface,climbs,map,landscapeLegs:legs.map(l=>({lengthMeters:l.lengthMeters,features:worldLandscapeFeatures(l.edge)})),durationPerLap:route.type!=='time-trial'},position)];
 });
}
export function standaloneLibraryRoute({id,name,description,distanceMeters,road,region,surface='road',source='Losse rit',sampleElevation}){
 if(!finite(distanceMeters)||distanceMeters<=0||!Array.isArray(road)||road.length<2)
  return {id,name,description,region,distanceMeters:finite(distanceMeters)?distanceMeters:null,source,type:'standalone',surface};
 let station=0;
 const pts=road.map(([x,y,z],i)=>{
  if(i)station+=Math.hypot(x-road[i-1][0],y-road[i-1][1],z-road[i-1][2]);
  return [station,y];
 });
 const sample=typeof sampleElevation==='function'?sampleElevation:d=>{
  const target=d/distanceMeters*station;
  let left=0,right=pts.length-1;
  while(right-left>1){const mid=(left+right)>>1;if(pts[mid][0]<target)left=mid;else right=mid;}
  const [a,y]=pts[left],[b,h]=pts[right];return b>a?y+(h-y)*(target-a)/(b-a):y;
 };
 let ascentMeters=0,previous=sample(0);
 for(let d=25;d<distanceMeters;d+=25){const y=sample(d);ascentMeters+=Math.max(0,y-previous);previous=y;}
 ascentMeters+=Math.max(0,sample(distanceMeters)-previous);
 return seriesRoute({id,name,description,region,distanceMeters,ascentMeters,surface,source,type:'standalone',durationPerLap:id==='leckhampton',map:road.map(([x,,z])=>[x,z]),climbs:[]},sample);
}

export function normalizeClimbLibrary(bundle){
 const trusted=bundle?.schema==='vride.bibliotheek/kaartorientaties@1'?bundle.rows:[];
 return (trusted||[]).flatMap(r=>{
  if(!['omhoog','omlaag'].includes(r.direction)||!finite(r.distanceMeters)||r.distanceMeters<=0||!r.profile?.length||r.profile[0].distance!==0||
   !r.profile.every((p,i)=>finite(p.distance)&&finite(p.elevation)&&(i===0||p.distance>r.profile[i-1].distance))||
   Math.abs(r.profile.at(-1).distance-r.distanceMeters)>.01)return [];
  const type=r.direction==='omlaag'?'descent':'climb';
  const pts=r.profile;
  const sample=d=>{let l=0,h=pts.length-1;while(h-l>1){let m=(l+h)>>1;if(pts[m].distance<d)l=m;else h=m;}const a=pts[l],b=pts[h];return a.elevation+(b.elevation-a.elevation)*(Math.max(a.distance,Math.min(d,b.distance))-a.distance)/(b.distance-a.distance);};
  return [{id:r.id,realNativeId:null,name:r.name,start:r.start,end:r.end,description:r.proof,region:'Franse Alpen',source:'La Marmotte',attribution:bundle.attribution,type:'climb',originKey:'climb',direction:r.direction==='omlaag'?'down':'up',routeType:type,terrain:'mountain',surface:'road',distanceMeters:r.distanceMeters,ascentMeters:r.ascentMeters,descentMeters:r.descentMeters,maxGrade:r.maxClimbPercentOver100m,availability:r.status==='deelrit'?'partial':'map-only',startable:false,allowLeaderboard:false,profile:inclineSeries(r.distanceMeters,sample),minutes:null,estimatedSeconds:null,estimateQuality:'unknown'}];
 });
}
