import {loadFixedReverseGeo} from './history-reverse-geo.mjs?v=1';

let indexPromise=null;
self.onmessage=async({data})=>{
 const {requestId,points,mode}=data??{};
 if(!Number.isSafeInteger(requestId)||!Array.isArray(points)||
  (mode==='strava-owner'?points.length<1||points.length>3:points.length<2||points.length>3))return;
 let index;
 try{indexPromise??=loadFixedReverseGeo().catch(error=>{indexPromise=null;throw error;});index=await indexPromise;}
 catch{self.postMessage({requestId,error:'Public geographic data could not be loaded or checked.',fatal:true});return;}
 try{
  const labels=points.map(point=>({kind:point.kind,...(mode==='strava-owner'?
   index.lookupStravaOwner(point,{stravaOwnerPlaceUse:true}):index.lookup(point,{localLocationUse:true}))}));
  self.postMessage({requestId,labels});
 }catch{self.postMessage({requestId,error:'Public geographic data could not be loaded or checked.'});}
};
