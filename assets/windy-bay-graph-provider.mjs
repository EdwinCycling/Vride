// Route-specific source overlay. Shared render graph remains unchanged.
import {windyBayArc,windyBayAuthoredLegs,WINDY_BAY_REVISION} from './windy-bay-authored-owner.mjs?v=1';
import {compileWorldCircuit,WORLD_CIRCUITS} from './world-circuits.js?v=71';
import {windyBayEnabled,isWindyBayNamed} from './windy-bay-mode.mjs?v=1';
import {createElevationProfileSampler,createWorldRouteRuntime} from './world-route-runtime.js?v=45';
import {createPolylineSampler} from './world-scenery.js?v=8';
import {connectStreetFanLevels} from './world-junctions.js?v=19';
import {createWorldRoadLayout,createWorldRideSurface} from './ride-surface.js?v=35';
const WIND='windy-canyon',HILL='hill-to-bay',A='windy-bay-authored-wind-anchor',B='windy-bay-authored-hill-anchor',WS='windy-bay-wind-slice',HS='windy-bay-hill-slice',ARC='windy-bay-hairpin';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function canonicalHeights(graph){const n=new Map(graph.nodes.map(n=>[n.id,{n,sum:0,count:0}]));for(const e of graph.segments){const p=e.elevationProfile??[],a=Number(p[0]?.[1]??e.profileBaseMeters??0),b=Number(p.at(-1)?.[1]??e.profileBaseMeters??0);for(const [id,y] of [[e.from,a],[e.to,b]]){const q=n.get(id);q.sum+=y;q.count++;}}return new Map([...n].map(([id,q])=>[id,Number.isFinite(Number(q.n.elevationMeters))?Number(q.n.elevationMeters):q.sum/Math.max(1,q.count)]));}
function sourcePoints(edge,end,pose){const p=edge.mapPoints,along=[0];for(let i=1;i<p.length;i++)along.push(along.at(-1)+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));const limit=end/edge.lengthMeters*along.at(-1),q=pose(end);return [...p.filter((_,i)=>along[i]<limit).map(v=>[...v]),[q.x,q.z]];}
/** An itinerary overlay, not a rewrite of the shared world graph. The original
 * source mesh graph remains authoritative for streaming and all other routes.
 * This function only prepares a graph for the exact selected named itinerary;
 * native owner readiness must be proven independently before callers mount it. */
