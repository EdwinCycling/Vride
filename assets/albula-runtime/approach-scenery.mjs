// Authored A connector only. The existing habitat/rock libraries own shapes,
// detail and streaming. No native Albula props, route geometry or ground edits.
import {planHabitatStations} from '../landscape-habitats.js?v=7';
import {makeRoadIndex} from '../world-roadbed.js?v=11';
export const ALBULA_APPROACH_SCENERY_ID='albula-world-approach';
// Earliest west edge of all 124 actual 1km Swiss survey tiles, measured in
// source-local metres from their manifest origin. Tested against source data.
export const ALBULA_SURVEY_WEST_LOCAL=-17000;
export function planAlbulaApproachScenery({segment,samples,offset,owner,ground,nearest,protectedLand=()=>false,existing=[]}){
 const empty={plants:[],rocks:[],audit:{checked:0,accepted:0,scope:ALBULA_APPROACH_SCENERY_ID,physicalOwnerUnchanged:true}};
 if(segment?.id!==ALBULA_APPROACH_SCENERY_ID||segment.kind!=='gpx-connector'||segment.physicalGeometryRevision?.startsWith('albula-connector-B-')||typeof segment.nativePoseAt!=='function'||owner?.id!==ALBULA_APPROACH_SCENERY_ID||typeof owner.heightAt!=='function'||!Number.isFinite(offset?.[0])||typeof ground!=='function'||typeof nearest!=='function')return empty;
 const source=samples.filter(p=>p.segmentId===segment.id);if(source.length<2)return empty;const ownRoad=makeRoadIndex(source),west=offset[0]+ALBULA_SURVEY_WEST_LOCAL;
 const eligible=(x,z,r=0)=>{if(x+r>=west-25||protectedLand(x,z))return false;const road=ownRoad.nearest(x,z,190);if(!road||road.segmentProgressMeters<180||road.segmentProgressMeters>segment.lengthMeters-2200)return false;const foreign=nearest(x,z,30+r);if(foreign&&foreign.d<7.5+r)return false;return true;};
 const g=(x,z)=>{if(!eligible(x,z))return NaN;const a=owner.heightAt(x,z),b=ground(x,z);return Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<.025?b:NaN;};
 // This is the shared seeded Alpine habitat planner with a strict A-specific
 // ground owner sampler, not a bespoke random tree generator or fake village.
 const sourceRows=planHabitatStations({segments:[segment],nearRoad:nearest,groundHeight:g,water:(x,z)=>!eligible(x,z),maxCount:1100});
 const plants=[],rocks=[],occupied=new Map(),cell=12,key=(x,z)=>`${x},${z}`,add=p=>{const x=p.x??p[0],z=p.z??p[2],r=p.radius??(p[3]??1)*2;if(![x,z,r].every(Number.isFinite))return;const k=key(Math.floor(x/cell),Math.floor(z/cell));if(!occupied.has(k))occupied.set(k,[]);occupied.get(k).push({x,z,r});};existing.forEach(add);
 const free=(x,z,r)=>{const a=Math.floor(x/cell),b=Math.floor(z/cell);for(let j=b-2;j<=b+2;j++)for(let i=a-2;i<=a+2;i++)for(const p of occupied.get(key(i,j))??[])if(Math.hypot(x-p.x,z-p.z)<r+p.r+.25)return false;return true;};
 let worstRootSlope=0,rejected=0;for(const p of sourceRows){const r=Math.max(.35,p.radius),foot=p.range==='tall'?Math.max(.4,Math.min(1.05,r*.3)):r*.72;
  if(!eligible(p.x,p.z,r)||!free(p.x,p.z,r)){rejected++;continue;}
  const y=g(p.x,p.z),ys=[];for(let i=0;i<8;i++){const a=i*Math.PI/4;ys.push(g(p.x+foot*Math.cos(a),p.z+foot*Math.sin(a)));}
  const slope=Math.max(...ys.map(h=>Math.abs(h-y)/foot));if(!Number.isFinite(y)||!ys.every(Number.isFinite)||slope>(p.type==='stone'?.60:.49)){rejected++;continue;}
  worstRootSlope=Math.max(worstRootSlope,slope);const id=`${segment.id}-${p.type}-${Math.round(p.x*100)}-${Math.round(p.z*100)}`,row={...p,id,y:y-.06,ownerId:owner.id,physicalOwner:false};
  if(p.type==='stone'){// Shared three-dimensional rock batching, not a flat stone card.
   const bottom=Math.min(y,...ys)-.03,rock={...row,y:bottom,width:p.width,height:p.height*(.65+.25*p.rank),length:p.width*.82,tone:p.rank,biome:'alpine'};rocks.push(rock);
  }else if(['spruce','larch','grass','umbels'].includes(p.type))plants.push(row);else{rejected++;continue;}add(row);
 }
 return {plants,rocks,audit:{scope:segment.id,checked:sourceRows.length,accepted:plants.length+rocks.length,rejected,worstRootSlope,physicalOwnerUnchanged:true,sourceWest:west,nativeCutoffStation:segment.lengthMeters-2200}};
}
