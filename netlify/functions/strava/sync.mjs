import { createHash } from 'node:crypto';
import { checkStravaActivity, extractRateLimits, fetchStravaActivitiesPage } from './stravaApi.mjs';

export const SYNC_CONSENT = 'strava-own-ride-sync-v1';
const cycling = new Set(['Ride','VirtualRide','MountainBikeRide','GravelRide','EBikeRide','EMountainBikeRide','Handcycle','Velomobile']);
const hash = text => createHash('sha256').update(text).digest('hex');
const number = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
const idString = v => typeof v === 'string' && /^[1-9]\d{0,29}$/.test(v) ? v : Number.isSafeInteger(v)&&v>0 ? String(v) : null;
// Preserve the original decimal representation of Strava IDs before JS rounds them.
export function parseStravaJson(text) {
  return JSON.parse(text,(key,value,context)=>key==='id'&&typeof value==='number'
    ? context?.source && /^\d+$/.test(context.source) ? context.source : Number.isSafeInteger(value)?String(value):null
    : value);
}
const stable = v => JSON.stringify(v);

// Keep the Strava provenance distinct from manually supplied export files.
// The shared archive ID makes an existing export of the same activity a duplicate.
export function planApiRide(row, athleteId) {
  const checked=checkStravaActivity(row || {},null);
  if(checked.overallStatus==='fail'||checked.rideType==='other')return null;
  const id = idString(row?.id), kind = row?.sport_type || row?.type;
  if (!id || !cycling.has(kind) || String(row?.athlete?.id ?? '') !== String(athleteId)) return null;
  const start = Date.parse(row.start_date), distance = number(row.distance), moving = number(row.moving_time), elapsed = number(row.elapsed_time);
  if (!Number.isFinite(start) || start < Date.UTC(1900,0,1) || distance === null || !(moving > 0) || (elapsed !== null && elapsed < moving)) return null;
  if (elapsed !== null && (!Number.isFinite(start + elapsed*1000) || start + elapsed*1000 > 253402300799000)) return null;
  const startedAt = new Date(start).toISOString();
  const indoor = kind === 'VirtualRide' || row.trainer === true;
  const summary = {
    id: 'strava-export-' + id, source: 'strava-api', stravaActivityId: id,
    rideType: indoor ? 'indoor' : 'outdoor', startedAt,
    endedAt: elapsed === null ? null : new Date(start + elapsed * 1000).toISOString(),
    routeName: String(row.name || kind).slice(0,200), distanceMeters: distance,
    durationSeconds: moving, movingSeconds: moving, elapsedSeconds: elapsed,
    pausedSeconds: elapsed === null ? null : elapsed - moving,
    ascentMeters: number(row.total_elevation_gain), descentMeters: null, maxElevationMeters: typeof row.elev_high === 'number' && Number.isFinite(row.elev_high) ? row.elev_high : null,
    workKj: number(row.kilojoules), calories: number(row.calories), samples: [],
    summaryMetrics: {averagePower:number(row.average_watts), maximumPower:number(row.max_watts),
      averageSpeedKmh:number(row.average_speed) === null ? null : row.average_speed * 3.6,
      maximumSpeedKmh:number(row.max_speed) === null ? null : row.max_speed * 3.6,
      averageCadence:number(row.average_cadence), maximumCadence:null,
      averageHeartRate:checked.averageHeartRate>0?checked.averageHeartRate:null, maximumHeartRate:checked.maxHeartRate>0?checked.maxHeartRate:null,
      weightedAveragePower:number(row.weighted_average_watts)},
    stravaApi: {sportType:kind, summaryOnly:true}
  };
  const summaryJson = stable(summary);
  return {id:summary.id, header:{schemaVersion:1,source:'strava-api',externalId:id,rideType:summary.rideType,
    calendarYear:Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'Europe/Amsterdam'}).format(new Date(start))),
    startEpochMs:start,summaryJson,sampleCount:0,chunkCount:0,payloadHash:hash(summaryJson+'\n'),migrationId:''}};
}

