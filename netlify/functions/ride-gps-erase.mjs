import {cert,getApps,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {FieldValue,getFirestore} from 'firebase-admin/firestore';
import {createGpsEraseHandler,createGpsEraseStore} from './ride-archive/gps-erase-core.mjs';
const PROJECT='vride-a18fa';let handler;
function createHandler(){const raw=Netlify.env.get('FIREBASE_SERVICE_ACCOUNT_JSON');if(!raw)throw Error('Missing Firebase server credentials.');const serviceAccount=JSON.parse(raw);if(serviceAccount.project_id!==PROJECT)throw Error('Firebase project mismatch.');const app=getApps().find(a=>a.options.projectId===PROJECT)||initializeApp({credential:cert(serviceAccount),projectId:PROJECT},'vride-archive-admin');return createGpsEraseHandler({verifyIdToken:(token,revoked)=>getAuth(app).verifyIdToken(token,revoked),eraseGps:createGpsEraseStore(getFirestore(app),()=>FieldValue.delete())});}
export default async function gpsErase(request){try{handler??=createHandler();return await handler(request);}catch{return Response.json({error:'Original GPS deletion unavailable.'},{status:503,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}}
export const config={path:'/api/ride-archive/gps-delete',method:['POST'],rateLimit:{action:'rate_limit',aggregateBy:['ip','domain'],windowSize:60,windowLimit:30}};
