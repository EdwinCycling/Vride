import {environmentAdmin} from './ride-environment/admin.mjs';
import {createOutdoorQuota,outdoorQuotaConfig} from './outdoor-routing/quota.mjs';
import {createOutdoorRoutingHandler} from './outdoor-routing/core.mjs';
let handler;
export default async function outdoorRoute(request){
 try{
  if(!handler){const {auth,db}=environmentAdmin();handler=createOutdoorRoutingHandler({
   verifyIdToken:(token,revoked)=>auth.verifyIdToken(token,revoked),
   quota:createOutdoorQuota({db,config:outdoorQuotaConfig(k=>Netlify.env.get(k))}),
   getApiKey:()=>Netlify.env.get('ORS_API_KEY')||''
  });}
  return await handler(request);
 }catch{return Response.json({error:'Routeplanner niet beschikbaar.'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
export const config={path:'/api/outdoor-route',method:'POST',
 rateLimit:{action:'rate_limit',aggregateBy:['ip','domain'],windowSize:60,windowLimit:12}};
