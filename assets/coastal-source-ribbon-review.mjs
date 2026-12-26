// Review-only physical Dutch coastal pavement prototype. Nothing imports it in
// the product. A held source window is never extrapolated into an unsupported
// route segment, marked rideable, or used to change an existing trainer profile.
import {makeSimulatedStations} from './simulated-routes.mjs';
import {createRibbonRideSurface,triangleHeightAt} from './ride-surface.js';
import {makeSimulatedTerrainCutIndex} from './simulated-terrain-cut.mjs';
import {planSimulatedBridgeRails} from './simulated-bridge-rails.mjs';
import {estimateRideEta} from './route-eta.mjs';
import {buildSimulatedClimbGates} from './simulated-climb-gates.mjs';

const EPS=1e-5;
const xyz=v=>({x:v[0],y:v[1],z:v[2]});
const f32=a=>a.map(Math.fround);
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const dot2=(x,z,a,b)=>x*a+z*b;
const area=(a,b,c)=>Math.abs((b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]))*.5;

export function makeCoastalSourceRibbonWindow(document,key,{mixedSourceReview=false}={}){
 if(document?.schema!=='vride.coastal-source-ribbon-review.v1'||document.status!=='HOLD_NO_RUNTIME')throw Error('Coastal source review evidence required');
 const section=document.sections?.find(s=>s.key===key);
 if(!section||section.published!==false||section.trainerAllowed!==false||(section.surface!=='gesloten verharding'&&!(mixedSourceReview===true&&['source_mixed_paving_review_only','source_mixed_paving_corrected_virtual_review_only'].includes(section.surface)))||!Array.isArray(section.rows)||section.rows.length<4)throw Error('No approved bounded review source');
 const rows=section.rows.map((v,i)=>{
  if(!Array.isArray(v)||v.length!==20||!v.every(Number.isFinite)||i&&Math.abs(v[0]-section.rows[i-1][0]-.5)>EPS)throw Error('Source gap, no interpolation allowed');
  const [s,left,right,physicalLeft,physicalRight]=v;
  if(left<=.3||right<=.3||left>physicalLeft+EPS||right>physicalRight+EPS||physicalLeft-left>.151||physicalRight-right>.151)throw Error('Physical width exceeds measured envelope');
  const [ls,a,c,b,rs]=Array.from({length:5},(_,k)=>f32(v.slice(5+k*3,8+k*3)));
  const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz),r={x:dx/len,z:dz/len};
  if(Math.abs(Math.hypot(a[0]-c[0],a[2]-c[2])-left)>.012||
   Math.abs(Math.hypot(b[0]-c[0],b[2]-c[2])-right)>.012||
   Math.abs(dot2(c[0]-a[0],c[2]-a[2],r.x,r.z)-left)>.012)throw Error('Inconsistent measured cross-section');
  if(Math.hypot(ls[0]-c[0],ls[2]-c[2])<=left||Math.hypot(rs[0]-c[0],rs[2]-c[2])<=right)throw Error('Unsupported shoulder');
  return {s,left,right,physicalLeft,physicalRight,ls,a,c,b,rs,r};
 });
 const n=rows.length,last=n-1,road=rows.map(r=>[...r.c]);
 const exactDistance=road.slice(1).reduce((d,p,i)=>d+Math.hypot(p[0]-road[i][0],p[2]-road[i][2]),0);
 const stations=makeSimulatedStations(road,exactDistance);
 const run=[{from:0,to:1,steps:last}];
 // These two engine surfaces share the exact same diagonal and crown.
 const halves=[
  createRibbonRideSurface(run,q=>{const r=rows[Math.round(q*last)];return{a:r.a,b:r.c,aLane:-r.left,bLane:0};}),
  createRibbonRideSurface(run,q=>{const r=rows[Math.round(q*last)];return{a:r.c,b:r.b,aLane:0,bLane:r.right};})
 ];
 const sectionsAt=q=>{
  if(!Number.isFinite(q)||q<0||q>1)return null;
  const f=q*last,i=Math.min(last-1,Math.floor(f)),t=f-i,a=rows[i],b=rows[i+1];
  return {left:a.left+(b.left-a.left)*t,right:a.right+(b.right-a.right)*t,
   physicalLeft:a.physicalLeft+(b.physicalLeft-a.physicalLeft)*t,physicalRight:a.physicalRight+(b.physicalRight-a.physicalRight)*t,
   leftEdge:mix(a.a,b.a,t),rightEdge:mix(a.b,b.b,t),center:mix(a.c,b.c,t),leftShoulder:mix(a.ls,b.ls,t),rightShoulder:mix(a.rs,b.rs,t)};
 };
 const sampleAtStation=(distance,lane=0,{reverse=false,reserve=.3}={})=>{
  if(!Number.isFinite(distance)||distance<0||distance>exactDistance||!Number.isFinite(lane)||!Number.isFinite(reserve)||reserve<0)return null;
  const q=stations.rowAtStation(reverse?exactDistance-distance:distance)/last,physicalLane=reverse?-lane:lane,section=sectionsAt(q);
  const surface=halves[physicalLane<0?0:1],result=surface.sample(q,physicalLane,reserve,{});
  if(!result)return null;
  // Engine half-ribbon tangent estimation uses its shared crown, never edge-width changes.
  if(reverse){result.tx=-result.tx;result.tz=-result.tz;result.lane=-result.lane;}
  result.laneAvailable=Math.min((reverse?-result.lane:result.lane)+section.left,section.right-(reverse?-result.lane:result.lane));
  result.gradePct=(reverse?-1:1)*stations.gradeAt(reverse?exactDistance-distance:distance);
  return result;
 };
 const heightAtStation=(distance,x,z,referenceY,{reverse=false}={})=>{
  if(distance<0||distance>exactDistance)return undefined;
  const q=stations.rowAtStation(reverse?exactDistance-distance:distance)/last;
  const candidates=halves.map(surface=>surface.heightAt(q,x,z,referenceY)).filter(Number.isFinite);
  return candidates.sort((a,b)=>Math.abs(a-referenceY)-Math.abs(b-referenceY))[0];
 };
 const pavement=[],shoulders=[];
 for(let i=0;i<last;i++){
  const a=rows[i],b=rows[i+1];
  for(const [u,v] of [['a','c'],['c','b']])pavement.push([a[u],a[v],b[u]],[a[v],b[v],b[u]]);
  for(const [u,v] of [['ls','a'],['b','rs']])shoulders.push([a[u],a[v],b[u]],[a[v],b[v],b[u]]);
 }
 // Existing terrain-cut engine receives the SAME exact cross-axis and width;
 // no 7 m generic asphalt envelope. Grid chosen by caller, not inferred land.
 const cutIndex=(grid,{includeShoulders=false}={})=>makeSimulatedTerrainCutIndex(road.map(xyz),rows.map(r=>r.r),{...grid,widths:{left:rows.map(r=>includeShoulders?Math.hypot(r.ls[0]-r.c[0],r.ls[2]-r.c[2]):r.left),right:rows.map(r=>includeShoulders?Math.hypot(r.rs[0]-r.c[0],r.rs[2]-r.c[2]):r.right)}});
 // Direct grade-level BGT + finite source ground excludes bridge slabs and
 // synthetic guard rails. A future real fence still needs independent anchors
 // and footprint proof against this sampler; never spawn it from an old width.
 const bridges=new Uint8Array(n), rails=planSimulatedBridgeRails(road.map(xyz),bridges,{rights:rows.map(r=>r.r)});
 const measuredRailExclusionAt=distance=>{
  if(distance<0||distance>exactDistance)return null;
  const s=sectionsAt(stations.rowAtStation(distance)/last);
  return {leftEdge:s.leftEdge,rightEdge:s.rightEdge,leftShoulder:s.leftShoulder,rightShoulder:s.rightShoulder,physicalLeft:s.physicalLeft,physicalRight:s.physicalRight};
 };
 return {key,sourceSurface:section.surface,held:true,published:false,trainerAllowed:false,rows,road,stations,exactDistance,sectionsAt,sampleAtStation,heightAtStation,pavement,shoulders,cutIndex,rails,measuredRailExclusionAt,
 audit:{pavementAreaM2:pavement.reduce((v,t)=>v+area(...t),0),shoulderAreaM2:shoulders.reduce((v,t)=>v+area(...t),0),pavementTriangles:pavement.length,shoulderTriangles:shoulders.length,sourceStationRange:[rows[0].s,rows.at(-1).s],bridgeCount:0,syntheticRails:rails.panels.length}};
}


