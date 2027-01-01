import {validateRoutingRequest,loopWaypoints,distanceMeters,destination,routeMetrics} from '../../../assets/outdoor-routing-model.mjs';
import {analyseRouteRetracing,removeExactRetracing} from './retracing.mjs';

const json=(body,status=200,extra={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});
const profiles={road:['cycling-road','fastbike'],regular:['cycling-regular','trekking'],gravel:['cycling-mountain','mtb']};
const timeout=(ms,signal)=>signal?AbortSignal.any([signal,AbortSignal.timeout(ms)]):AbortSignal.timeout(ms);
function geometry(data){
 const feature=data?.type==='Feature'?data:data?.features?.[0];
 if(feature?.geometry?.type!=='LineString')throw Error('Geen bruikbare route gevonden.');
 return routeMetrics(feature.geometry.coordinates);
}
async function windAt(start,fetchImpl,signal){
 const url=new URL('https://api.open-meteo.com/v1/forecast');
 url.search=new URLSearchParams({latitude:String(start[1]),longitude:String(start[0]),current:'wind_direction_10m',timezone:'auto'});
 try{const res=await fetchImpl(url,{signal:timeout(3500,signal)});if(!res.ok)return null;
  const dir=(await res.json())?.current?.wind_direction_10m;return Number.isFinite(dir)&&dir>=0&&dir<=360?dir:null;
 }catch{return null;}
}
async function routeBetween(points,profile,avoidFerries,{fetchImpl,apiKey,signal}){
 let response;
 if(apiKey){
  const body={coordinates:points,elevation:true,instructions:false};
  if(avoidFerries)body.options={avoid_features:['ferries']};
  response=await fetchImpl('https://api.openrouteservice.org/v2/directions/'+profiles[profile][0]+'/geojson',{
   method:'POST',headers:{Authorization:apiKey,'Content-Type':'application/json'},body:JSON.stringify(body),signal:timeout(7500,signal)});
 }else{
  const url=new URL('https://brouter.de/brouter');
  url.search=new URLSearchParams({lonlats:points.map(p=>p.join(',')).join('|'),profile:profiles[profile][1],alternativeidx:'0',format:'geojson'});
  if(avoidFerries)url.searchParams.set('profile:allow_ferries','0');
  response=await fetchImpl(url,{signal:timeout(7500,signal)});
 }
 if(!response.ok){
  const error=Error(response.status===429?'De routebron is tijdelijk overbelast. Probeer het later opnieuw.':'De routebron kon deze route niet berekenen.');
  if(response.status===429){error.rateLimited=true;error.retryAfter=response.headers.get('Retry-After');}
  throw error;
 }
 const result=geometry(await response.json());
 if(distanceMeters(result.coordinates[0],points[0])>1200||distanceMeters(result.coordinates.at(-1),points.at(-1))>1200)
  throw Error('Het gekozen punt ligt te ver van een fietsbare weg.');
 let cursor=0;
 for(const p of points.slice(1,-1)){
  while(cursor<result.coordinates.length&&distanceMeters(result.coordinates[cursor],p)>1200)cursor++;
  if(cursor===result.coordinates.length)throw Error('De route bereikt een tussenpunt niet.');
  cursor++;
 }
 return result;
}
function sameRoute(a,b){
 if(Math.abs(a.distanceKm-b.distanceKm)>Math.max(.5,a.distanceKm*.05))return false;
 let difference=0;
 for(let i=1;i<10;i++){
  const p=a.coordinates[Math.round((a.coordinates.length-1)*i/10)],q=b.coordinates[Math.round((b.coordinates.length-1)*i/10)];
  difference+=distanceMeters(p,q);
 }
 return difference/9<150;
}
function bearingTo(a,b){
 const rad=Math.PI/180,lat1=a[1]*rad,lat2=b[1]*rad,dl=(b[0]-a[0])*rad;
 return (Math.atan2(Math.sin(dl)*Math.cos(lat2),Math.cos(lat1)*Math.sin(lat2)-Math.sin(lat1)*Math.cos(lat2)*Math.cos(dl))/rad+360)%360;
}
function moveWaypointFromSpur(points,analysis){
 const next=points.map(p=>p.slice()),moved=new Set();
 for(const spur of analysis.spurs){
  let index=-1,nearest=Infinity;
  for(let i=1;i<points.length-1;i++){const d=distanceMeters(points[i],spur.turn);if(d<nearest){nearest=d;index=i;}}
  if(index<0||nearest>1500||moved.has(index)||!spur.base)continue;
  // The end of the retraced stretch is on the routed road at the junction.
  if(distanceMeters(points[index],spur.base)<100)continue;
  if(next.some((p,i)=>i!==index&&distanceMeters(p,spur.base)<100))continue;
  next[index]=spur.base.slice();moved.add(index);
 }
 return moved.size?next:null;
}
function scaleWaypoints(points,factor){
 const start=points[0],scale=Math.max(.65,Math.min(1.45,factor));
 return [start.slice(),...points.slice(1,-1).map(p=>destination(start,distanceMeters(start,p)/1000*scale,bearingTo(start,p))),start.slice()];
}
function loopScore(route,target){
 return Math.abs(route.distanceKm-target)/target+Math.min(.65,route.retracedMeters/1000*.18)+Math.min(.12,route.spurCount*.015);
}
/** Only explicit map selections are sent to the configured router. History stays in the browser. */
export async function calculateOutdoorRoutes(raw,{fetchImpl=fetch,apiKey='',signal,now=Date.now,windAllowed=true}={}){
 const req=validateRoutingRequest(raw),startTime=now(),source=apiKey?'OpenRouteService':'BRouter';
 signal=signal?AbortSignal.any([signal,AbortSignal.timeout(21000)]):AbortSignal.timeout(21000);
 let wind=null,warning='',lastError=null,attempts=0;
 if(req.mode==='loop'&&req.wind!=='any'){
  if(windAllowed)wind=await windAt(req.points[0],fetchImpl,signal);
  if(wind===null)warning='Windrichting niet beschikbaar. De richting is vrij gekozen.';
 }
 const bearing=wind===null?0:(wind+(req.wind==='tailwind_first'?180:req.wind==='crosswind'?90:0))%360;
 const routes=[];
 async function calculate(points){
  attempts++;
  if(signal?.aborted)throw Error('Routeaanvraag geannuleerd.');
  let result=await routeBetween(points,req.profile,req.avoidFerries,{fetchImpl,apiKey,signal});
  if(req.mode==='loop'){
   const coordinates=removeExactRetracing(result.coordinates);
   if(coordinates!==result.coordinates)result=routeMetrics(coordinates);
  }
  const retracing=analyseRouteRetracing(result.coordinates);
  return {...result,source,profile:req.profile,durationMinutes:Math.round(result.distanceKm/req.speedKmh*60),
   retracedMeters:retracing.retracedMeters,spurCount:retracing.spurCount,retracing};
 }
 if(req.mode==='via'){
  routes.push(await calculate(req.points));
 }else{
  const plans=[];
  const directions=req.wind==='any'||wind===null?[0,80,-80,155,-155]:[0,25,-25,45,-45];
  for(let variant=0;variant<directions.length;variant++){
   const direction=bearing+directions[variant];
   plans.push({points:loopWaypoints(req.points[0],req.targetKm,direction,variant),canMove:true,canScale:true});
  }
  while(plans.length&&attempts<5&&now()-startTime<21000){
   const plan=plans.shift();
   try{
    const candidate=await calculate(plan.points);
    const duplicate=routes.findIndex(r=>sameRoute(r,candidate));
    if(duplicate<0)routes.push(candidate);
    else if(loopScore(candidate,req.targetKm)<loopScore(routes[duplicate],req.targetKm))routes[duplicate]=candidate;
    let moved=null;
    if(plan.canMove&&candidate.spurCount)moved=moveWaypointFromSpur(plan.points,candidate.retracing);
    if(moved)plans.unshift({...plan,points:moved,canMove:false});
    else if(plan.canScale&&Math.abs(candidate.distanceKm-req.targetKm)>req.targetKm*.12){
     plans.unshift({points:scaleWaypoints(plan.points,req.targetKm/candidate.distanceKm),canMove:false,canScale:false});
    }
    if(routes.filter(r=>!r.spurCount&&Math.abs(r.distanceKm-req.targetKm)<=req.targetKm*.18).length>=2)break;
   }catch(e){lastError=e;if(e.rateLimited)break;}
  }
  routes.sort((a,b)=>loopScore(a,req.targetKm)-loopScore(b,req.targetKm));
  routes.splice(2);
  if(lastError?.rateLimited&&routes.length)warning+=(warning?' ':'')+'De routebron heeft de verdere varianten tijdelijk beperkt.';
  if(routes.some(r=>Math.abs(r.distanceKm-req.targetKm)>req.targetKm*.18))
   warning+=(warning?' ':'')+'De berekende afstand wijkt af van de gewenste afstand.';
 }
 if(!routes.length){if(lastError?.rateLimited)throw lastError;throw Error(lastError?.message||'Geen fietsroute gevonden. Kies een ander startpunt of een kortere afstand.');}
 if(routes.some(r=>r.retracedMeters>=16))warning+=(warning?' ':'')+'Een route bevat een stuk dat heen en terug over dezelfde weg loopt.';
 return {routes:routes.map(({retracing,...r})=>r),source,warning,windDirection:wind};
}
export function createOutdoorRoutingHandler({verifyIdToken,fetchImpl=fetch,getApiKey=()=>'',now=Date.now,quota}){
 // Only authoritative denials, briefly and per owner/request cost. Never cache permission to send.
 const denied=new Map();
 return async request=>{
  if(request.method!=='POST'||new URL(request.url).pathname!=='/api/outdoor-route')return json({error:'Niet gevonden.'},404);
  const bearer=/^Bearer ([^\s]+)$/i.exec(request.headers.get('authorization')||'')?.[1];
  if(!bearer)return json({error:'Meld je eerst aan bij vRide.'},401);
  let token;try{token=await verifyIdToken(bearer,true);}catch{return json({error:'Meld je opnieuw aan bij vRide.'},401);}
  if(!token?.uid||!token.firebase?.sign_in_provider||token.firebase.sign_in_provider==='anonymous')return json({error:'Meld je eerst aan bij vRide.'},401);
  let raw;
  try{
   const length=Number(request.headers.get('content-length'));if(length>4096)return json({error:'Aanvraag te groot.'},413);
   const body=await request.text();if(body.length>4096)return json({error:'Aanvraag te groot.'},413);
   raw=validateRoutingRequest(JSON.parse(body));
  }catch{return json({error:'Controleer de routepunten en instellingen.'},400);}
  if(!quota?.reserve||!quota?.block)return json({error:'Routeplanner niet beschikbaar.'},503);
  if(request.signal?.aborted)return json({error:'Routeaanvraag geannuleerd.'},503);
  const apiKey=getApiKey(),provider=apiKey?'ors':'brouter',routeUnits=raw.mode==='loop'?5:1,wantsWind=raw.mode==='loop'&&raw.wind!=='any',cacheKey=JSON.stringify([token.uid,provider,routeUnits,wantsWind]);let lease;
  const cached=denied.get(cacheKey);if(cached?.expires>now())lease=cached.value;else{
   denied.delete(cacheKey);
   try{lease=await quota.reserve({uid:token.uid,provider,routeUnits,wantsWind});}catch{return json({error:'Routeplanner tijdelijk niet beschikbaar.'},503);}
   if(lease?.allowed===false&&Number.isFinite(lease.retryAt)&&lease.retryAt>now()){if(denied.size>=256)denied.delete(denied.keys().next().value);denied.set(cacheKey,{value:lease,expires:Math.min(lease.retryAt,now()+15000)});}
  }
  if(lease?.allowed!==true){if(lease?.allowed!==false)return json({error:'Routeplanner tijdelijk niet beschikbaar.'},503);const retry=Number.isFinite(lease.retryAt)?Math.max(1,Math.ceil((lease.retryAt-now())/1000)):60;return json({error:lease.reason==='owner'?'Je dagbudget voor routeberekeningen is bereikt.':'De routebron heeft tijdelijk geen berekeningsruimte.'},429,{'Retry-After':String(retry)});}
  if(!Number.isFinite(lease.expiresAt)||lease.expiresAt<=now()||![1,5].includes(lease.routeUnits)||lease.routeUnits!==(raw.mode==='loop'?5:1)||typeof lease.wind!=='boolean')return json({error:'Routeplanner tijdelijk niet beschikbaar.'},503);
  let remaining=lease.routeUnits,windRemaining=lease.wind?1:0,routeBlocked=false;
  const metered=async(url,options)=>{
   if(request.signal?.aborted||now()>=lease.expiresAt)throw Error('Routeaanvraag geannuleerd.');
   const target=new URL(url),wind=target.origin==='https://api.open-meteo.com',route=provider==='ors'?target.origin==='https://api.openrouteservice.org':target.origin==='https://brouter.de';
   if(wind){if(windRemaining--<=0)throw Error('Windbudget bereikt.');}
   else if(!route||routeBlocked||remaining--<=0)throw Error('Routebudget bereikt.');
   const response=await fetchImpl(url,{...options,redirect:'error'});
   if(response.status===429){if(!wind)routeBlocked=true;try{await quota.block(wind?'wind':provider,response.headers.get('Retry-After'));}catch{/* no further routing attempts in this request */}}
   return response;
  };
  try{return json(await calculateOutdoorRoutes(raw,{fetchImpl:metered,apiKey,signal:request.signal,now,windAllowed:lease.wind}));}
  catch(e){const retry=e.rateLimited&&/^\d+$/.test(e.retryAfter??'')?Math.max(60,Math.min(86400,Number(e.retryAfter))):900;return json({error:e.message?.startsWith('De ')||e.message?.startsWith('Het gekozen')||e.message?.startsWith('Geen fietsroute')?e.message:'De routebron is niet bereikbaar. Probeer het later opnieuw.'},e.rateLimited?429:503,e.rateLimited?{'Retry-After':String(retry)}:{});}
 };
}
