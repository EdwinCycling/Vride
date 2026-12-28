// Review-only source owner. No ride/asset imports of this tool. No source elevation
// interpolation in tunnel or application to rendering, physics, or route metadata.
import {SIMULATED_FRANCE_TUNNEL_SOURCE} from '../assets/simulated-france-tunnel-source.mjs';
const IDS=['sim-marmotte-glandon','sim-marmotte-croix','sim-reverse-marmotte-glandon','sim-reverse-marmotte-croix','sim-combo-marmotte-glandon-huez','sim-combo-marmotte-glandon-huez-return','sim-combo-marmotte-croix-huez','sim-combo-marmotte-croix-huez-return'];
const EAST='troncon_de_route.1357007',WEST='troncon_de_route.1365853',BRIDGE='troncon_de_route.1365830';
const VERTEX_LIMIT=3,PORTAL_GUARD=8;
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const finite=p=>Array.isArray(p)&&p.length>=2&&p.every(Number.isFinite);
function distanceToLine(p,line){let best=Infinity;for(let i=1;i<line.length;i++){let a=line[i-1],b=line[i],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)));if(!Number.isFinite(t))continue;best=Math.min(best,Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy));}return best;}
function nearest(p,road,stations,origin){let x=p[0]-origin[0],z=origin[1]-p[1],best=Infinity,station=NaN;for(let i=1;i<road.length;i++){let a=road[i-1],b=road[i],dx=b[0]-a[0],dz=b[2]-a[2],d2=dx*dx+dz*dz;if(!d2)continue;let t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/d2)),d=Math.hypot(x-a[0]-t*dx,z-a[2]-t*dz);if(d<best){best=d;station=stations.stationAtRow(i-1+t);}}return {station,offset:best};}
export function orientSourceChain(source){if(source?.schema!=='vride.d1091-review-only.v1'||source?.status!=='HOLD-review-only'||source?.sourceCrs!=='EPSG:2154'||source.features.length!==12)throw new Error('D1091 source packet invalid');
 const f=source.features.map(x=>({...x,coordinates:x.coordinates.map(p=>[...p])}));
 if(f.some(x=>x.properties.cpx_numero!=='D1091'||x.coordinates.length<2||x.coordinates.some(p=>!finite(p)||p.length!==3)))throw Error('D1091 invalid road source');
 const second=f[1].coordinates;if(![second[0],second.at(-1)].some(p=>same(p,f[0].coordinates.at(-1))))f[0].coordinates.reverse();
 for(let i=1;i<f.length;i++){const a=f[i-1].coordinates.at(-1),b=f[i].coordinates;if(!same(a,b[0]))b.reverse();if(!same(a,b[0]))throw Error('D1091 source gap');}
 if(f.filter(x=>x.properties.position_par_rapport_au_sol==='-1').map(x=>x.id).join('|')!==`${EAST}|${WEST}`||f.filter(x=>x.properties.position_par_rapport_au_sol==='1').map(x=>x.id).join('|')!==BRIDGE)throw Error('D1091 support classification mismatch');return f;
}
function confirmTunnel(chain){const official=chain.filter(f=>f.id===EAST||f.id===WEST),osm=SIMULATED_FRANCE_TUNNEL_SOURCE.tunnels.find(t=>t.ignFeature===EAST&&t.osmWay==='24385206'&&t.osmVersion===20&&t.osmTunnel==='yes');if(!osm||!Array.isArray(osm.osmLine))throw Error('D1091 independent mapped tunnel missing');let count=0,max=0;for(const f of official){for(let i=1;i<f.coordinates.length;i++){const a=f.coordinates[i-1],b=f.coordinates[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1]));for(let j=0;j<=n;j++){const t=j/n,p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],d=distanceToLine(p,osm.osmLine);count++;max=Math.max(max,d);}}}if(max>4)throw Error('D1091 underground source diverges from independently mapped tunnel');return {osmWay:osm.osmWay,osmVersion:osm.osmVersion,name:osm.osmName,samples:count,maxOffsetM:max};}
export function planD1091Review({source,route}){
 if(!IDS.includes(route?.simulation?.id)||!route.terrainOriginEPSG2154||route.loop)throw Error('D1091 only exact full/F/R continuation variants');
 const sourceChain=orientSourceChain(source),tunnelEvidence=confirmTunnel(sourceChain),reversed=route.simulation.id.startsWith('sim-reverse-')||route.simulation.id.endsWith('-huez-return'),dir=reversed?-1:1,road=route.road,stations=route.stations,origin=route.terrainOriginEPSG2154;
 let prev=null,maxOffset=0;const features=sourceChain.map(f=>{let vertices=f.coordinates.map(p=>{const m=nearest(p,road,stations,origin);if(!Number.isFinite(m.station)||m.offset>VERTEX_LIMIT||(prev!==null&&dir*(m.station-prev)<-1e-5))throw Error('D1091 source station nonmonotone or offset');prev=m.station;maxOffset=Math.max(maxOffset,m.offset);return {xyz:p,station:m.station,offsetM:m.offset};});let a=vertices[0].station,b=vertices.at(-1).station;return {id:f.id,classification:f.properties.position_par_rapport_au_sol,vertices,start:Math.min(a,b),end:Math.max(a,b)};});
 const underground=features.filter(f=>f.classification==='-1'),bridge=features.find(f=>f.id===BRIDGE),start=Math.min(...underground.map(f=>f.start)),end=Math.max(...underground.map(f=>f.end));
 if(end-start<220||end-start>230)throw Error('D1091 tunnel mapped span unexpected');
 const retained=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.min(a,b)>=start+PORTAL_GUARD&&Math.max(a,b)<=end-PORTAL_GUARD&&Math.abs(a-b)<=15;
 const retainSpan=(row)=>Number.isInteger(row)&&row>=0&&row<road.length-1&&retained(stations.stationAtRow(row),stations.stationAtRow(row+1));
 const retainedRows=[];for(let i=0;i<road.length-1;i++)if(retainSpan(i))retainedRows.push(i);
 const sourceVertexAt=distance=>{const q=features.flatMap(f=>f.vertices).find(p=>Math.abs(p.station-distance)<1e-7);return q?{...q,xyz:[...q.xyz]}:null;};
 return {id:route.simulation.id,reverse:reversed,status:'HOLD-no-runtime-change',startable:false,trainerEligible:false,terrainSupportProven:false,portalApertureProven:false,roadHeightAt:()=>null,features,tunnelEvidence,maxOffset,sourceVertexAt,retainSpan,retainedRows,tunnel:{start,end,portalGuardM:PORTAL_GUARD,coreStart:start+PORTAL_GUARD,coreEnd:end-PORTAL_GUARD},bridge:{start:bridge.start,end:bridge.end,sourcePosition:bridge.classification}};
}
