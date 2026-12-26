import {extractRateLimits} from './stravaApi.mjs';
import {parseStravaJson} from './sync.mjs';
import {mapRetryAt} from './map.mjs';

export const SAVED_ROUTES_CONSENT='strava-saved-routes-read-v1';
export const SAVED_ROUTES_PAGE_SIZE=50;
const idOf=value=>typeof value==='string'&&/^[1-9]\d{0,29}$/.test(value)?value:
  Number.isSafeInteger(value)&&value>0?String(value):null;
const rideTypes=new Set([1,6,7]);
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export const canReadSavedRoutes=connection=>Boolean(connection?.athlete?.id&&
  String(connection.scope||'').split(/[ ,]+/).includes('read_all'));

/** Only return cycling routes belonging to the athlete, or explicitly starred
 * routes requested by link. The athlete list endpoint contains created routes. */
export function sanitizeSavedRoute(row,athleteId,{allowStarred=false}={}){
  const id=idOf(row?.id_str)||idOf(row?.id),creator=idOf(row?.athlete?.id_str)||idOf(row?.athlete?.id);
  if(!id||!rideTypes.has(row?.type)||!creator||
      (creator!==String(athleteId)&&!(allowStarred&&row?.starred===true)))return null;
  const raw=row.map?.summary_polyline||row.map?.polyline;
  const polyline=typeof raw==='string'&&raw.length>=2&&raw.length<=24000&&/^[\x3f-\x7e]+$/.test(raw)?raw:null;
  const metric=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
  return {id,name:String(row.name||'Strava-route').slice(0,200),polyline,
    distanceMeters:metric(row.distance),elevationMeters:metric(row.elevation_gain),
    starred:row.starred===true,private:row.private===true};
}

export async function fetchSavedRoutes({connection,token,page=1,id=null,fetchImpl=fetch,now=Date.now()}){
  if(!canReadSavedRoutes(connection))return reply({error:'route_scope_required'},403);
  if(!Number.isSafeInteger(page)||page<1||page>200||(id!==null&&!idOf(id)))return reply({error:'invalid_request'},400);
  const athlete=idOf(connection.athlete.id);
  if(!athlete)return reply({error:'invalid_athlete'},403);
  const url=new URL(id?`https://www.strava.com/api/v3/routes/${id}`:
    `https://www.strava.com/api/v3/athletes/${athlete}/routes`);
  if(!id)url.search=new URLSearchParams({page:String(page),per_page:String(SAVED_ROUTES_PAGE_SIZE)}).toString();
  const response=await fetchImpl(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(10000)});
  const limits=extractRateLimits(response.headers);
  if(response.status===429)return reply({error:'rate_limited',retryAt:mapRetryAt(limits,response,now)},429);
  if(response.status===401)return reply({error:'reconnect_required'},401);
  if(response.status===404&&id)return reply({error:'route_not_found'},404);
  if(!response.ok)return reply({error:'strava_unavailable'},502);
  let body;try{body=parseStravaJson(await response.text());}catch{return reply({error:'invalid_response'},502);}
  if(id){const route=sanitizeSavedRoute(body,athlete,{allowStarred:true});
    return route&&route.id===id?reply({route}):reply({error:'route_not_available'},404);}
  if(!Array.isArray(body)||body.length>SAVED_ROUTES_PAGE_SIZE)return reply({error:'invalid_response'},502);
  return reply({routes:body.map(r=>sanitizeSavedRoute(r,athlete)).filter(Boolean),
    hasMore:body.length===SAVED_ROUTES_PAGE_SIZE&&page<200});
}
