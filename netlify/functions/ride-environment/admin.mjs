import {cert,getApps,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {createEnvironmentStore} from './store.mjs';
const PROJECT='vride-a18fa';let services;
export function environmentAdmin(){
 if(!services){const raw=Netlify.env.get('FIREBASE_SERVICE_ACCOUNT_JSON');if(!raw)throw Error('Server configuration unavailable');
  const credentials=JSON.parse(raw);if(credentials.project_id!==PROJECT)throw Error('Project mismatch');
  const app=getApps().find(a=>a.options.projectId===PROJECT)||initializeApp({credential:cert(credentials),projectId:PROJECT},'vride-environment-admin');
  const db=getFirestore(app);services={auth:getAuth(app),db,store:createEnvironmentStore(db)};}
 return services;
}
