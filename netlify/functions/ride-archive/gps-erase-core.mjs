import {createArchiveDeleteHandler} from './core.mjs';
const ID=/^strava-export-[1-9]\d{0,29}$/,UID=/^[A-Za-z0-9_-]{1,128}$/;
/** Same verified owner-token/confirmation contract as whole ride deletion, but
 * only the selected activity's original GPS documents and activation fields. */
export function createGpsEraseHandler({verifyIdToken,eraseGps,now=Date.now}){
 const verified=createArchiveDeleteHandler({verifyIdToken,deleteRide:eraseGps,now});
 return async request=>{if(request.method!=='POST'||new URL(request.url).pathname!=='/api/ride-archive/gps-delete')return Response.json({error:'Not found.'},{status:404,headers:{'Cache-Control':'no-store'}});const url=new URL(request.url);url.pathname='/api/ride-archive/delete';return verified(new Request(url,request));};
}
export function createGpsEraseStore(db,deleteField){
 if(!db?.runTransaction||typeof deleteField!=='function')throw TypeError('Missing GPS erase dependencies.');
 return async(uid,id)=>{
  if(!UID.test(uid)||!ID.test(id))throw Error('Invalid original GPS identifier.');
  const user=db.collection('users').doc(uid),ride=user.collection('rideArchive').doc(id),children=['gpsManifests','gpsChunks','gpsDerivedManifests','gpsDerivedChunks'].map(n=>ride.collection(n));
  const environment=db.collection('vrideEnvironmentJobs').doc(uid).collection('rides').doc(id);
  const result=await db.runTransaction(async tx=>{const [header,...lists]=await Promise.all([tx.get(ride),...children.map(c=>tx.get(c))]);const docs=lists.flatMap(s=>s.docs);if(docs.length>58)throw Error('Unexpected original GPS child count.');if(!header.exists&&!docs.length)return {deleted:false};const active=header.exists&&('gpsHash'in header.data()||'gpsPointCount'in header.data()||'gpsDerivedHash'in header.data()||'gpsDerivedSourceHash'in header.data());for(const d of docs)tx.delete(d.ref);tx.delete(environment);if(header.exists){const generation=header.data().gpsEraseGeneration??0;if(!Number.isInteger(generation)||generation<0||generation>=2147483647)throw Error('Invalid GPS erase generation');tx.update(ride,{gpsHash:deleteField(),gpsPointCount:deleteField(),gpsDerivedHash:deleteField(),gpsDerivedSourceHash:deleteField(),gpsEraseGeneration:generation+1});}return {deleted:true,alreadyDeleted:!active&&!docs.length};});
  const [header,env,...lists]=await Promise.all([ride.get(),environment.get(),...children.map(c=>c.limit(1).get())]);if(env.exists||header.exists&&('gpsHash'in header.data()||'gpsPointCount'in header.data()||'gpsDerivedHash'in header.data()||'gpsDerivedSourceHash'in header.data())||lists.some(s=>!s.empty))throw Error('GPS erase could not be verified.');return result;
 };
}