// Explicit source-revision metadata for an isolated, complete contiguous core.
// The old virtual route ID/history and whole-route profile must NOT be replaced
// by this partial route. No user-visible course selection, start, ranking, or
// actual trainer control before separately validated surrounding seams.
const fingerprint=value=>{
 let h=2166136261;
 for(const c of JSON.stringify(value))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
 return h.toString(16).padStart(8,'0');
};
export function makeCoastalReviewCourse(plan,{reverse=false,targetPowerW,riderMassKg}={}){
 if(!plan?.held||plan.published||plan.trainerAllowed)throw Error('Review-only coherent source route expected');
 const length=plan.exactDistance, meters=[0];
 for(let d=12;d<length;d+=12)meters.push(d);
 meters.push(length);
 const canonical=meters.map(d=>[d,plan.stations.elevationAt(d)]);
 const profile=reverse?canonical.map(([d,y])=>[length-d,y]).reverse():canonical;
 const road=reverse?plan.road.map(p=>[...p]).reverse():plan.road.map(p=>[...p]);
 const stations=makeSimulatedStations(road,length);
 const geometryRevision='coast-ahn6-bgt-source-core-v1-'+fingerprint([plan.key,plan.rows.map(r=>[r.s,r.a,r.c,r.b,r.ls,r.rs,r.physicalLeft,r.physicalRight])]);
 const direction=reverse?'reverse':'forward';
 const routeId='review-only-'+plan.key+'-'+direction+'-'+geometryRevision;
 const eta=estimateRideEta({profile,distanceMeters:length,targetPowerW,riderMassKg,surface:'paved'});
 const climbGates=buildSimulatedClimbGates({routeId,road,stations,landmarks:[],region:'coast'});
 const rawAscent=road.slice(1).reduce((a,p,i)=>a+Math.max(0,p[1]-road[i][1]),0);
 const grade24=road.map((_,i)=>stations.gradeAt(stations.stationAtRow(i),24));
 return {routeId,geometryRevision,direction,reviewOnly:true,startable:false,trainerAllowed:false,rankingAllowed:false,profileDatum:'EGM2008',distanceMeters:length,
  profile,ascentMeters:eta.ascentMeters,ascentSampleSpacingM:12,rawAscentDiagnosticM:rawAscent,
  estimatedSeconds:eta.estimatedSeconds,etaModel:eta.estimateQuality,gradeWindowM:24,minGradePct:Math.min(...grade24),maxGradePct:Math.max(...grade24),
  elevationAt:stations.elevationAt,gradeAt:stations.gradeAt,sourceStationRange:plan.audit.sourceStationRange,climbGates,road,stations};
}

