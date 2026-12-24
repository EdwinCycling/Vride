import {cert,getApps,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {FieldValue,getFirestore} from 'firebase-admin/firestore';
import {createArchiveDeleteHandler,createArchiveDeleteStore} from './ride-archive/core.mjs';
const PROJECT='vride-a18fa';
let handler;
function createHandler(){
 const raw=Netlify.env.get('FIREBASE_SERVICE_ACCOUNT_JSON');
 if(!raw)throw Error('Missing Firebase server credentials.');
 const serviceAccount=JSON.parse(raw);
 if(serviceAccount.project_id!==PROJECT)throw Error('Firebase project mismatch.');
 const app=getApps().find(a=>a.options.projectId===PROJECT)||initializeApp({credential:cert(serviceAccount),projectId:PROJECT},'vride-archive-admin');
 return createArchiveDeleteHandler({verifyIdToken:(token,revoked)=>getAuth(app).verifyIdToken(token,revoked),deleteRide:createArchiveDeleteStore(getFirestore(app),()=>FieldValue.serverTimestamp())});
}
export default async function archive(request){
 try{handler??=createHandler();return await handler(request);}
 catch{return Response.json({error:'Archive deletion service unavailable.'},{status:503,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
}
export const config={path:'/api/ride-archive/delete',method:['POST'],rateLimit:{action:'rate_limit',aggregateBy:['ip','domain'],windowSize:60,windowLimit:30}};
