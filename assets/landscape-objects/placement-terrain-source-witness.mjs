// QA-only, source-owned triangle extraction. No renderer or meshH sampling.
// Pass the final emitted base index buffer after replacement cuts, and the
// actual replacement owner buffers separately. The extractor does not prove
// complete terrain coverage by itself: all source owners must be enumerated.
const valid=b=>b&&[b.minX,b.maxX,b.minZ,b.maxZ].every(Number.isFinite)&&b.minX<=b.maxX&&b.minZ<=b.maxZ;
const intersects=(a,b)=>a.minX<=b.maxX&&a.maxX>=b.minX&&a.minZ<=b.maxZ&&a.maxZ>=b.minZ;
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const matrixValid=m=>Array.isArray(m)&&m.length===16&&m.every(Number.isFinite)&&m[3]===0&&m[7]===0&&m[11]===0&&m[15]===1;
export function extractPhysicalTriangleSlice({positions,indices=null,matrix=identity,indexCount=indices?.length??positions?.length/3,area}={}){
 if(!valid(area)||!matrixValid(matrix)||!(positions instanceof Float32Array||positions instanceof Float64Array)||
  positions.length%3||!Number.isSafeInteger(indexCount)||indexCount<0||indexCount%3||indexCount>(indices?.length??positions.length/3)||
  (indices!==null&&!(indices instanceof Uint16Array||indices instanceof Uint32Array)))throw Error('Invalid source triangle slice');
 const points=[],topology=[],sourceTriangles=[],remap=new Map();
 const world=i=>{const x=positions[i*3],y=positions[i*3+1],z=positions[i*3+2];
  if(![x,y,z].every(Number.isFinite))throw Error('Invalid source vertex');
  return [matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12],matrix[2]*x+matrix[6]*y+matrix[10]*z+matrix[14]];};
 const ref=i=>{if(i>=positions.length/3)throw Error('Invalid source index');return i;};
 const add=i=>{if(!remap.has(i)){remap.set(i,points.length/3);points.push(positions[3*i],positions[3*i+1],positions[3*i+2]);}return remap.get(i);};
 for(let o=0;o<indexCount;o+=3){
  const a=ref(indices?indices[o]:o),b=ref(indices?indices[o+1]:o+1),c=ref(indices?indices[o+2]:o+2);
  const pa=world(a),pb=world(b),pc=world(c);
  if(!intersects({minX:Math.min(pa[0],pb[0],pc[0]),maxX:Math.max(pa[0],pb[0],pc[0]),minZ:Math.min(pa[1],pb[1],pc[1]),maxZ:Math.max(pa[1],pb[1],pc[1])},area))continue;
  topology.push(add(a),add(b),add(c));sourceTriangles.push(o/3);
 }
 return {positions:new positions.constructor(points),indices:new Uint32Array(topology),sourceTriangles,matrix:[...matrix]};
}
// Iterate actual base/replacement source owner records; preserve their IDs.
// The supplied owner coverage declaration is independent of observed geometry,
// and must come from the physical source builder, including exclusions/voids.
// Missing owner, missing triangles for expected area, or an unexpected owner
// result in incomplete instead of an inferred flat patch.
export async function witnessTerrainSourceSlice({key,revision,area,expectedOwners,observedOwners,coverageComplete,digestGeometry,digestRecords}={}){
 if(typeof key!=='string'||!key||typeof revision!=='string'||!revision||!valid(area)||!Array.isArray(expectedOwners)||!Array.isArray(observedOwners)||
  typeof digestGeometry!=='function'||typeof digestRecords!=='function')throw Error('Invalid terrain source witness');
 const expected=new Map(),observed=new Map(),reasons=[];
 for(const a of expectedOwners){if(!a.ownerId||!valid(a.bounds)||expected.has(a.ownerId))throw Error('Invalid expected terrain owner');expected.set(a.ownerId,a);}
 for(const a of observedOwners){if(!a.ownerId||!valid(a.bounds)||observed.has(a.ownerId))throw Error('Invalid observed terrain owner');observed.set(a.ownerId,a);}
 if(coverageComplete!==true)reasons.push('source coverage incomplete');
 const relevant=new Set([...expected.values(),...observed.values()].filter(a=>intersects(a.bounds,area)).map(a=>a.ownerId));
 const records=[];
 for(const id of [...relevant].sort()){
  const e=expected.get(id),o=observed.get(id);
  if(!e||!o){reasons.push(id+': owner mismatch');continue;}
  const a=extractPhysicalTriangleSlice({...e,area}),b=extractPhysicalTriangleSlice({...o,area});
  if(!a.sourceTriangles.length||!b.sourceTriangles.length){reasons.push(id+': triangles absent');continue;}
  const toRecord=async (s,owner)=>({ownerId:id,shapeDigest:await digestGeometry(s),matrix:s.matrix,bounds:owner.bounds,sourceTriangles:s.sourceTriangles});
  const ar=await toRecord(a,e),br=await toRecord(b,o);
  if(await digestRecords([ar])!==await digestRecords([br])){reasons.push(id+': triangle geometry mismatch');continue;}
  records.push(ar);
 }
 const ownerIds=records.map(r=>r.ownerId);
 if(!records.length)reasons.push('no terrain source triangles certified');
 if(reasons.length)return {key,kind:'terrain',revision,ownerIds,complete:false,reasons};
 return {key,kind:'terrain',revision,digest:await digestRecords(records),ownerIds,complete:true};
}
