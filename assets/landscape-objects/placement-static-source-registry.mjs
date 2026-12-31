// Experimental CPU source inventory adapter; intentionally not wired to the
// production planner. An empty render set is never a certificate of absence.
export const WORLD_STATIC_FAMILIES=Object.freeze([
 'settlement-buildings-yards','shared-landscape-props','habitat',
 'regional-woodland-margins','generic-vegetation-rocks',
 'bridges-water-shore','roadside-static-structures'
]);
const nonempty=v=>typeof v==='string'&&v.length>0;
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const bounds=b=>b&&[b.minX,b.maxX,b.minZ,b.maxZ].every(Number.isFinite)&&b.minX<=b.maxX&&b.minZ<=b.maxZ;
const intersects=(a,b)=>a.minX<=b.maxX&&a.maxX>=b.minX&&a.minZ<=b.maxZ&&a.maxZ>=b.minZ;
const encloses=(a,b)=>a.minX<=b.minX&&a.maxX>=b.maxX&&a.minZ<=b.minZ&&a.maxZ>=b.maxZ;
const compare=(a,b)=>a<b?-1:a>b?1:0;
const matrix=m=>Array.isArray(m)&&m.length===16&&m.every(Number.isFinite);
const reservations=(o)=>Array.isArray(o.reservations)&&
 ((o.reservationMode==='geometry-obstacle-only'&&o.reservations.length===0)||(o.reservationMode==='explicit'&&o.reservations.length>0&&
 new Set(o.reservations.map(r=>r.reservationId)).size===o.reservations.length&&o.reservations.every(r=>nonempty(r.reservationId)&&r.ownerId===o.ownerId&&Number.isSafeInteger(r.sourceOrder)&&r.sourceOrder>=0&&
 [r.x,r.z,r.width,r.depth,r.yaw].every(Number.isFinite)&&r.width>0&&r.depth>0)));
const fail=(key,revision,reasons,owners=[])=>({key,kind:'static',revision,complete:false,ownerIds:owners,reasons});
export function createStaticSourceRegistry({revision,families=WORLD_STATIC_FAMILIES,inventories,digestRecords}={}){
 if(!nonempty(revision)||!Array.isArray(families)||!families.length||new Set(families).size!==families.length||
  families.some(f=>!nonempty(f))||!Array.isArray(inventories)||typeof digestRecords!=='function')throw Error('Invalid static source registry');
 const inventoryMap=new Map(),allOwners=new Set(),allReservations=new Set(),allOrders=new Set();
 for(const input of inventories){
  if(!families.includes(input?.family)||inventoryMap.has(input.family))throw Error('Unknown or duplicate static family');
  const i=structuredClone(input);
  if(!bounds(i.envelope)||!Array.isArray(i.expected)||!Array.isArray(i.observed))throw Error('Missing source envelope or inventory');
  const expected=new Map(),observed=new Map();
  for(const owner of i.expected){
   if(!nonempty(owner?.ownerId)||!bounds(owner.bounds)||!sha(owner.shapeDigest)||!matrix(owner.matrix)||!reservations(owner)||allOwners.has(owner.ownerId))throw Error('Invalid or duplicate expected physical owner');
   if(!encloses(i.envelope,owner.bounds))throw Error('Expected owner outside source envelope');
   allOwners.add(owner.ownerId);for(const r of owner.reservations){if(allReservations.has(r.reservationId)||allOrders.has(r.sourceOrder))throw Error('Duplicate source reservation/order');allReservations.add(r.reservationId);allOrders.add(r.sourceOrder);}expected.set(owner.ownerId,owner);
  }
  for(const owner of i.observed){
   if(!nonempty(owner?.ownerId)||!bounds(owner.bounds)||!sha(owner.shapeDigest)||!matrix(owner.matrix)||!reservations(owner)||observed.has(owner.ownerId))throw Error('Invalid or duplicate observed physical owner');
   observed.set(owner.ownerId,owner);
  }
  inventoryMap.set(i.family,{...i,expected,observed});
 }
 async function observe({key,area}={}){
  if(!nonempty(key)||!bounds(area))throw Error('Invalid static source slice');
  const reasons=[],records=[];
  for(const family of families){
   const f=inventoryMap.get(family);
   if(!f||f.complete!==true||f.revision!==revision||!encloses(f.envelope,area)){reasons.push({family,reason:'inventory-incomplete'});continue;}
   // Expected records must be authored canonical physical owner records,
   // not simply whatever happens to be resident in the render scene.
   for(const a of f.observed.values())if(intersects(a.bounds,area)&&!f.expected.has(a.ownerId))
    reasons.push({family,ownerId:a.ownerId,reason:'unexpected-owner'});
   for(const e of f.expected.values()){
    const a=f.observed.get(e.ownerId);
    // Compare both extents: a moved owner entering the area cannot disappear
    // because its original expected bounds were outside the requested slice.
    if(!intersects(e.bounds,area)&&(!a||!intersects(a.bounds,area)))continue;
    if(!a){reasons.push({family,ownerId:e.ownerId,reason:'owner-missing'});continue;}
    const ed=await digestRecords([e]),ad=await digestRecords([a]);
    if(!sha(ed)||!sha(ad)||ed!==ad){reasons.push({family,ownerId:e.ownerId,reason:'owner-geometry-mismatch'});continue;}
    records.push(e);
   }
  }
  records.sort((a,b)=>compare(a.ownerId,b.ownerId));
  const ownerIds=records.map(r=>r.ownerId);
  if(reasons.length)return fail(key,revision,reasons,ownerIds);
  const digest=await digestRecords(records);
  if(!sha(digest))throw Error('Invalid source-slice digest');
  return {key,kind:'static',revision,digest,ownerIds,complete:true};
 }
 return Object.freeze({observe});
}
