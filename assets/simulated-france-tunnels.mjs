import {SIMULATED_FRANCE_TUNNEL_SOURCE as source} from './simulated-france-tunnel-source.mjs?v=1';
import {makeRoadRibbonClearance} from './route-scenery-clearance.js?v=2';
const finite=Number.isFinite,MAX_DISTANCE_M=4,PORTAL_INSET_M=2;
function makeLine(points){let total=0;const segments=[];for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);if(length<.001)continue;segments.push({a,dx,dz,length,start:total});total+=length;}const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);return{segments,total,bounds:[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)]};}
const compiled=source.tunnels.filter(t=>t.osmTunnel==='yes'&&!["no","private","destination"].includes(t.osmAccess)).map(t=>({...t,ign:makeLine(t.ignLine),osm:makeLine(t.osmLine)}));
function fit(line,x,z){const [x0,z0,x1,z1]=line.bounds;if(x<x0-MAX_DISTANCE_M||x>x1+MAX_DISTANCE_M||z<z0-MAX_DISTANCE_M||z>z1+MAX_DISTANCE_M)return null;let best=null;for(const seg of line.segments){const {a,dx,dz,length,start}=seg,t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(length*length))),d=Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);if(!best||d<best.d)best={d,s:start+t*length};}return best&&best.d<=MAX_DISTANCE_M?best:null;}
// Confirm the same road tunnel from both independent public sources. We do
// not infer source altitude, actual portal architecture, drivable access, or
// road physics. Require conservatively inside both polyline chains rather than
// widening a tunnel into an adjacent open road.
export function matchSimulatedFranceTunnel(origin,x,z){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every(finite)||!finite(x)||!finite(z))return null;
 const xx=origin[0]+x,zz=origin[1]-z;let best=null;
 for(const row of compiled){const g=fit(row.ign,xx,zz),o=fit(row.osm,xx,zz);if(!g||!o||g.s<PORTAL_INSET_M||g.s>row.ign.total-PORTAL_INSET_M||o.s<PORTAL_INSET_M||o.s>row.osm.total-PORTAL_INSET_M)continue;const score=g.d+o.d;if(!best||score<best.score)best={way:row.osmWay,name:row.osmName,ignId:row.ignId,ignDistanceM:g.d,osmDistanceM:o.d,score,visualOnly:true};}
 return best;
}
export function planSimulatedFranceTunnelGuard(origin,points){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every(finite)||!Array.isArray(points)||points.length<2)return {coveredAtSpan:()=>null,selectRoofSpans:depth=>selectSimulatedTunnelRoofSpans(depth,()=>null),labels:[],sourceSpans:0,visualOnly:true,sourceRoadSupport:false};
 const rows=points.map(p=>matchSimulatedFranceTunnel(origin,p.x,p.z));
 const spans=points.slice(0,-1).map((a,i)=>{const b=points[i+1],m=rows[i],n=rows[i+1];if(!m||!n||m.way!==n.way)return null;const mid=matchSimulatedFranceTunnel(origin,(a.x+b.x)/2,(a.z+b.z)/2);return mid?.way===m.way?mid:null;});
 const coveredAtSpan=i=>spans[i]??null;let clearance=null,sideChecked=0,sideRejected=0;
 const sideClear=(i,rights)=>{
  const a=points[i],b=points[i+1],ra=rights?.[i],rb=rights?.[i+1];if(!ra||!rb||![ra.x,ra.z,rb.x,rb.z].every(finite))return false;
  clearance??=makeRoadRibbonClearance(points,{halfWidth:3.5,bladeRadius:0,margin:.1,cellSize:8});
  // Centerline distance is 1-Lipschitz. Sampling a straight sidewall at
  // <=.1m intervals and rejecting distance <3.6m proves every point along
  // it stays at least 3.55m from every physical road centreline segment.
  // This conservatively contains the 3.5m actual paved ribbon, even where
  // an adjacent return leg comes close (no elevation-based exceptions).
  for(const side of [-1,1]){const x=Math.fround(a.x+ra.x*side*4.05),z=Math.fround(a.z+ra.z*side*4.05),xx=Math.fround(b.x+rb.x*side*4.05),zz=Math.fround(b.z+rb.z*side*4.05),n=Math.max(1,Math.ceil(Math.hypot(xx-x,zz-z)/.1));for(let j=0;j<=n;j++){const t=j/n;if(clearance.blocks(x+(xx-x)*t,z+(zz-z)*t))return false;}}
  return true;
 };
 return {coveredAtSpan,sideClearAtSpan:sideClear,selectRoofSpans:(depth,rights)=>{sideChecked=0;sideRejected=0;return selectSimulatedTunnelRoofSpans(depth,i=>{const m=coveredAtSpan(i);if(!m)return null;sideChecked++;if(!sideClear(i,rights)){sideRejected++;return null;}return m;});},audit:()=>({sideChecked,sideRejected,marginM:.1,maxSampleStepM:.1}),labels:[...new Map(spans.filter(Boolean).map(t=>[t.way,t.name])).entries()],sourceSpans:spans.filter(Boolean).length,visualOnly:true,sourceRoadSupport:false};
}
// Mesh retention is conditional on both existing deep-cut evidence and the
// named dual-source mapped tunnel, never an unverified universal depth roof.
// A smaller isolated fragment is not a robust visual cover; require the same
// three-span minimum as the original four-row depth run.
export function selectSimulatedTunnelRoofSpans(depthRows,coveredAtSpan){
 const result=Array.from({length:Math.max(0,depthRows.length-1)},(_,i)=>depthRows[i]&&depthRows[i+1]?coveredAtSpan(i):null);
 for(let i=0;i<result.length;){if(!result[i]){i++;continue;}const way=result[i].way;let j=i+1;while(j<result.length&&result[j]?.way===way)j++;if(j-i<3)result.fill(null,i,j);i=j;}
 return result;
}
