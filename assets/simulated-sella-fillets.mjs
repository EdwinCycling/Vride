// Source-axis bounded visual fillets; source profile and stations untouched.
// Reuse existing audited coast geometry, but protect Sella source and virtual
// structure neighborhoods from row-based bridge/roof/retained-ground changes.
import {planAuditedCoastFillets,makeCoastRenderStations} from './simulated-coast-fillets.mjs?v=2';
import {matchSellaOpenRoad} from './simulated-sella-open-road-roof.mjs?v=1';
import {planSimulatedBridges,planSimulatedAutomaticRoofs} from './simulated-road-structures.mjs?v=14';
const EXPECTED_ORIGIN=[716527.4756763623,5155429.7860590685],finite=Number.isFinite;
export const makeSellaRenderStations=makeCoastRenderStations;
// The identical painted texture repeats by physical source metres, not by
// densified visual row count. Road, shoulders and normal map keep scale.
export const sellaStationTextureV=(stations,row,tiles)=>stations.stationAtRow(row)/stations.lengthM*tiles;
// Exact preflight sampler for the actual SIM square rendered triangle grid.
// Matches ride.html terrainDensity, Float32 node storage and u+v diagonal.
export function makeSellaRenderGround({size,cells},demH,density){const g=Math.max(2,Math.round(cells*density)),step=size/g,half=size/2,w=g+1,cache=new Map(),sample=(i,j)=>{const k=j*w+i;if(!cache.has(k)){const h=demH(-half+i*step,-half+j*step);cache.set(k,Math.fround(finite(h)?h:0));}return cache.get(k);};return (x,z)=>{const fx=(x+half)/step,fz=(z+half)/step,i=Math.min(g-1,Math.max(0,Math.floor(fx))),j=Math.min(g-1,Math.max(0,Math.floor(fz))),u=Math.min(1,Math.max(0,fx-i)),v=Math.min(1,Math.max(0,fz-j)),a=sample(i,j),b=sample(i,j+1),c=sample(i+1,j+1),d=sample(i+1,j);return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};}
export function sellaRawRights(road,loop=false){return road.map((_,i)=>{const a=road[loop&&(i===0||i===road.length-1)?road.length-2:Math.max(0,i-1)],b=road[loop&&(i===0||i===road.length-1)?1:Math.min(road.length-1,i+1)],dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz)||1;return {x:-dz/d,z:dx/d};});}
export function sellaFilletProtection(road,stations,ground,{id='',origin=null,loop=false}={}){
 const s=road.map((_,i)=>stations.stationAtRow(i)),rights=sellaRawRights(road,loop),marked=new Set(),protectedCorners=new Set(),reasons={structureRows:0,sourceRoofRows:0,retentionRows:0};
 for(let i=0;i<road.length;i++){const [x,y,z]=road[i],r=rights[i],center=ground(x,z),a=ground(Math.fround(x-r.x*4.05),Math.fround(z-r.z*4.05)),b=ground(Math.fround(x+r.x*4.05),Math.fround(z+r.z*4.05));
  // Margin beneath the original >7m bridge and >6m roof thresholds; raw
  // station neighborhood exceeds the older row-based span heuristics.
  if(![center,a,b].every(finite)||Math.abs(y-center)>3.5||Math.min(a,b)>y+4.5||Math.max(y-a,y-b)>5.5){marked.add(i);reasons.structureRows++;}
  if(matchSellaOpenRoad(origin,x,z)){marked.add(i);reasons.sourceRoofRows++;}
  if(id==='sim-sellaronda-forward'||id==='sim-sellaronda-reverse'){const f=id.endsWith('-reverse')?stations.lengthM-s[i]:s[i];if(f>=10900&&f<=11600){marked.add(i);reasons.retentionRows++;}}
 }
 for(const i of marked){let a=i,b=i;while(a>0&&s[i]-s[a-1]<=40)a--;while(b<road.length-1&&s[b+1]-s[i]<=40)b++;for(let j=a;j<=b;j++)protectedCorners.add(j);}
 // Preserve exact shared start/end and loop seam normals.
 for(let i=0;i<3;i++){protectedCorners.add(i);protectedCorners.add(road.length-1-i);}
 return {protectedCorners,reasons,rights};
}
export function planAuditedSellaFillets(road,stations,{ground,origin,id,loop=false}={}){
 if(!Array.isArray(origin)||origin.length!==2||origin.some((v,i)=>!finite(v)||Math.abs(v-EXPECTED_ORIGIN[i])>.001)||typeof ground!=='function'||!Array.isArray(road)||road.length<10)return null;
 const protection=sellaFilletProtection(road,stations,ground,{id,origin,loop}),protectedCorners=new Set(protection.protectedCorners),rows=a=>a.map(([x,y,z])=>({x,y,z})),raw=rows(road),rawBridge=planSimulatedBridges(raw,ground).bridge,rawRoof=planSimulatedAutomaticRoofs(raw,protection.rights,ground);let passes=0;
 // Never silently accept a changed inferred structure mask. The same source
 // row positions must survive any density change; failed preflight protects
 // neighboring corners and retries boundedly, otherwise runtime raw fallback.
 for(;passes<3;passes++){const p=planAuditedCoastFillets(road,stations,{ground,minTurnDeg:15,minRadius:6.5,maxStep:1.5,maxShiftM:.85,protectedCorners}),visual=rows(p.points),actualBridge=planSimulatedBridges(visual,ground).bridge,actualRoof=planSimulatedAutomaticRoofs(visual,sellaRawRights(p.points,loop),ground),mappedBridge=mapSellaRawMask(rawBridge,stations,p.renderStations),mappedRoof=mapSellaRawMask(rawRoof,stations,p.renderStations);let bridgeMismatch=0,roofMismatch=0;
  for(let i=0;i<visual.length;i++){const b=actualBridge[i]!==mappedBridge[i],r=actualRoof[i]!==mappedRoof[i];if(b)bridgeMismatch++;if(r)roofMismatch++;if(!b&&!r)continue;const k=Math.round(stations.rowAtStation(p.renderStations[i]));for(let j=Math.max(0,k-8);j<=Math.min(road.length-1,k+8);j++)protectedCorners.add(j);}
  if(!bridgeMismatch&&!roofMismatch)return {...p,protection:{...protection.reasons,protectedRows:protectedCorners.size,structurePasses:passes+1,bridgeMismatch,roofMismatch},visualOnly:true,sourceProfileUnchanged:true};
 }
 throw Error('Sella fillet cannot preserve original bridge and roof masks');
}
// Map raw structural row masks onto the independent render-station rows.
// Protected structural corners have their original source row geometry;
// no new structure appears just because a visual bend has additional samples.
export function mapSellaRawMask(mask,stations,renderStations){return Uint8Array.from(renderStations,s=>{const r=stations.rowAtStation(s),i=Math.floor(r),f=r-i;if(f<=1e-6)return mask[i]??0;if(1-f<=1e-6)return mask[i+1]??0;return mask[i]&&mask[i+1]?1:0;});}
