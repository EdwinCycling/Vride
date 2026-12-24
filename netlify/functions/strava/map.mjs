import { extractRateLimits } from './stravaApi.mjs';
import { parseStravaJson } from './sync.mjs';

export const MAP_CONSENT = 'strava-own-route-map-v1';
export const MAP_PAGE_SIZE = 100;
const outdoor = new Set(['Ride','GravelRide','MountainBikeRide','EBikeRide','EMountainBikeRide','Handcycle','Velomobile']);
const reply = (body, status=200) => Response.json(body, {status, headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});

export function validMapConsent(connection, syncVersion) {
  return Boolean(connection?.athlete?.id && connection.syncConsentVersion===syncVersion &&
    String(connection.scope||'').split(/[ ,]+/).includes('activity:read_all') &&
    connection.mapConsentVersion===MAP_CONSENT && Number.isFinite(connection.mapConsentAt) && connection.mapConsentAt>0);
}

export function parseMapWindow(params, now) {
  const page=Number(params.get('page')||1), before=Number(params.get('before')), after=params.has('after')?Number(params.get('after')):null;
  if(!Number.isSafeInteger(page)||page<1||page>10000||!Number.isSafeInteger(before)||before<1||
      before>Math.floor(now/1000)||(after!==null&&(!Number.isSafeInteger(after)||after<0||after>=before)))return null;
  return {page,before,after};
}

/** Return only the authenticated athlete's outdoor cycling summaries. Strava's
 * privacy-filtered summary polyline is optional and is never persisted here. */
export function mapActivity(row, athleteId) {
  const id=typeof row?.id==='string' ? row.id : Number.isSafeInteger(row?.id)?String(row.id):'';
  if(!/^[1-9]\d{0,29}$/.test(id)||String(row?.athlete?.id??'')!==String(athleteId)||
      row?.trainer===true||!outdoor.has(row?.sport_type||row?.type))return null;
  const started=Date.parse(row.start_date);
  if(!Number.isFinite(started)||started<Date.UTC(1900,0,1))return null;
  const raw=row.map?.summary_polyline;
  const polyline=typeof raw==='string'&&raw.length>0&&raw.length<=24000&&/^[\x3f-\x7e]+$/.test(raw)?raw:null;
  return {id:'strava-export-'+id,startedAt:new Date(started).toISOString(),
    name:String(row.name||'Strava-rit').slice(0,200),polyline,
    ...(Number.isSafeInteger(row.athlete_count)&&row.athlete_count>0?{groupSize:row.athlete_count}:{})};
}

export function mapRetryAt(limits, response, now) {
  const nextQuarter=(Math.floor(now/900000)+1)*900000, nextDay=(Math.floor(now/86400000)+1)*86400000;
  const daily=limits.readLimitDaily!==null&&limits.readUsageDaily!==null&&limits.readUsageDaily>=limits.readLimitDaily-2;
  const seconds=Number(response?.headers?.get('Retry-After'));
  return Math.max(daily?nextDay:nextQuarter,Number.isFinite(seconds)&&seconds>0?now+seconds*1000:0);
}

export async function fetchMapPage({params, now, connection, token, fetchImpl=fetch}) {
  const window=parseMapWindow(params,now);
  if(!window)return reply({error:'Invalid map page.'},400);
  const url=new URL('https://www.strava.com/api/v3/athlete/activities');
  url.search=new URLSearchParams({page:String(window.page),before:String(window.before),per_page:String(MAP_PAGE_SIZE),
    ...(window.after===null?{}:{after:String(window.after)})}).toString();
  const response=await fetchImpl(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(10000)});
  const limits=extractRateLimits(response.headers);
  if(response.status===429)return reply({error:'Strava rate limit reached.',retryAt:mapRetryAt(limits,response,now)},429);
  if(response.status===401)return reply({error:'Strava access was withdrawn. Reconnect Strava.'},401);
  if(!response.ok)return reply({error:'Strava routes unavailable.'},502);
  const rows=parseStravaJson(await response.text());
  if(!Array.isArray(rows)||rows.length>MAP_PAGE_SIZE)return reply({error:'Invalid Strava response.'},502);
  const rides=rows.map(r=>mapActivity(r,connection.athlete.id)).filter(Boolean);
  const nearLimit=(limits.readLimit15Min!==null&&limits.readUsage15Min!==null&&limits.readUsage15Min>=limits.readLimit15Min-2)||
    (limits.readLimitDaily!==null&&limits.readUsageDaily!==null&&limits.readUsageDaily>=limits.readLimitDaily-2);
  return reply({rides,hasMore:rows.length===MAP_PAGE_SIZE,...(nearLimit?{retryAt:mapRetryAt(limits,response,now)}:{})});
}
