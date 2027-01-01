import {withWorldMountainWindows} from './world-mountain-window.mjs';
import {FLANDERS_EDGE,getFlandersClimbs} from './flanders-climbs.mjs';
// Build finite courses from existing, connected roads. Window coordinates are
// measured in the parent road's chainage and never change its geometry.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function heightAt(profile,d){
 if(!profile?.length)return 0;
 let lo=0,hi=profile.length-1;
 while(hi-lo>1){const mid=(lo+hi)>>1;if(profile[mid][0]<d)lo=mid;else hi=mid;}
 const [a,y]=profile[lo],[b,z]=profile[hi];
 return y+(z-y)*clamp((d-a)/(b-a||1),0,1);
}
function roadHeight(edge,d){return edge.nativePoseAt?.(d)?.y??heightAt(edge.elevationProfile,d);}
function windowPoints(points,from,to){
 if(!Array.isArray(points)||points.length<2)throw Error('Ontbrekende bergweg');
 const stations=[0];
 for(let i=1;i<points.length;i++)stations.push(stations.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
 const total=stations.at(-1);
 const point=t=>{
  const d=t*total;let i=1;while(i<stations.length-1&&stations[i]<d)i++;
  const f=(d-stations[i-1])/(stations[i]-stations[i-1]||1);
  return points[i-1].map((v,j)=>v+(points[i][j]-v)*f);
 };
 return [point(from),...points.filter((_,i)=>stations[i]>from*total&&stations[i]<to*total),point(to)];
}
export function withWorldMountainSlice(graph,trial){
 if(trial?.mountainSlices)return withWorldMountainWindows(graph,trial);
 const slice=trial?.mountainSlice;if(!slice)return graph;
 const parent=graph.segments.find(e=>e.id===slice.edgeId);
 if(!parent||!(slice.from>=0&&slice.to<=parent.lengthMeters&&slice.to>slice.from))throw Error('Ongeldig klimdeel');
 const {from,to}=slice,id=trial.edges[0].replace(/^-/,'');
 if(graph.segments.some(e=>e.id===id))return graph;
 const length=to-from,points=windowPoints(parent.mapPoints,from/parent.lengthMeters,to/parent.lengthMeters);
 const a=id+'-a',b=id+'-b';
 const nodes=[...graph.nodes,{id:a,x:points[0][0],y:points[0][1],elevationMeters:roadHeight(parent,from)},
  {id:b,x:points.at(-1)[0],y:points.at(-1)[1],elevationMeters:roadHeight(parent,to)}];
 const profile=(source,at)=>[[0,at(from)],...(source??[]).filter(([d])=>d>from&&d<to).map(([d,h])=>[d-from,h]),[length,at(to)]];
 const edge={id,name:trial.name,from:a,to:b,kind:parent.kind,lengthMeters:length,mapPoints:points,
  sourceEdgeId:parent.id,elevationProfile:profile(parent.elevationProfile,d=>roadHeight(parent,d))};
 if(parent.flandersRoad)Object.assign(edge,{flandersRoad:parent.flandersRoad,flandersNetwork:true,geometryNativeExact:true,geometryExtension:true,
  roadWidthMeters:parent.roadWidthMeters,surfaceSource:{id:parent.id,from:from/parent.lengthMeters,to:to/parent.lengthMeters}});
 if(parent.id===FLANDERS_EDGE)Object.assign(edge,{sourceFrom:from,sourceTo:to,geometryNativeExact:true,geometryExtension:true,
  surfaceSource:{id:parent.id,from:from/parent.lengthMeters,to:to/parent.lengthMeters}});
 if(parent.sourceElevationProfile)edge.sourceElevationProfile=profile(parent.sourceElevationProfile,d=>heightAt(parent.sourceElevationProfile,d));
 if(parent.nativePoseAt){
  edge.nativePoseAt=d=>parent.nativePoseAt(from+clamp(d,0,length));
  edge.nativeGradeAt=d=>parent.nativeGradeAt(from+clamp(d,0,length));
 }
 if(parent.sharedRoad)edge.sharedRoad={...parent.sharedRoad,sample:t=>parent.sharedRoad.sample((from+clamp(t,0,1)*length)/parent.lengthMeters)};
 edge.mountainWindowKind=trial.catalogueKind;
 if(trial.catalogueKind==='climb'&&!trial.edges[0].startsWith('-'))edge.climb={name:trial.name,startMeters:0,summitMeters:length};
 if(parent.id===FLANDERS_EDGE&&edge.climb){
  const record=getFlandersClimbs(parent).find(c=>c.startMeters===from&&c.summitMeters===to);
  if(record)edge.climb={...record,segmentId:id,startMeters:0,summitMeters:length};
 }
 return {...graph,nodes,segments:[...graph.segments,edge]};
}
function detectedClimbs(edge){
 const result=[],step=50,length=edge.lengthMeters;
 if(!edge.elevationProfile?.length||length<1500)return result;
 let low=0,high=0,lowH=roadHeight(edge,0),highH=lowH;
 const save=()=>{
  if(high-low>=1500&&highH-lowH>=150&&(highH-lowH)/(high-low)>=.025)
   result.push({name:edge.name+' · klim '+(result.length+1),from:low,to:high,reverse:false});
 };
 for(let d=Math.min(step,length);d<=length;d=Math.min(length,d+step)){
  const h=roadHeight(edge,d);
  if(h<lowH&&highH-lowH<40){low=d;lowH=h;high=d;highH=h;}
  else if(h>=highH){high=d;highH=h;}
  else if(highH-h>=40){save();low=high=d;lowH=highH=h;}
  if(d===length)break;
 }
 save();return result;
}
export const FLANDERS_DERIVED_ROUTE_LIMIT=25;
// Fail closed during catalogue generation rather than publish an unbounded graph search.
// A deliberate catalogue expansion requires review of both budgets; legacy ID lookup
// remains independent so saved rides do not become unavailable.
export const WORLD_GENERATED_ROUTE_LIMIT=256;
export const WORLD_ROUTE_SEARCH_LIMIT=200000;
export function worldMountainTrials(graph,existing=[]){return buildWorldMountainTrials(graph,existing,null);}
export function findLegacyWorldMountainCombination(graph,existing,id){
 if(typeof id!=='string'||!/^tt-mountain-combo-[a-z0-9]+$/.test(id))return null;
 return buildWorldMountainTrials(graph,existing,id)[0]??null;
}
function buildWorldMountainTrials(graph,existing,legacyId){
 const trials=[],flandersCandidates=[],signatures=new Set(existing.map(r=>r.edges?.join('|')));
 let flandersCount=0,legacyFound=null,expansions=0;
 function guardRows(){
  if(!legacyId&&trials.length>WORLD_GENERATED_ROUTE_LIMIT)
   throw Error('World mountain catalogue exceeded generated route budget');
 }
 function guardSearch(){
  if(!legacyId&&++expansions>WORLD_ROUTE_SEARCH_LIMIT)
   throw Error('World mountain catalogue exceeded search budget');
 }
 const isFlanders=e=>!!e&&(e.id===FLANDERS_EDGE||e.flandersNetwork===true||e.id.startsWith('flanders-net-')); 
 const edges=new Map(graph.segments.map(e=>[e.id,e]));
 function add(edge,record,key){
  if(legacyId)return;
  const reverse=record.reverse===true,from=record.from,to=record.to;
  if(!(to>from&&from>=0&&to<=edge.lengthMeters))return;
  const prefix='tt-mountain-'+edge.id+'-'+key;
  const emit=(lo,hi,label,suffix,down)=>{
   if(isFlanders(edge)&&flandersCount>=FLANDERS_DERIVED_ROUTE_LIMIT)return;
   if(isFlanders(edge))flandersCount++;
   const travelReverse=down?!reverse:reverse;
   const id=prefix+suffix+(down?'-down':'-up'),sliceId='mountain-window-'+id.slice(3);
   const a=sliceId+'-a',b=sliceId+'-b';
   trials.push({id,name:record.name+(down?' · afdaling':'')+(label?' · '+label:''),category:'mountain',terrainType:'alpine-climb',
    description:edge.flandersNetwork?'Ontworpen Vlaamse klimweg. '+(down?'Afdaling':'Beklimming')+' met eigen profiel en ondergrond.':undefined,
    catalogueKind:down?'descent':'climb',...(edge.flandersNetwork||edge.id===FLANDERS_EDGE?{region:'Vlaanderen',countryCodes:['BE'],geographicSource:edge.geographicSource??'recorded-gpx'}:{}),start:travelReverse?b:a,
    startLabel:down?'Boveneinde':'Begin klimdeel',finishLabel:down?'Einde afdaling':'Einde klimdeel',
    edges:[(travelReverse?'-':'')+sliceId],mountainSlice:{edgeId:edge.id,from:lo,to:hi}});
   guardRows();
  };
  // Timed courses may use the same road. Keep an untimed route available too.
  for(const down of [false,true])emit(from,to,'','',down);
  if(to-from>=8000){
   const mid=(from+to)/2;
   for(const down of [false,true]){
    emit(from,mid,reverse?'2e helft':'1e helft','-a',down);
    emit(mid,to,reverse?'1e helft':'2e helft','-b',down);
   }
  }
 }
 for(const edge of graph.segments){
  if(edge.mountainCatalogueManaged||edge.albulaCatalogueManaged||edge.kind==='rail-route')continue;
  if(edge.id===FLANDERS_EDGE){
   const seen=new Set();
   for(const c of getFlandersClimbs(edge)){
    if(seen.has(c.name))continue;
    seen.add(c.name);add(edge,{name:c.name,from:c.startMeters,to:c.summitMeters},c.name==='Paterberg'?'paterberg':'oude-kwaremont');
   }
  }else if(edge.climb){
   add(edge,{name:edge.climb.name,from:edge.climb.startMeters??0,to:edge.climb.summitMeters??edge.lengthMeters},'main');
  }else if(edge.pienzaClimbRecords?.length){
   edge.pienzaClimbRecords.forEach((c,i)=>{
    const reverse=c.direction==='reverse';
    add(edge,{name:c.name,from:reverse?edge.lengthMeters-c.summitMeters:c.startMeters,
     to:reverse?edge.lengthMeters-c.startMeters:c.summitMeters,reverse},'named-'+(i+1));
   });
  }else if(['gpx-route','gpx-connector','gpx-descent'].includes(edge.kind)){
   detectedClimbs(edge).forEach((c,i)=>add(edge,c,'profile-'+(i+1)));
  }
 }
 // Take every contiguous sequence of distinct named mountains from the
 // existing itineraries, including the opposite direction where connected.
 const used=new Set([...signatures]);
 function addCombination(direction,curated=false){
  if(legacyFound)return;
  const key=direction.join('|');if(used.has(key))return;
  const flanders=direction.some(t=>isFlanders(edges.get(t.replace(/^-/ ,''))));
  // Only authored itineraries can supply a Flemish combination. Do not mix regions.
  if(!legacyId&&flanders&&(!curated||!direction.every(t=>{const e=edges.get(t.replace(/^-/ ,''));return isFlanders(e)||e?.id==='tuesday-flanders-close';})))return;
  const first=edges.get(direction[0].replace(/^-/ ,'')),lastToken=direction.at(-1),last=edges.get(lastToken.replace(/^-/ ,''));
  if(!first||!last)return;
  const start=direction[0].startsWith('-')?first.to:first.from,finish=lastToken.startsWith('-')?last.from:last.to;
  if(start===finish)return;
  const names=direction.filter(t=>edges.get(t.replace(/^-/ ,''))?.climb).map(t=>edges.get(t.replace(/^-/ ,'')).climb.name+(t.startsWith('-')?' · afdaling':''));
  let hash=2166136261;for(const c of key)hash=Math.imul(hash^c.charCodeAt(0),16777619);
  const id='tt-mountain-combo-'+(hash>>>0).toString(36);
  if(legacyId&&id!==legacyId)return;
  used.add(key);
  const links=direction.filter(t=>!edges.get(t.replace(/^-/ ,''))?.climb).map(t=>edges.get(t.replace(/^-/ ,''))?.name).filter(Boolean);
  const trial={id,name:names.join(' → '),category:'mountain',
   terrainType:'alpine-climb',catalogueKind:'combination',...((direction.every(t=>{const e=edges.get(t.replace(/^-/ ,''));return e?.flandersNetwork||e?.id===FLANDERS_EDGE||e?.id==='tuesday-flanders-close';}))?{region:'Vlaanderen',countryCodes:['BE'],geographicSource:'designed'}:{}),start,startLabel:graph.nodes.find(n=>n.id===start)?.name??start,
   finishLabel:graph.nodes.find(n=>n.id===finish)?.name??finish,description:links.length?'Via '+links.join(' · '):'',edges:direction};
  if(legacyId){legacyFound=trial;return;}
  if(flanders){guardSearch();flandersCandidates.push(trial);}else trials.push(trial);
  guardRows();
 }
 for(const route of existing){
  const tokens=route.edges??[];
  const hits=tokens.map((t,i)=>edges.get(t.replace(/^-/ ,''))?.climb?i:-1).filter(i=>i>=0);
  for(let i=0;i<hits.length;i++)for(let j=i+1;j<hits.length;j++){
   guardSearch();
   const part=tokens.slice(hits[i],hits[j]+1);
   if(new Set(part.map(t=>t.replace(/^-/ ,''))).size!==part.length)continue;
   for(const direction of [part,[...part].reverse().map(t=>t.startsWith('-')?t.slice(1):'-'+t)])addCombination(direction,true);
  }
 }
 // Also discover paths absent from the curated itineraries. Visit each node
 // once, so loops, repeated roads and off-road links do not create detours.
 const adjacent=new Map(graph.nodes.map(n=>[n.id,[]]));
 for(const edge of graph.segments){
  if(edge.mountainCatalogueManaged||edge.albulaCatalogueManaged||(!legacyId&&isFlanders(edge)))continue;
  // The scenic district has a single access to the named mountain network. Its
  // internal loops cannot connect two distinct named climbs without revisiting
  // that access, so exclude them from simple mountain-path discovery.
  if(edge.scenicLoop||edge.from===edge.to||['sand','trail','rail-route'].includes(edge.kind))continue;
  adjacent.get(edge.from)?.push({edge,to:edge.to,token:edge.id});
  adjacent.get(edge.to)?.push({edge,to:edge.from,token:'-'+edge.id});
 }
 for(const first of graph.segments.filter(e=>e.climb&&(legacyId||!isFlanders(e))))for(const reverse of [false,true]){
  if(legacyFound)break;
  const start=reverse?first.to:first.from,end=reverse?first.from:first.to;
  const visit=(node,path,seen,count)=>{
   if(legacyFound)return;
   for(const {edge,to,token} of adjacent.get(node)??[]){
    guardSearch();
    if(legacyFound)return;
    if(seen.has(to))continue;
    const next=[...path,token],mountains=count+(edge.climb?1:0);
    if(edge.climb&&mountains>=2)addCombination(next);
    if(mountains<3)visit(to,next,new Set([...seen,to]),mountains);
   }
  };
  visit(end,[(reverse?'-':'')+first.id],new Set([start,end]),1);
 }
 if(legacyId)return legacyFound?[{...legacyFound,mountainRoute:true}]:[];
 // Keep a small, varied selection of authored, uphill Flemish combinations.
 // Individual named climbs and descents take priority within the same limit.
 const climbsFor=t=>t.edges.filter(token=>edges.get(token.replace(/^-/ ,''))?.climb);
 const choices=flandersCandidates.filter(t=>{const c=climbsFor(t);return c.length>=2&&c.length<=3&&c.every(token=>!token.startsWith('-'));});
 const selectedClimbs=new Set();
 const overlap=t=>climbsFor(t).filter(token=>selectedClimbs.has(token)).length;
 while(flandersCount<FLANDERS_DERIVED_ROUTE_LIMIT&&choices.length){
  choices.sort((a,b)=>overlap(a)-overlap(b)||climbsFor(a).length-climbsFor(b).length||a.edges.length-b.edges.length||a.id.localeCompare(b.id));
  const next=choices.shift();trials.push(next);flandersCount++;guardRows();
  for(const token of climbsFor(next))selectedClimbs.add(token);
 }
 const variants=new Map();
 for(const trial of trials.filter(t=>t.catalogueKind==='combination')){
  if(!variants.has(trial.name))variants.set(trial.name,[]);
  variants.get(trial.name).push(trial);
 }
 for(const group of variants.values())if(group.length>1){
  group.sort((a,b)=>a.edges.length-b.edges.length||a.id.localeCompare(b.id));
  group.forEach((trial,i)=>{trial.name+=' · variant '+(i+1);});
 }
 return trials.map(trial=>({...trial,mountainRoute:true}));
}
