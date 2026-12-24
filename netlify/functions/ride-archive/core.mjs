/** Server-only deletion: authenticated owner; actual documents removed, minimal tombstone prevents reimport. */
const ID=/^strava-export-[1-9]\d{0,29}$/,UID=/^[A-Za-z0-9_-]{1,128}$/;
const MAX_SESSION=14*24*60*60*1000;
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export function createArchiveDeleteHandler({verifyIdToken,deleteRide,now=Date.now}){
 if(typeof verifyIdToken!=='function'||typeof deleteRide!=='function')throw TypeError('Missing archive delete dependencies.');
 return async request=>{
  if(request.method!=='POST'||new URL(request.url).pathname!=='/api/ride-archive/delete')return json({error:'Not found.'},404);
  const bearer=/^Bearer ([^\s]+)$/i.exec(request.headers.get('authorization')||'')?.[1];
  if(!bearer)return json({error:'Sign in first.'},401);
  let token;try{token=await verifyIdToken(bearer,true);}catch{return json({error:'Sign in first.'},401);}
  if(!UID.test(token?.uid??'')||!token.firebase?.sign_in_provider||token.firebase.sign_in_provider==='anonymous'||!Number.isSafeInteger(token.auth_time)||token.auth_time<1||now()-token.auth_time*1000>MAX_SESSION||token.auth_time*1000>now()+60000)return json({error:'Sign in first.'},401);
  let body;try{const len=Number(request.headers.get('content-length'));if(Number.isFinite(len)&&len>1024)throw Error();const reader=request.body?.getReader();if(!reader)throw Error();let size=0;const chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024){await reader.cancel();throw Error();}chunks.push(value);}body=JSON.parse(new TextDecoder().decode(Buffer.concat(chunks)));}catch{return json({error:'Invalid deletion request.'},400);}
  if(!body||Object.keys(body).length!==2||body.confirmed!==true||typeof body.id!=='string'||!ID.test(body.id))return json({error:'Explicit archive ride deletion confirmation required.'},400);
  try{const result=await deleteRide(token.uid,body.id);if(!result?.deleted)return json({error:'Archive ride not found.'},404);return json({deleted:true,alreadyDeleted:!!result.alreadyDeleted});}catch{return json({error:'Archive deletion could not be confirmed. Retry safely.'},503);}
 };
}
export function createArchiveDeleteStore(db,serverTimestamp){
 if(!db?.runTransaction||typeof serverTimestamp!=='function')throw TypeError('Missing database.');
 return async (uid,id)=>{
  if(!UID.test(uid)||!ID.test(id))throw Error('Invalid archive identifier.');
  const user=db.collection('users').doc(uid),ride=user.collection('rideArchive').doc(id),marker=user.collection('rideArchiveDeleted').doc(id);
  const environment=db.collection('vrideEnvironmentJobs').doc(uid).collection('rides').doc(id);
  const annotation=db.collection('vrideEnvironmentJobs').doc(uid).collection('annotations').doc(id);
  const children=['rideArchiveChunks','rideArchiveDetailChunks','detailManifests','gpsManifests','gpsChunks','gpsDerivedManifests','gpsDerivedChunks'].map(name=>ride.collection(name));
  const result=await db.runTransaction(async tx=>{
   // Enumerate actual children, not just manifest counts, so incomplete/orphaned
   // details are removed as well. Header read conflicts with a simultaneous attach.
   const [header,tombstone,...lists]=await Promise.all([tx.get(ride),tx.get(marker),...children.map(c=>tx.get(c))]);
   const docs=lists.flatMap(s=>s.docs);if(docs.length>150)throw Error('Unexpected archive child count; no deletion.');
   if(!header.exists&&!tombstone.exists&&!docs.length)return {deleted:false};
   // A selected ID may be deleted even if its own detail manifest is incomplete.
   // Nothing outside this exact owner's selected document tree is modified.
   for(const child of docs)tx.delete(child.ref);
   tx.delete(environment);tx.delete(annotation);
   if(header.exists)tx.delete(ride);
   if(!tombstone.exists)tx.create(marker,{schemaVersion:1,deletedAt:serverTimestamp()});
   return {deleted:true,alreadyDeleted:tombstone.exists&&!header.exists&&!docs.length};
  });
  if(!result.deleted)return result;
  const [header,tombstone,env,legacy,...lists]=await Promise.all([ride.get(),marker.get(),environment.get(),annotation.get(),...children.map(c=>c.limit(1).get())]);
  if(header.exists||!tombstone.exists||env.exists||legacy.exists||lists.some(s=>!s.empty))throw Error('Archive erasure could not be verified.');
  return result;
 };
}