export function createSyncPageHandler({store,fetchImpl,tokenFor,now=Date.now}) {
  return async function syncPage(uid, body) {
    const connection = await store.getConnection(uid);
    if (!connection?.athlete?.id || connection.syncConsentVersion !== SYNC_CONSENT ||
        !String(connection.scope || '').split(/[ ,]+/).includes('activity:read_all'))
      return Response.json({error:'Enable Strava ride sync first.'},{status:403});
    const progress=await store.getSyncProgress(uid,connection.athlete.id,connection.syncConsentAt);
    if(progress.retryAt>now())return Response.json({error:'Strava rate limit reached. Resume after the waiting period.',retryAt:progress.retryAt},{status:429});
    const {page,before}=progress;
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000 || !Number.isSafeInteger(before) ||
        before <= 0 || before > Math.floor(now()/1000))
      return Response.json({error:'Invalid sync page.'},{status:400});
    const token = await tokenFor();
    const response = await fetchStravaActivitiesPage(token,page,before,fetchImpl);
    const limits=extractRateLimits(response.headers);
    if (response.status === 429) {
      const retryHeader=Number(response.headers.get('Retry-After'));
      const daily=limits.readLimitDaily!==null&&limits.readUsageDaily!==null&&limits.readUsageDaily>=limits.readLimitDaily;
      const nextQuarter=(Math.floor(now()/900000)+1)*900000;
      const nextDay=(Math.floor(now()/86400000)+1)*86400000;
      const retryAt=Math.max(daily?nextDay:nextQuarter,Number.isFinite(retryHeader)&&retryHeader>0?now()+retryHeader*1000:0);
      await store.deferSync(uid,progress,retryAt);
      return Response.json({error:'Strava rate limit reached. Sync can resume later.',retryAt},{status:429});
    }
    if (!response.ok) return Response.json({error:'Strava could not be read. Reconnect if access was withdrawn.'},{status:502});
    const rows = parseStravaJson(await response.text());
    if (!Array.isArray(rows) || rows.length > 200) throw Error('Invalid Strava page.');
    const current = await store.getConnection(uid);
    if (current?.syncConsentVersion !== SYNC_CONSENT || current.athlete?.id !== connection.athlete.id ||
        current.syncConsentAt !== connection.syncConsentAt) return Response.json({error:'Strava sync permission changed.'},{status:403});
    const uploaded = new Set(await store.getAllUploadedActivityIds(uid));
    const plans = new Map();
    for (const row of rows) {
      const plan = planApiRide(row, connection.athlete.id);
      if (!plan || uploaded.has(plan.header.externalId) || String(row.external_id || '').startsWith('vride-'+uid+'-')) continue;
      plans.set(plan.id,plan.header);
    }
    let added=0,review=0;const years=new Set();
    for (const group of Array.from(plans).reduce((a,p,i)=>(i%50===0&&a.push([]),a[a.length-1].push(p),a),[]))
    {
      const saved=await store.saveSyncHeaders(uid,group,connection.syncConsentAt);
      added+=saved.added;review+=saved.review;for(const year of saved.years)years.add(year);
    }
    const done=rows.length<200;
    const allYears=Array.from(plans.values(),h=>h.calendarYear);
    if(Number.isInteger(progress.firstYear))allYears.push(progress.firstYear);
    const firstYear=allYears.length?Math.min(...allYears):null;
    await store.advanceSync(uid,progress,done,firstYear);
    const dailyFull=limits.readLimitDaily!==null&&limits.readUsageDaily!==null&&limits.readUsageDaily>=limits.readLimitDaily;
    const shortFull=limits.readLimit15Min!==null&&limits.readUsage15Min!==null&&limits.readUsage15Min>=limits.readLimit15Min;
    let retryAt=null;
    if(!done&&(dailyFull||shortFull)){
      retryAt=dailyFull?(Math.floor(now()/86400000)+1)*86400000:(Math.floor(now()/900000)+1)*900000;
      const next=await store.getSyncProgress(uid,connection.athlete.id,connection.syncConsentAt);
      await store.deferSync(uid,next,retryAt);
    }
    return Response.json({added,review,years:[...years],firstYear,done,retryAt,rateLimit:limits},{headers:{'Cache-Control':'no-store'}});
  };
}
