import {validateRoutingRequest,loopWaypoints,distanceMeters,routeMetrics} from '../../../assets/outdoor-routing-model.mjs';

const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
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
  if(response.status===429)error.rateLimited=true;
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
/** Only explicit map selections are sent to the configured router. History stays in the browser. */
export async function calculateOutdoorRoutes(raw,{fetchImpl=fetch,apiKey='',signal,now=Date.now}={}){
 const req=validateRoutingRequest(raw),startTime=now(),source=apiKey?'OpenRouteService':'BRouter';
 signal=signal?AbortSignal.any([signal,AbortSignal.timeout(21000)]):AbortSignal.timeout(21000);
 let wind=null,warning='',lastError=null,attempts=0;
 if(req.mode==='loop'&&req.wind!=='any'){
  wind=await windAt(req.points[0],fetchImpl,signal);
  if(wind===null)warning='Windrichting niet beschikbaar. De richting is vrij gekozen.';
 }
 const bearing=wind===null?0:(wind+(req.wind==='tailwind_first'?180:req.wind==='crosswind'?90:0))%360;
 const routes=[];
 async function calculate(points){
  attempts++;
  if(signal?.aborted)throw Error('Routeaanvraag geannuleerd.');
  const result=await routeBetween(points,req.profile,req.avoidFerries,{fetchImpl,apiKey,signal});
  return {...result,source,profile:req.profile,durationMinutes:Math.round(result.distanceKm/req.speedKmh*60)};
 }
 if(req.mode==='via'){
  routes.push(await calculate(req.points));
 }else{
  for(let variant=0;variant<4&&routes.length<2&&attempts<4&&now()-startTime<21000;variant++){
   const direction=req.wind==='any'||wind===null?bearing+variant*85:bearing+(variant>1?(variant===2?18:-18):0);
   let km=req.targetKm,candidate=null;
   try{
    candidate=await calculate(loopWaypoints(req.points[0],km,direction,variant));
    if(Math.abs(candidate.distanceKm-km)>km*.18&&attempts<4&&now()-startTime<15000){
     const corrected=km*Math.max(.65,Math.min(1.45,km/candidate.distanceKm));
     try{const retry=await calculate(loopWaypoints(req.points[0],corrected,direction,variant));
      if(Math.abs(retry.distanceKm-km)<Math.abs(candidate.distanceKm-km))candidate=retry;
     }catch(e){lastError=e;}
    }
    if(!routes.some(r=>sameRoute(r,candidate)))routes.push(candidate);
   }catch(e){lastError=e;if(e.rateLimited)break;}
  }
  routes.sort((a,b)=>Math.abs(a.distanceKm-req.targetKm)-Math.abs(b.distanceKm-req.targetKm));
  if(routes.some(r=>Math.abs(r.distanceKm-req.targetKm)>req.targetKm*.18))
   warning+=(warning?' ':'')+'De berekende afstand wijkt af van de gewenste afstand.';
 }
 if(!routes.length)throw Error(lastError?.message||'Geen fietsroute gevonden. Kies een ander startpunt of een kortere afstand.');
 return {routes,source,warning,windDirection:wind};
}
export function createOutdoorRoutingHandler({verifyIdToken,fetchImpl=fetch,getApiKey=()=>'',now=Date.now}){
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
  try{return json(await calculateOutdoorRoutes(raw,{fetchImpl,apiKey:getApiKey(),signal:request.signal,now}));}
  catch(e){return json({error:e.message?.startsWith('De ')||e.message?.startsWith('Het gekozen')||e.message?.startsWith('Geen fietsroute')?e.message:'De routebron is niet bereikbaar. Probeer het later opnieuw.'},503);}
 };
}