export function prepareWindyBayRuntimeProvider({graph,circuit,qa=false,ownerRevision=null,ownerGraphRevision=null,sourceSurface=null}){
 if(qa!==true||ownerRevision!==WINDY_BAY_REVISION||!circuit||!graph)return null;
 if(!['fjord-frost-windy','fjord-frost-windy-reverse'].includes(circuit.id)||circuit.start!=='coast-start')return null;
 if(graph.hillGateRoundabout&&!graph.hillGateRoundabout.revision)return null;const graphRevision=graph.hillGateRoundabout?.revision??'legacy',active=graphRevision!=='legacy';if(active&&(graphRevision!=='hill-gate-roundabout-r1'||ownerGraphRevision!==graphRevision)||!active&&ownerGraphRevision&&ownerGraphRevision!=='legacy')return null;
 const base=compileWorldCircuit(graph,circuit,{includeProfileLegs:true}),by=new Map(graph.segments.map(e=>[e.id,e])),legacyLegs=circuit.edges.map(t=>{const direction=t.startsWith('-')?-1:1,id=direction===-1?t.slice(1):t,e=by.get(id);return{id,direction,lengthMeters:e?.hillRoundaboutSource?.originalLengthMeters??e?.lengthMeters};}),legacy=windyBayAuthoredLegs(legacyLegs,{routeId:circuit.id});if(!legacy)return null;
 const windLength=by.get(WIND).lengthMeters,hillLength=by.get(HILL).lengthMeters;if(active&&(by.get(HILL).hillRoundaboutSource?.revision!==graphRevision||Math.abs(hillLength-3783.1359361362893)>1e-7)||!active&&hillLength!==3900||windLength!==10000)throw Error('Windy Bay source revision mismatch');
 const ends={[WIND]:windLength-14,[HILL]:hillLength-16},windows={[WIND]:windLength-40,[HILL]:hillLength-50},sourceAnchors={wind:{id:WIND,length:windLength,end:ends[WIND],ratio:ends[WIND]/windLength},hill:{id:HILL,length:hillLength,end:ends[HILL],ratio:ends[HILL]/hillLength}},chain={...legacy,lengthMeters:base.distanceMeters+legacy.delta,originalLengthMeters:base.distanceMeters};
 const heights=canonicalHeights(graph),nodes=graph.nodes.map(n=>({...n,elevationMeters:heights.get(n.id)})),originalBy=new Map(base.profileLegs.map(l=>[l.edgeId,l])),arc=windyBayArc();
 // Build a disposable *source* surface identical to the existing rendered
 // apron/road layouts. connectStreetFanLevels mutates only these cloned edges.
 const sourceGraph={...graph,nodes:graph.nodes.map(n=>({...n})),segments:graph.segments.map(e=>({...e}))};const cache=new WeakMap(),h=(p,m)=>{if(!cache.has(p))cache.set(p,createElevationProfileSampler(p));return cache.get(p)(m);};const surface=sourceSurface??(()=>{const aprons=connectStreetFanLevels(sourceGraph,h),layoutEdges=sourceGraph.segments.filter(e=>e.from==='bay-junction'||e.to==='bay-junction');return createWorldRideSurface(new Map(layoutEdges.map(e=>[e.id,createWorldRoadLayout(e,h)])),{aprons});})();
 const rawPose=(id,m)=>{const e=by.get(id),t=clamp(m/e.lengthMeters,0,1),p=e.nativePoseAt?.(m)??e.sharedRoad?.sample(t),xy=p?[p.x,p.z]:samplers.get(id)(t);return{x:xy[0],z:xy[1]};};const samplers=new Map([WIND,HILL].map(id=>[id,createPolylineSampler(by.get(id).mapPoints)]));
 const fullPose=(id,m)=>{const a=rawPose(id,m),start=windows[id];if(m<=start)return a;const e=by.get(id),b=surface.sample({id,ratio:m/e.lengthMeters,direction:1},0,{}),t=clamp(m-start,0,1),w=t*t*(3-2*t);if(!b)throw Error('Windy Bay source pose unavailable');return{x:a.x+(b.x-a.x)*w,z:a.z+(b.z-a.z)*w};};
 const sourceElevation=(id,m)=>originalBy.get(id).sampleElevation(m),physicalElevation=(id,m)=>{const e=by.get(id),p=surface.sample({id,ratio:m/e.lengthMeters,direction:1},0,{});if(!p||!Number.isFinite(p.y))throw Error('Windy Bay source surface unavailable');return p.y-.12;};
 const revised=(id,m)=>{const start=windows[id],v=sourceElevation(id,m);if(m<=start)return v;const t=clamp(m-start,0,1),w=t*t*(3-2*t);return v+(physicalElevation(id,m)-v)*w;};
 const pa=arc.sample(0),pb=arc.sample(arc.length),wa=fullPose(WIND,ends[WIND]),hb=fullPose(HILL,ends[HILL]);if(Math.hypot(pa.x-wa.x,pa.z-wa.z)>.002||Math.hypot(pb.x-hb.x,pb.z-hb.z)>.002||Math.abs(revised(WIND,ends[WIND]))>1e-6||Math.abs(revised(HILL,ends[HILL]))>1e-6)throw Error('Windy Bay original anchor/profile changed '+JSON.stringify({pa,pb,wa,hb,e1:revised(WIND,ends[WIND]),e2:revised(HILL,ends[HILL]),physical1:surface.sample({id:WIND,ratio:sourceAnchors.wind.ratio,direction:1},0,{}),physical2:surface.sample({id:HILL,ratio:sourceAnchors.hill.ratio,direction:1},0,{})}));
 nodes.push({id:A,name:'Windy Bay source anchor',kind:'junction',x:pa.x,y:pa.z,elevationMeters:0},{id:B,name:'Windy Bay hill anchor',kind:'junction',x:pb.x,y:pb.z,elevationMeters:0});
 function slice(id,end,to,newId){const e=by.get(id),elevation=m=>revised(id,clamp(m,0,end)),nativePoseAt=m=>({...fullPose(id,clamp(m,0,end)),y:elevation(m)}),nativeGradeAt=m=>{const a=Math.max(0,m-.1),b=Math.min(end,m+.1);return b>a?100*(elevation(b)-elevation(a))/(b-a):0;};const stations=[0,...e.elevationProfile.map(x=>x[0]).filter(m=>m>0&&m<end),...Array.from({length:Math.ceil(end-windows[id])},(_,i)=>windows[id]+i).filter(m=>m<end),end].sort((a,b)=>a-b);const unique=[...new Set(stations)];return {...e,id:newId,sourceEdgeId:e.sourceEdgeId??id,to,lengthMeters:end,mapPoints:sourcePoints(e,end,m=>fullPose(id,m)),elevationProfile:unique.map(m=>[m,elevation(m)]),profileBaseMeters:elevation(0),sourceElevationProfile:undefined,sharedRoad:undefined,nativePoseAt,nativeGradeAt,canonicalElevationAt:elevation,surfaceSource:{id,from:0,to:end/e.lengthMeters},...(e.hillRoundaboutSource?{hillRoundaboutSource:{...e.hillRoundaboutSource,sourceTo:e.hillRoundaboutSource.sourceFrom+end}}:{}),windyBaySourceSlice:{sourceId:id,from:0,to:end,originalLengthMeters:e.lengthMeters,revision:WINDY_BAY_REVISION}};}
 const wind=slice(WIND,ends[WIND],A,WS),hill=slice(HILL,ends[HILL],B,HS),arcStations=Array.from({length:Math.ceil(arc.length/.15)+1},(_,i)=>i*arc.length/Math.ceil(arc.length/.15)),curve={id:ARC,name:'Windy Bay hairpin',kind:'connector',from:A,to:B,lengthMeters:arc.length,mapPoints:arcStations.map(m=>{const p=arc.sample(m);return[p.x,p.z];}),elevationProfile:[[0,0],[arc.length,0]],profileBaseMeters:0,nativePoseAt:m=>{const p=arc.sample(m);return{...p,y:0};},nativeGradeAt:()=>0,canonicalElevationAt:()=>0,windyBayAuthoredOwner:{revision:WINDY_BAY_REVISION,roadY:.12,halfWidth:3},geometryNativeExact:true};
 const overlay={...graph,nodes,segments:[...graph.segments,wind,hill,curve]};const edges=[...base.edges];const i=edges.findIndex((a,i)=>a===WIND&&edges[i+1]==='-'+HILL||a===HILL&&edges[i+1]==='-'+WIND);if(i<0)throw Error('Windy Bay exact pair absent');edges.splice(i,2,...(chain.reverse?[HS,'-'+ARC,'-'+WS]:[WS,ARC,'-'+HS]));
 const courseRevision=active?`${graphRevision}+${WINDY_BAY_REVISION}`:WINDY_BAY_REVISION;const definition={...circuit,edges,...(active?{hillRoundaboutMigrated:true}:{}),courseRevision,recordKey:`${circuit.id}@${courseRevision}`,windyBayOriginalDistanceMeters:base.distanceMeters,windyBaySourceRevision:WINDY_BAY_REVISION};const compiled=compileWorldCircuit(overlay,definition,{includeProfileLegs:true});if(Math.abs(compiled.distanceMeters-chain.lengthMeters)>1e-7)throw Error('Windy Bay revised chainage mismatch'); // Source slices use native poses to preserve canonical source coordinates but
 // must not switch the original trainer's 36m grade sampler to a different
 // derivative. The revised elevation feeds that existing sampler unchanged.
 const createRuntime=(options={})=>{const runtime=createWorldRouteRuntime({...options,...(options.bayHillReturnCircuitId==='fjord-frost-windy-reverse'?{bayHillReturnCircuitId:'fjord-frost-windy'}:{}),graph:overlay,startNodeId:compiled.start,direction:'forward',itinerary:compiled.legs,finite:false});const sampleAt=m=>{const p=runtime.sampleAt(m);if(p.segmentId===WS||p.segmentId===HS){const {nativeGradePercent,...source}=p;return {...source,windyBaySourceId:p.segmentId===WS?WIND:HILL};}return p;};const sampleSurfaceAt=m=>{const ref=runtime.sampleSurfaceAt(m),p=runtime.sampleAt(m);return p.segmentId===WS||p.segmentId===HS?{...ref,windyBaySourceSlice:p.segmentId,windyBaySourceEnd:p.segmentId===WS?ends[WIND]:ends[HILL],windyBaySourceLength:p.segmentId===WS?windLength:hillLength,windyBayRevision:WINDY_BAY_REVISION}:p.segmentId===ARC?{...ref,windyBayRevision:WINDY_BAY_REVISION}:ref;};return{...runtime,sampleAt,sampleSurfaceAt};};
 return{graph:overlay,definition,compiled,original:base,chain,arc,sourceRevision:WINDY_BAY_REVISION,graphRevision,sourceAnchors,arcStart:compiled.profileLegs.find(l=>l.edgeId===ARC).startMeters,deltaMeters:chain.delta,createRuntime};
}

