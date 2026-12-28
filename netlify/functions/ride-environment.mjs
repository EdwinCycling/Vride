import {environmentAdmin} from './ride-environment/admin.mjs';
import {createEnvironmentHandler} from './ride-environment/api.mjs';
let handler;
export default async function environment(request){
 try{if(!handler){const {auth,store}=environmentAdmin();handler=createEnvironmentHandler({store,backgroundPaused:true,verifyIdToken:(token,revoked)=>auth.verifyIdToken(token,revoked)});}return await handler(request);}
 catch{return Response.json({error:'Environment service unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
export const config={path:'/api/ride-environment',method:['GET','POST'],rateLimit:{action:'rate_limit',aggregateBy:['ip','domain'],windowSize:60,windowLimit:120}};
