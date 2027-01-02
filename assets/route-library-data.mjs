import {catalogueKindOf,landscapeAssessment,worldLandscapeFeatures} from './route-landscape-rating.mjs';
import {ROUTE_COUNTRIES,routeCountries,matchesRouteCountry,worldRouteCountries} from './route-countries.mjs?v=6';
import {getFlandersClimbs} from './flanders-climbs.mjs';

export const normalizeSearch = value => String(value??'').toLocaleLowerCase('nl').normalize('NFD').replace(/\p{Diacritic}/gu,'');
export function isRideSelectionOption(route){
 if(((route.id==='beta-siena-le-tolfe-campo'&&route.betaPackage==='siena')||(route.id==='beta-chianti-siena-campo'&&route.betaPackage==='siena-chianti')||(route.id==='beta-monte-sante-marie-siena'&&route.betaPackage==='siena-monte'))&&route.originKey==='beta-preview'&&route.betaRideDemo===true&&route.startable===false)return true;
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
const isCoast=r=>DUTCH_COAST.has(r.id)||r.betaPackage==='coast'||r.region==='Nederlandse kust';
const isSella=r=>r.betaPackage==='sellaronda'||r.region==='Dolomieten'&&/sella|gardena|pordoi|campolongo/i.test(r.id??'');
const isFrance=r=>r.betaPackage==='france'||r.region==='Franse Alpen';
const isMarmotte=r=>isFrance(r)&&/marmotte/i.test(r.id??'');
const specialId=/(?:albula|windy|windkloof|coral-passage|emerald-canopy|fjord-frost|mountain-death|track-one|track-loop|sahara|pine-mtb|pine-hollow|papendal)/i;
export const SPECIAL_HIGHLIGHTS=Object.freeze(['albula-short-side-return','albula-surava-la-punt-return','windy-ride','coral-passage','emerald-canopy','fjord-frost','mountain-of-death','track-one','sahara','pine-mtb']);
export const isSpecialRoute=r=>specialId.test(r.id??'')||/windkloof|onderwater|underwater|coral passage|emerald canopy|fjord frost|mountain of death|atletiekbaan|papendal/i.test(r.name??'');
const isWorldRound=r=>r.originKey==='world-circuit'&&['circuit','collection'].includes(r.type)&&
 !isCoast(r)&&!isSella(r)&&!isFrance(r);
export const ROUTE_COLLECTIONS=Object.freeze([
 {id:'amstel-gold-race',name:'Amstel Gold Race',matches:r=>r.collectionId==='amstel-gold-race'},
 {id:'flanders',name:'Vlaanderen / Flanders',matches:r=>r.region==='Vlaanderen'||/^(?:flanders-network-|tuesday-group-ride-flanders|tt-mountain-(?:flanders-net-|tuesday-flanders-route-)|tt-flanders-classic)/.test(r.id??'')},
 {id:'albulapas',name:'Albulapas',matches:r=>/^(?:tt-)?albula-/.test(r.id??'')},
 {id:'mont-ventoux',name:'Mont Ventoux',matches:r=>/^(?:tt-)?ventoux-/.test(r.id??'')},
 {id:'landscape-loops',name:'Swift landscapes',matches:r=>/^scenic(?:loop|pair)-/.test(r.id??'')},
 {id:'herriot-country',name:'James Herriot Country',matches:r=>/^(?:tt-(?:mountain-)?)?herriot-/.test(r.id??'')},
 {id:'dutch-coast',name:'Nederlandse kuststrook',matches:isCoast},
 {id:'sellaronda',name:'Sellaronda',matches:isSella},
 {id:'siena',name:'Toscane / Siena',matches:r=>r.betaPackage==='siena'||r.region==='Toscane'},
 {id:'marmotte',name:'La Marmotte',matches:isMarmotte},
 {id:'world',name:'Wereld · rondes en combinaties',matches:isWorldRound},
 {id:'alps',name:'Alpen (Franse en Italiaanse)',matches:r=>isFrance(r)||isSella(r)||['Dolomieten','Franse Alpen'].includes(r.region)},
 {id:'specials',name:'Specials',matches:isSpecialRoute},
 {id:'off-road',name:'Gravel en MTB',matches:r=>r.surface==='mixed'||r.surface==='trail'||r.surface==='gravel'}
]);
// Existing links using the former short-ride collection open the unified collection.
const collectionId=id=>id==='france'?'alps':id==='herriot-short'?'herriot-country':id;
export function routeCollectionRows(routes,filters={},filteredCandidates){
 // Facet counts reflect every other filter, not the current collection.
 const candidates=filteredCandidates??filterLibraryRoutes(routes,{...filters,collection:''});
 const hasMap=r=>r.map?.length>1||r.mapParts?.some(part=>part.length>1);
 return ROUTE_COLLECTIONS.map(({id,name,matches})=>{
  const all=routes.filter(matches), available=candidates.filter(matches);
  return {id,name,total:all.length,count:available.length,startableCount:available.filter(r=>r.startable!==false).length,representative:
   available.find(r=>r.startable!==false&&hasMap(r))??available.find(hasMap)??null};
 }).filter(x=>x.total>0||collectionId(filters.collection)===x.id);
}
const searchTextCache=new WeakMap();
function routeSearchText(route){
 if(!searchTextCache.has(route))searchTextCache.set(route,normalizeSearch([
  route.name,route.description,route.region,...routeCountries(route).map(c=>ROUTE_COUNTRIES[c]),
  ...landscapeAssessment(route).features
 ].join(' ')));
 return searchTextCache.get(route);
}
export function filterLibraryRoutes(routes,filters={}) {
 const q=normalizeSearch(filters.q).trim(), bounds=[
 ['distanceMeters','minDistance','maxDistance',1000],['ascentMeters','minAscent','maxAscent',1],['maxGrade','minGrade','maxGrade',1]
 ];
 function num(value) { return value===undefined||String(value).trim()==='' ? null : Number(value); }
 const collection=ROUTE_COLLECTIONS.find(group=>group.id===collectionId(filters.collection));
 return routes.filter(r=>{
  if(filters.view==='time-trial'&&!isTimeTrialRoute(r))return false;
  if(filters.view==='time-trial'&&filters.trialCategory&&r.timeTrialCategory!==filters.trialCategory)return false;
  if(filters.view&&filters.view!=='time-trial'&&catalogueKindOf(r)!==filters.view)return false;
  if(!matchesRouteCountry(r,filters.country))return false;
  if(filters.scenery){const stars=landscapeAssessment(r).stars;if(stars===null||stars<Number(filters.scenery))return false;}
  if(filters.collection&&(!collection||!collection.matches(r)))return false;
  if(q && !routeSearchText(r).includes(q))return false;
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
export function isTimeTrialRoute(route){return route?.timeTrialEligible!==false&&(route?.type==='time-trial'||route?.originKey==='time-trial'||route?.timeTrial===true);}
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
// Ventoux sections encode OSM scenery near the road and measured grade in this order.
const landscapeBits=['forest','hills','alpine','fields','heritage','built'];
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
  const grouped=route.groupedClimbs??[],groupedLegs=new Set(grouped.flatMap(c=>c.consumedLegIndices));
  const climbs=route.climbEvents?.length?route.climbEvents.map(c=>({...c})):legs.flatMap((leg,i)=>{
   if(groupedLegs.has(i))return [];
   if(leg.edge.mountainWindowKind==='climb')return [{name:route.name,start:leg.startMeters,end:leg.startMeters+leg.lengthMeters}];
   const c=leg.edge.climb, direction=leg.reverse?'reverse':'forward';
   const flanders=getFlandersClimbs(leg.edge,direction);
   if(flanders.length)return flanders.map(r=>({name:r.name,start:leg.startMeters+r.startMeters,end:leg.startMeters+r.summitMeters}));
   if(Array.isArray(leg.edge.pienzaClimbRecords))return leg.edge.pienzaClimbRecords.filter(r=>r.direction===direction&&finite(r.startMeters)&&finite(r.summitMeters)&&r.startMeters>=0&&r.summitMeters<=leg.lengthMeters&&r.summitMeters>r.startMeters).map(r=>({name:r.name,category:r.category,start:leg.startMeters+r.startMeters,end:leg.startMeters+r.summitMeters}));
   return c&&!leg.reverse&&finite(c.startMeters)&&finite(c.summitMeters)&&c.summitMeters<=leg.lengthMeters?[{name:c.name,category:c.category,start:leg.startMeters+c.startMeters,end:leg.startMeters+c.summitMeters}]:[];
  });
  if(grouped.length){climbs.push(...grouped.map(c=>({...c})));climbs.sort((a,b)=>(a.start??0)-(b.start??0));}
  if(route.mountainRoute&&route.catalogueKind==='climb'&&route.climbCategory!=null&&!climbs.length){
   climbs.push({name:route.name,category:route.climbCategory,categoryStatus:route.climbCategoryStatus,start:0,end:route.distanceMeters});
  }
  const map=legs.flatMap((leg,i)=>{
   let points=leg.edge.mapPoints??[];
   if(route.legs?.[i]?.reverse??leg.reverse)points=[...points].reverse();
   const fraction=Math.min(1,leg.lengthMeters/leg.edge.lengthMeters);
   if(fraction>=1||points.length<2)return points;
   const distances=[0];
   for(let j=1;j<points.length;j++)distances.push(distances.at(-1)+Math.hypot(points[j][0]-points[j-1][0],points[j][1]-points[j-1][1]));
   const end=distances.at(-1)*fraction,index=distances.findIndex(d=>d>=end);
   if(index<=0)return points.slice(0,1);
   const a=points[index-1],b=points[index],t=(end-distances[index-1])/(distances[index]-distances[index-1]||1);
   return [...points.slice(0,index),[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]];
  });
  const mountain=route.mountainRoute===true,timed=route.type==='time-trial'&&!mountain;
  const type=mountain?(route.catalogueKind==='combination'?'collection':route.catalogueKind):timed?'time-trial':route.category==='big'||route.category==='combined'?'collection':'circuit';
  const landscapeLegs=legs.flatMap(l=>{
   const sections=route.landscapeSections?.[l.edgeId];
   if(!sections?.length)return [{lengthMeters:l.lengthMeters,features:worldLandscapeFeatures(l.edge)}];
   const ordered=l.reverse?[...sections].reverse():sections;
   return ordered.map(([lengthMeters,mask])=>({lengthMeters,features:landscapeBits.filter((_,i)=>mask&(1<<i))}));
  });
  return [seriesRoute({id:route.id,name:route.id==='track-one'?'Papendal · atletiekbaan':translate(route.name??route.id),description:route.id==='track-one'?'Virtuele ode aan Papendal in Nederland; één kilometer per ronde. Geen exacte weergave van de echte atletiekbaan.':route.description?translate(route.description):'',region:route.region??'Tidefold',countryCodes:route.countryCodes??worldRouteCountries(legs),geographicSource:route.geographicSource,distanceMeters:route.distanceMeters,ascentMeters:summary.ascentMeters,...(graph.hillGateRoundabout?{startNodeId:route.start,finishNodeId:route.finishNodeId,courseRevision:route.courseRevision??null}:{}),...(route.courseRevision?{courseRevision:route.courseRevision,recordKey:route.recordKey??route.id+'@'+route.courseRevision}:{}),originKey:mountain?'world-mountain':timed?'time-trial':'world-circuit',type,catalogueKind:route.catalogueKind,viewMode:route.viewMode,defaultRoundGoal:route.defaultRoundGoal,flandersHills:route.flandersHills,flandersRegional:route.flandersRegional,timeTrialEligible:route.timeTrialEligible,timeTrial:mountain&&route.timeTrialEligible!==false,timeTrialCategory:(timed||mountain)&&route.timeTrialEligible!==false?route.category:null,timeTrialTier:(timed||mountain)&&route.timeTrialEligible!==false?route.challengeTier??null:null, startLabel:route.startLabel,finishLabel:route.finishLabel,source:route.source??'Wereldkaart',surface:summary.surface,climbs,map,landscapeLegs,durationPerLap:!timed&&!mountain},position)];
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