// Public provider is enabled only on the witnessed directed graph and named routes.
export function preparePublicWindyBay({graph,circuit,sourceSurface=null}){
 if(!windyBayEnabled(graph)||!isWindyBayNamed(circuit?.id))return null;
 const result=prepareWindyBayRuntimeProvider({graph,circuit,qa:true,ownerRevision:WINDY_BAY_REVISION,ownerGraphRevision:graph.hillGateRoundabout.revision,sourceSurface});
 if(!result)throw Error('Missing reviewed Windy Bay source turn');
 return result;
}
// Additional geometry is an atlas-only view, never written to the world graph.
// Unrelated compiler calls use the identical pre-existing graph, so neither
// node-height averaging nor route metadata can change outside the selected pair.
export function windyBayCatalogueGraph(atlas,rendered){
 if(!windyBayEnabled(rendered))return atlas;
 const plans=WORLD_CIRCUITS.filter(c=>isWindyBayNamed(c.id)).map(c=>preparePublicWindyBay({graph:rendered,circuit:c}));
 if(plans.length!==2)throw Error('Incomplete Windy Bay directions');
 const p=plans[0],project=([x,z])=>[500+x/13.2,250+z/13.2];
 const nodes=p.graph.nodes.slice(rendered.nodes.length).map(n=>{const [x,y]=project([n.x,n.y]);return {...n,x,y};});
 const segments=p.graph.segments.slice(rendered.segments.length).map(e=>({...e,mapPoints:e.mapPoints.map(project)}));
 return {...atlas,nodes:[...atlas.nodes,...nodes],segments:[...atlas.segments,...segments],windyBayBaseGraph:atlas,windyBayCatalogueRoutes:Object.fromEntries(plans.map(q=>[q.definition.id,q.definition]))};
}
