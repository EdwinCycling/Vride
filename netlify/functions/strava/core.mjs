import { createHash, randomBytes } from 'node:crypto';
import { SAHARA_VIRTUAL_ROUTE, validSaharaTcx,ordinaryTcxHasCoordinates } from '../../../assets/strava-sahara.js';
import { createSyncPageHandler, SYNC_CONSENT, StravaRevokedError, parseStravaJson, planApiRide } from './sync.mjs';
import { isAllowedRequestOrigin, needsTokenRefresh } from './oauthHelpers.mjs';
import { fetchStravaActivityDetailAndStreams, sanitizeStravaStreams, extractRateLimits } from './stravaApi.mjs';
import { MAP_CONSENT, validMapConsent, fetchMapPage } from './map.mjs';
import {SAVED_ROUTES_CONSENT,canReadSavedRoutes,fetchSavedRoutes} from './saved-routes.mjs';
import { stravaActivityCheckpoints } from '../../../assets/history-strava-geo-policy.mjs';
import { fetchStravaLocationStreams } from './location-streams.mjs';
import { selectedStravaMetadata } from './selected-metadata.mjs';
import { DETAIL_CONSENT, validDetailConsent } from './detail-consent.mjs';
import { normalizeEnrichmentEntry, ENRICHMENT_MAX_SAVE, ENRICHMENT_RIDE_ID, ENRICHMENT_PAGE_SIZE } from './enrichment.mjs';

export const STATE_TTL_MS = 10 * 60 * 1000;
export const MAX_TCX_CHARS = 900_000;
const STATE_PATTERN = /^[a-f0-9]{64}$/;
const RIDE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,100}$/;
export function uploadPreviewActivityId(doc,uid,rideId){
  if(!doc||doc.uid!==uid||doc.rideId!==rideId||doc.value?.error||!doc.value?.activityId)return null;
  const value=doc.value.activityId;if(typeof value==='number'&&!Number.isSafeInteger(value))return null;
  const id=String(value);return /^[1-9]\d{0,19}$/.test(id)?id:null;
}
const PREVIEW_CONSENT = 'strava-read-preview-v2', PREVIEW_COOLDOWN_MS = 15 * 60 * 1000, PREVIEW_PAGE_SIZE = 200, PREVIEW_MAX_PAGES = 2;
const cyclingTypes = new Set(['Ride','VirtualRide','MountainBikeRide','GravelRide','EBikeRide','EMountainBikeRide','Handcycle','Velomobile']);
const hasScope=(scope,name)=>String(scope||'').split(/[ ,]+/).includes(name);
const canRead=scope=>hasScope(scope,'activity:read')||hasScope(scope,'activity:read_all');
const consented=connection=>Boolean(connection&&connection.previewConsentVersion===PREVIEW_CONSENT&&Number.isFinite(connection.previewConsentAt)&&connection.previewConsentAt>0&&canRead(connection.scope));
const cooldownSeconds=(value,now)=>{const number=Number(value),seconds=value&&Number.isFinite(number)?number:(Date.parse(value||'')-now)/1000;return Math.ceil(Math.max(PREVIEW_COOLDOWN_MS/1000,Math.min(86400,Number.isFinite(seconds)?seconds:0)));};
const hash = value => createHash('sha256').update(value).digest('hex');
const json = (body, status = 200, headers = {}) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
});

export function validTcx(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_TCX_CHARS &&
    /^\s*<\?xml\b/i.test(value) && /<TrainingCenterDatabase\b/i.test(value);
}

async function readJson(request, maximum = 1_000_000) {
  const reader = request.body?.getReader();
  if (!reader) return {};
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximum) throw new Error('Request body too large.');
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new Error('Invalid JSON.'); }
}

async function accessToken({ uid, store, config, fetchImpl, now }) {
  const connection = await store.getConnection(uid);
  if (!connection) throw new Error('Strava is not connected.');
  if (!needsTokenRefresh(connection.expiresAt,now())) return connection.accessToken;
  if (store.refreshConnection) {
    return store.refreshConnection(uid, async refreshToken => {
      const response = await fetchImpl('https://www.strava.com/oauth/token', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: config.clientId, client_secret: config.clientSecret,
          grant_type: 'refresh_token', refresh_token: refreshToken }),
      });
      // 400/401 on refresh means the athlete revoked access or the grant is invalid.
      if (response.status === 400 || response.status === 401) throw new StravaRevokedError('Strava access was withdrawn. Reconnect Strava.');
      if (!response.ok) throw new Error('Could not refresh Strava access. Reconnect Strava.');
      const result = await response.json();
      if (!result.access_token || !result.refresh_token || !Number.isFinite(result.expires_at)) {
        throw new Error('Strava returned an invalid refresh response.');
      }
      return { accessToken: result.access_token, refreshToken: result.refresh_token, expiresAt: result.expires_at };
    }, now());
  }
  const response = await fetchImpl('https://www.strava.com/oauth/token', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: config.clientId, client_secret: config.clientSecret,
      grant_type: 'refresh_token', refresh_token: connection.refreshToken }),
  });
  if (!response.ok) throw new Error('Could not refresh Strava access. Reconnect Strava.');
  const result = await response.json();
  const refreshed = { ...connection, accessToken: result.access_token,
    refreshToken: result.refresh_token, expiresAt: result.expires_at };
  await store.saveConnection(uid, refreshed);
  return refreshed.accessToken;
}

export function createStravaHandler({ verifyIdToken, store, config, fetchImpl = fetch, now = Date.now }) {
  if (!verifyIdToken || !store || !config) throw new TypeError('Missing Strava handler dependency.');
  const configured = () => Boolean(config.clientId && config.clientSecret && config.callbackUrl && config.appOrigin);
  const previewEnabled = () => configured() && config.readPreviewEnabled === true;
  // Ride sync saves the owner's own Strava rides in their archive; on whenever Strava is configured.
  const syncAvailable = () => configured();
  const previewDisabled = () => json({error:'Strava new-ride preview is not enabled.'},403);
  const retryResponse = retryAfter => json({error:'Strava preview is rate limited. Try again later.',retryAfter},429,{'Retry-After':String(retryAfter)});

  return async function handler(request) {
    const url = new URL(request.url);
    const path=url.pathname.replace(/\/$/,'');
    let route = path.split('/').slice(-1)[0];
    if(path==='/api/auth/url')route='start';
    const detailId=/^\/api\/strava\/activities\/([1-9]\d{0,29})$/.exec(path)?.[1];
    if(detailId)route='activity-detail';
    if (['logout','deauthorize','start-routes','enable-map','disable-map','detail-consent'].includes(route) && request.method==='POST' &&
        !isAllowedRequestOrigin(request.headers.get('origin'),config.appOrigin)) return json({error:'Origin not allowed.'},403);

    if (route === 'callback' && request.method === 'GET') {
      if (!configured()) return json({ error: 'Strava is not configured.' }, 503);
      const state = url.searchParams.get('state') || '';
      const code = url.searchParams.get('code') || '';
      const scope = url.searchParams.get('scope') || '';
      const denied = url.searchParams.get('error') === 'access_denied';
      if (!STATE_PATTERN.test(state) || (!denied && !code)) return json({ error: 'Invalid Strava callback.' }, 400);
      const stateId = hash(state);
      const pending = await store.getState(stateId);
      if (!pending || pending.expiresAt <= now() || pending.callbackReceived) {
        return json({ error: 'Strava authorization expired. Start again.' }, 400);
      }
      const stored = await store.setCallback(stateId, { code: denied ? null : code, scope, denied, receivedAt: now() });
      if (stored === false) return json({ error: 'Strava authorization expired or already used.' }, 400);
      const returnUrl = new URL('/', config.appOrigin);
      returnUrl.searchParams.set('strava_oauth', denied ? 'denied' : 'complete');
      returnUrl.searchParams.set('state', state);
      return new Response(null, { status: 303, headers: { Location: returnUrl.toString(), 'Cache-Control': 'no-store' } });
    }

    const bearer = /^Bearer\s+(.+)$/i.exec(request.headers.get('authorization') || '')?.[1];
    if (!bearer) return json({ error: 'Sign in first.' }, 401);
    let uid, identity;
    try { identity=await verifyIdToken(bearer, true);uid=identity.uid; }
    catch { return json({ error: 'Sign in first.' }, 401); }
    if (!uid) return json({ error: 'Sign in first.' }, 401);
    if (['start-sync','start-routes','saved-routes','saved-route','sync-page','activities','activity-detail','map-page','enable-map','disable-map','detail-consent'].includes(route) &&
        identity.firebase?.sign_in_provider==='anonymous') return json({error:'Sign in with an account first.'},401);

    if (['start-sync','start-routes','saved-routes','saved-route','sync-page','activities','activity-detail','map-page','enable-map','disable-map','detail-consent'].includes(route) && !syncAvailable())
      return json({error:'Strava is not configured.'},503);

    // Temporary operational guard, after identity verification but before Firestore reads.
    // Existing selected-ride details remain available through the explicit UI path.
    if(config.backgroundEnrichmentPaused===true){
      const autoDetail=route==='activity-detail'&&request.method==='GET'&&
        !(url.searchParams.get('selected')==='1'&&url.searchParams.get('manual')==='1');
      const selectedSaved=route==='enrichment'&&request.method==='GET'&&url.searchParams.size===1&&ENRICHMENT_RIDE_ID.test(url.searchParams.get('rideId')||'');
      if(autoDetail||route==='enrichment'&&['GET','POST'].includes(request.method)&&!selectedSaved)return json({error:'Background enrichment temporarily paused.',errorCode:'enrichment-paused'},503);
    }

    if(route==='start-routes'&&request.method==='POST'){
      const body=await readJson(request,4096),existing=await store.getConnection(uid);
      if(body.consentVersion!==SAVED_ROUTES_CONSENT||existing?.syncConsentVersion!==SYNC_CONSENT||
          !hasScope(existing?.scope,'activity:read_all')||!existing?.athlete?.id)
        return json({error:'Connect Strava ride sync first.'},403);
      const state=randomBytes(32).toString('hex');
      await store.createState(hash(state),{uid,expiresAt:now()+STATE_TTL_MS,callbackReceived:false,
        routesOptIn:true,expectedAthleteId:String(existing.athlete.id)});
      const scopes=new Set(String(existing.scope||'').split(/[ ,]+/).filter(s=>
        ['read','read_all','activity:read','activity:read_all','activity:write','profile:read_all','profile:write'].includes(s)));
      scopes.add('read');scopes.add('read_all');scopes.add('activity:read_all');
      const authorization=new URL('https://www.strava.com/oauth/authorize');
      authorization.search=new URLSearchParams({client_id:String(config.clientId),redirect_uri:config.callbackUrl,
        response_type:'code',approval_prompt:'force',scope:[...scopes].join(','),state}).toString();
      return json({url:authorization.toString()});
    }

    if ((route === 'start' || route === 'start-preview' || route === 'start-sync') &&
        (request.method === 'POST'||(path==='/api/auth/url'&&request.method==='GET'))) {
      if (!configured()) return json({ error: 'Strava is not configured.' }, 503);
      const preview = route === 'start-preview';
      const sync = route === 'start-sync';
      let expectedAthleteId = null, mapOptIn=false, keepWrite=false;
      if (sync) {
        const body = await readJson(request,4096);
        if (body.consentVersion !== SYNC_CONSENT) return json({error:'Explicit ride sync consent is required.'},400);
        if(body.mapConsentVersion!==undefined&&body.mapConsentVersion!==MAP_CONSENT)return json({error:'Invalid map consent.'},400);
        mapOptIn=body.mapConsentVersion===MAP_CONSENT;
        const existing = await store.getConnection(uid);
        expectedAthleteId = existing?.athlete?.id ? String(existing.athlete.id) : null;
        keepWrite=hasScope(existing?.scope,'activity:write');
      }
      if (preview) {
        if (!previewEnabled()) return previewDisabled();
        const body = await readJson(request,4096);
        if (body.consentVersion !== PREVIEW_CONSENT) return json({error:'Explicit preview consent is required.'},400);
        const existing = await store.getConnection(uid);
        if (!existing?.athlete?.id || !hasScope(existing.scope,'activity:write')) return json({error:'Connect Strava for activity uploads first.'},400);
        expectedAthleteId = String(existing.athlete.id);
      }
      const state = randomBytes(32).toString('hex');
      const stateId = hash(state);
      await store.createState(stateId, { uid, expiresAt: now() + STATE_TTL_MS, callbackReceived: false,
        ...(preview?{previewOptIn:true,expectedAthleteId}:{}), ...(sync?{syncOptIn:true,expectedAthleteId,...(mapOptIn?{mapOptIn:true}:{})}:{}) });
      const authorization = new URL('https://www.strava.com/oauth/authorize');
      authorization.search = new URLSearchParams({ client_id: String(config.clientId),
        redirect_uri: config.callbackUrl, response_type: 'code', approval_prompt: preview||sync?'force':'auto',
        scope: sync?(mapOptIn?['read','activity:read_all',...(keepWrite?['activity:write']:[])].join(','):'read,activity:write,activity:read_all'):
          preview?'read,activity:write,activity:read':'read,activity:write', state }).toString();
      return json({ url: authorization.toString() });
    }

    if (route === 'complete' && request.method === 'POST') {
      if (!configured()) return json({ error: 'Strava is not configured.' }, 503);
      const body = await readJson(request);
      const state = String(body.state || '');
      if (!STATE_PATTERN.test(state)) return json({ error: 'Invalid Strava state.' }, 400);
      const pending = await store.consumeState(hash(state), uid, now());
      if (!pending) return json({ error: 'Strava authorization expired or already used.' }, 400);
      if (pending.denied || !pending.code) return json({ error: 'Strava authorization was cancelled.' }, 400);
      if(pending.previewOptIn){
        if(!previewEnabled())return previewDisabled();
        const existing=await store.getConnection(uid);
        if(!existing?.athlete?.id||String(existing.athlete.id)!==pending.expectedAthleteId||!hasScope(existing.scope,'activity:write'))return json({error:'Connect the same Strava account before enabling preview.'},400);
      }
      const response = await fetchImpl('https://www.strava.com/oauth/token', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: config.clientId, client_secret: config.clientSecret,
          code: pending.code, grant_type: 'authorization_code' }),
      });
      if (!response.ok) return json({ error: 'Strava could not complete authorization.' }, 502);
      const token = await response.json();
      if (!token.access_token || !token.refresh_token || !Number.isFinite(token.expires_at)) {
        return json({ error: 'Strava returned an invalid token response.' }, 502);
      }
      const scope = (pending.previewOptIn || pending.syncOptIn || pending.routesOptIn) && typeof token.scope==='string' && token.scope.trim() ? token.scope : pending.scope || String(token.scope || '');
      let routeConnection=null;
      if(pending.routesOptIn){
        routeConnection=await store.getConnection(uid);
        if(!routeConnection||String(routeConnection.athlete?.id)!==pending.expectedAthleteId||
          String(token.athlete?.id)!==pending.expectedAthleteId||routeConnection.syncConsentVersion!==SYNC_CONSENT||
          !hasScope(scope,'read_all')||!hasScope(scope,'activity:read_all'))
          return json({error:'Authorize saved routes with the same Strava account and retain ride access.'},400);
      }
      if (pending.previewOptIn && (String(token.athlete?.id||'')!==pending.expectedAthleteId || !hasScope(scope,'activity:write'))) {
        return json({error:'Preview approval must use your connected Strava account and retain upload permission.'},400);
      }
      if (pending.syncOptIn && (!token.athlete?.id || !hasScope(scope,'activity:read_all') ||
          (pending.expectedAthleteId && String(token.athlete.id)!==pending.expectedAthleteId)))
        return json({error:'Authorize full activity read access using the same Strava account.'},400);
      const previewConsented=Boolean(pending.previewOptIn&&previewEnabled()&&canRead(scope));
      await store.saveConnection(uid, { ...(routeConnection||{}),accessToken: token.access_token, refreshToken: token.refresh_token,
        expiresAt: token.expires_at, scope,
        athlete: token.athlete ? { id: token.athlete.id, firstname: token.athlete.firstname || '',
          lastname: token.athlete.lastname || '' } : null,
        ...(previewConsented?{previewConsentAt:now(),previewConsentVersion:PREVIEW_CONSENT}:{}),
        ...(pending.syncOptIn?{syncConsentAt:now(),syncConsentVersion:SYNC_CONSENT,
          ...(pending.mapOptIn?{mapConsentAt:now(),mapConsentVersion:MAP_CONSENT}:{})}:{}) });
      return json({ connected: true, ...(pending.previewOptIn?{previewConsented}:{}), ...(pending.syncOptIn?{syncEnabled:true}:{}) });
    }

    if (route === 'status' && request.method === 'GET') {
      const connection = await store.getConnection(uid);
      const progress=connection?.syncConsentVersion===SYNC_CONSENT&&store.getSyncSummary?await store.getSyncSummary(uid):null;
      const includeCounts=url.searchParams.get('counts')!=='0';
      let counts=null;
      if(includeCounts&&typeof store.getArchiveCounts==='function')try{counts=await store.getArchiveCounts(uid);}catch{counts=null;}
      return json({ connected: Boolean(connection),...(!includeCounts?{countsDeferred:true}:{}),archiveRideCount:Number.isSafeInteger(counts?.total)?counts.total:null,stravaRideCount:Number.isSafeInteger(counts?.strava)?counts.strava:null, athlete: connection?.athlete || null,
        scope: connection?.scope || null, configured: configured(),syncAvailable:syncAvailable(),syncEnabled:syncAvailable()&&connection?.syncConsentVersion===SYNC_CONSENT&&hasScope(connection.scope,'activity:read_all'),mapEnabled:validMapConsent(connection,SYNC_CONSENT),syncFirstYear:progress?.firstYear||null,syncCompletedYears:progress?.completedYears||[],syncLastCompletedAt:progress?.lastCompletedAt||null,syncRetryAt:progress?.retryAt>now()?progress.retryAt:null,previewAvailable:previewEnabled(),previewConsented:previewEnabled()&&consented(connection),...(previewEnabled()&&consented(connection)?{previewLastSuccessfulAt:connection.previewLastSuccessfulAt||null,previewNextCheckAt:connection.previewNotBefore||null}:{}) });
    }
    if(route==='detail-consent'&&['GET','POST'].includes(request.method)){
      const connection=await store.getConnection(uid);
      if(request.method==='GET')return json({enabled:validDetailConsent(connection,SYNC_CONSENT),
        canEnable:Boolean(connection?.syncConsentVersion===SYNC_CONSENT&&hasScope(connection.scope,'activity:read_all'))});
      const body=await readJson(request,4096);
      if(body.consentVersion!==DETAIL_CONSENT||typeof body.enabled!=='boolean'||typeof store.setDetailConsent!=='function')return json({error:'Detail consent required.'},400);
      if(!await store.setDetailConsent(uid,body.enabled,DETAIL_CONSENT,now(),SYNC_CONSENT))return json({error:'Enable Strava ride sync first.'},403);
      return json({enabled:body.enabled});
    }
    if(['enable-map','disable-map'].includes(route)&&request.method==='POST'){
      const body=await readJson(request,4096);
      if(body.consentVersion!==MAP_CONSENT||typeof store.setMapConsent!=='function')return json({error:'Map consent required.'},400);
      const enabled=route==='enable-map';
      if(!await store.setMapConsent(uid,enabled,MAP_CONSENT,now(),SYNC_CONSENT))return json({error:'Enable Strava ride sync first.'},403);
      return json({mapEnabled:enabled});
    }
    if(route==='map-page'&&request.method==='GET'){
      const connection=await store.getConnection(uid);
      if(!validMapConsent(connection,SYNC_CONSENT))return json({error:'Enable the Strava route map first.'},403);
        let token;
        try{token=await accessToken({uid,store,config,fetchImpl,now});}
        catch(error){if(error instanceof StravaRevokedError)return json({error:'Reconnect Strava.'},401);throw error;}
      const response=await fetchMapPage({params:url.searchParams,now:now(),connection,token,fetchImpl});
      // Recheck permission after the network request, including account changes.
      const current=await store.getConnection(uid);
      if(!validMapConsent(current,SYNC_CONSENT)||current.mapConsentAt!==connection.mapConsentAt||
          String(current.athlete.id)!==String(connection.athlete.id))return json({error:'Map permission changed.'},403);
      return response;
    }
    if(['saved-routes','saved-route'].includes(route)&&request.method==='GET'){
      const connection=await store.getConnection(uid);
      if(connection?.syncConsentVersion!==SYNC_CONSENT)return json({error:'connect_strava_first'},403);
      if(!canReadSavedRoutes(connection))return json({error:'route_scope_required'},403);
      const page=route==='saved-routes'?Number(url.searchParams.get('page')||1):1;
      const id=route==='saved-route'?url.searchParams.get('id'):null;
      if(route==='saved-route'&&!/^[1-9]\d{0,29}$/.test(id||''))return json({error:'invalid_request'},400);
      let token;
      try{token=await accessToken({uid,store,config,fetchImpl,now});}
      catch(error){if(error instanceof StravaRevokedError)return json({error:'reconnect_required'},401);throw error;}
      const response=await fetchSavedRoutes({connection,token,page,id,fetchImpl,now:now()});
      const current=await store.getConnection(uid);
      if(current?.syncConsentVersion!==SYNC_CONSENT||!canReadSavedRoutes(current)||
          String(current.athlete.id)!==String(connection.athlete.id)||current.syncConsentAt!==connection.syncConsentAt)
        return json({error:'route_access_changed'},403);
      return response;
    }
    if(route==='logout'&&request.method==='POST')return json({signedOut:true});
    if(route==='deauthorize'&&request.method==='POST'){
      if(!await store.getConnection(uid))return json({connected:false});
      let token=null;
      try{token=await accessToken({uid,store,config,fetchImpl,now});}
      catch(error){if(!(error instanceof StravaRevokedError))throw error;}
      if(token){
        // Strava's documented revocation endpoint. Tokens never leave the server.
        const response=await fetchImpl('https://www.strava.com/oauth/deauthorize',{method:'POST',
          headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({access_token:token}),signal:AbortSignal.timeout(10000)});
        if(!response.ok&&response.status!==401)return json({error:'Strava could not revoke access.'},502);
      }
      await store.deleteConnection(uid);return json({connected:false});
    }
    if((route==='activities'||route==='activity-detail')&&request.method==='GET'){
      const c=await store.getConnection(uid);
      if(c?.syncConsentVersion!==SYNC_CONSENT||!hasScope(c.scope,'activity:read_all'))return json({error:'Enable ride sync first.'},403);
      const withPlaces=detailId&&url.searchParams.get('places')==='1';
      const withEnrichment=detailId&&url.searchParams.get('enrichment')==='1';
      const withStreams=detailId&&url.searchParams.get('streams')==='1';
      if((withPlaces||withEnrichment||withStreams)&&!validDetailConsent(c,SYNC_CONSENT))return json({error:'Allow extended ride details first.'},403);
      const token=await accessToken({uid,store,config,fetchImpl,now});
      const endpoint=new URL('https://www.strava.com/api/v3/'+(detailId?'activities/'+detailId:'athlete/activities'));
      if(!detailId){const page=Number(url.searchParams.get('page')||1);if(!Number.isSafeInteger(page)||page<1||page>10000)return json({error:'Invalid page.'},400);endpoint.search=new URLSearchParams({page:String(page),per_page:'200'});}
      const response=await fetchImpl(endpoint,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
      if(response.status===429){
        const limits=extractRateLimits(response.headers),at=now(),daily=Number.isFinite(limits.readLimitDaily)&&Number.isFinite(limits.readUsageDaily)&&limits.readUsageDaily>=limits.readLimitDaily;
        const header=response.headers.get('Retry-After'),seconds=header&&Number.isFinite(Number(header))?Number(header):(Date.parse(header||'')-at)/1000;
        const retryAfter=Math.ceil(Math.max(1,Number.isFinite(seconds)&&seconds>0?seconds:daily?((Math.floor(at/86400000)+1)*86400000-at)/1000:900));
        return json({error:'Strava rate limit reached.'},429,{'Retry-After':String(retryAfter)});
      }
      if(detailId&&response.status===404)return json({error:'Own activity unavailable.'},404);
      if(!response.ok)return json({error:'Strava request failed.'},502);
      const raw=parseStravaJson(await response.text());
      const safe=row=>{const p=planApiRide(row,c.athlete.id);return p?JSON.parse(p.header.summaryJson):null;};
      const activity=detailId?safe(raw):null;
      if(activity&&withEnrichment)activity.stravaDetailMetadata=selectedStravaMetadata(raw);
      const stillAuthorized=async()=>{
        const current=await store.getConnection(uid);
        return current?.syncConsentVersion===SYNC_CONSENT&&current.syncConsentAt===c.syncConsentAt&&
          hasScope(current.scope,'activity:read_all')&&String(current.athlete?.id)===String(c.athlete?.id)&&
          (!(withPlaces||withEnrichment||withStreams)||validDetailConsent(current,SYNC_CONSENT)&&current.detailConsentAt===c.detailConsentAt);
      };
      if(withPlaces&&!withStreams){
        if(!activity||activity.id!=='strava-export-'+detailId||activity.rideType!=='outdoor')return json({error:'Own outdoor activity unavailable.'},404);
        // Location streams remain server-side. Return only up to three
        // checkpoints for this selected owner's ride, without persistence.
        let locations=null;
        try{locations=await fetchStravaLocationStreams(token,detailId,fetchImpl);}catch{}
        if(!await stillAuthorized())return json({error:'Strava permission changed.'},403);
        return json({activity,locations:stravaActivityCheckpoints(raw,locations),rateLimit:extractRateLimits(response.headers)});
      }
      if(withStreams&&!activity)return json({error:'Own activity unavailable.'},404);
      if(withStreams&&activity){
        const includeLocation=Boolean(withPlaces&&activity.rideType==='outdoor');
        const streams=await fetchStravaActivityDetailAndStreams(token,detailId,fetchImpl,includeLocation);
        if(streams.status===429)return json({error:'Strava rate limit reached.'},429);
        if(!streams.ok&&streams.status!==404)return json({error:'Strava streams unavailable.'},502);
        const rawStreams=streams.ok?await streams.json():null;
        const measurements=sanitizeStravaStreams(rawStreams);
        if(!await stillAuthorized())return json({error:'Strava permission changed.'},403);
        // Strava can supply estimated watts without a power meter. Zone and
        // interval analyses require a confirmed device measurement.
        if(raw.device_watts!==true)delete measurements.watts;
        return json({activity,streams:measurements,...(withPlaces?{locations:includeLocation?stravaActivityCheckpoints(raw,rawStreams):[]}:{}),rateLimit:extractRateLimits(streams.headers)});
      }
      return json(detailId?{activity,rateLimit:extractRateLimits(response.headers)}:{activities:Array.isArray(raw)?raw.map(safe).filter(Boolean):[],hasMore:Array.isArray(raw)&&raw.length===200,rateLimit:extractRateLimits(response.headers)});
    }
    if (route === 'sync-page' && request.method === 'POST') {
      const body=await readJson(request,4096);
      return createSyncPageHandler({store,fetchImpl,now,tokenFor:()=>accessToken({uid,store,config,fetchImpl,now})})(uid,body);
    }
    if (route === 'disable-sync' && request.method === 'POST') {
      if(typeof store.disableSync!=='function')return json({error:'Could not disable sync.'},503);
      await store.disableSync(uid);
      return json({syncEnabled:false});
    }
    if(route==='sync-reviews'&&request.method==='GET'){
      if(!store.getSyncReviews)return json({error:'Reviews unavailable.'},503);
      return json({reviews:await store.getSyncReviews(uid)});
    }
    if (route === 'enrichment' && (request.method === 'GET' || request.method === 'POST')) {
      // Durable per-ride enrichment of the signed-in owner only (uid from the verified token).
      if (identity.firebase?.sign_in_provider === 'anonymous') return json({ error: 'Sign in with an account first.' }, 401);
      if (request.method === 'GET') {
        if(url.searchParams.has('rideId')){
          const id=url.searchParams.get('rideId');
          if(url.searchParams.size!==1||!ENRICHMENT_RIDE_ID.test(id||''))return json({error:'Invalid ride ID.'},400);
          if(typeof store.readEnrichment!=='function')return json({error:'Enrichment storage unavailable.'},503);
          return json({entry:await store.readEnrichment(uid,id)});
        }
        if (typeof store.listEnrichment !== 'function') return json({ error: 'Enrichment storage unavailable.' }, 503);
        const cursor = url.searchParams.get('cursor');
        if (cursor !== null && (!cursor || cursor.length>1500 || /[\/\u0000-\u001f]/.test(cursor))) return json({ error: 'Invalid cursor.' }, 400);
        const limitParam = Number(url.searchParams.get('limit'));
        const limit = Number.isSafeInteger(limitParam) && limitParam > 0 ? Math.min(limitParam, ENRICHMENT_PAGE_SIZE) : ENRICHMENT_PAGE_SIZE;
        const page = await store.listEnrichment(uid, { cursor, limit });
        return json({ entries: page.entries, nextCursor: page.nextCursor ?? null });
      }
      if (!isAllowedRequestOrigin(request.headers.get('origin'), config.appOrigin)) return json({ error: 'Origin not allowed.' }, 403);
      if (typeof store.saveEnrichment !== 'function') return json({ error: 'Enrichment storage unavailable.' }, 503);
      let body;
      try { body = await readJson(request, 3_000_000); } catch { return json({ error: 'Invalid enrichment request.' }, 400); }
      const rawEntries = Array.isArray(body?.entries) ? body.entries : [];
      const rawDeleted = Array.isArray(body?.deleted) ? body.deleted : [];
      if (rawEntries.length > ENRICHMENT_MAX_SAVE || rawDeleted.length > 400) return json({ error: 'Enrichment batch too large.' }, 413);
      const entries = rawEntries.map(normalizeEnrichmentEntry);
      if (entries.some(e => e === null)) return json({ error: 'Invalid enrichment entry.' }, 400);
      const deleted = rawDeleted.filter(id => typeof id === 'string' && ENRICHMENT_RIDE_ID.test(id));
      if (deleted.length !== rawDeleted.length) return json({ error: 'Invalid ride ID.' }, 400);
      const result = entries.length ? await store.saveEnrichment(uid, entries) : { saved: 0, kept: 0 };
      const removed = deleted.length && typeof store.deleteEnrichment === 'function' ? await store.deleteEnrichment(uid, deleted) : 0;
      return json({ saved: result.saved, kept: result.kept, deleted: removed });
    }
    if (route === 'disconnect' && request.method === 'POST') {
      await store.deleteConnection(uid);
      return json({ connected: false });
    }

    if (route === 'disable-preview' && request.method === 'POST') {
      if (typeof store.disablePreview !== 'function') return json({error:'Could not disable Strava preview.'},503);
      await store.disablePreview(uid); // No activity data have ever been stored; preserve upload credentials.
      return json({previewConsented:false});
    }

    if (route === 'recent-preview' && request.method === 'POST') {
      if (!previewEnabled()) return previewDisabled();
      const body=await readJson(request,180000),after=body.after,before=body.before??Math.floor(now()/1000),excludeIds=body.excludeIds??[],nativeRideIds=body.nativeRideIds??[];
      if(!Number.isSafeInteger(after)||!Number.isSafeInteger(before)||after<=0||after>=before||before>now()/1000||before-after>367*86400||!Array.isArray(excludeIds)||excludeIds.length>2000||excludeIds.some(id=>typeof id!=='string'||!/^\d{1,20}$/.test(id))||!Array.isArray(nativeRideIds)||nativeRideIds.length>1000||nativeRideIds.some(id=>typeof id!=='string'||!RIDE_ID_PATTERN.test(id)||id.startsWith('strava-export-')))return json({error:'A valid bounded preview range is required.'},400);
      const excluded=new Set(excludeIds);
      const connection=await store.getConnection(uid);
      if (!consented(connection)||!connection.athlete?.id) return json({error:'Authorize Strava activity preview first.'},403);
      if(typeof store.reservePreview!=='function'||typeof store.deferPreview!=='function')return json({error:'Strava preview is unavailable.'},503);
      const reserved=await store.reservePreview(uid,now(),connection.previewConsentAt);
      if(!reserved.allowed)return retryResponse(reserved.retryAfter||PREVIEW_COOLDOWN_MS/1000);
      if(nativeRideIds.length){
        if(typeof store.getUploadedActivityIds!=='function')return json({error:'Could not check the ride archive upload mappings. No preview performed.'},503);
        try{const ids=await store.getUploadedActivityIds(uid,[...new Set(nativeRideIds)]);if(!Array.isArray(ids)||ids.length>nativeRideIds.length||ids.some(id=>typeof id!=='string'||!/^\d{1,20}$/.test(id)))throw Error('Invalid upload mappings');for(const id of ids)excluded.add(id);}
        catch{return json({error:'Could not check the ride archive upload mappings. No preview performed.'},503);}
      }
      let token;
      try{token=await accessToken({uid,store,config,fetchImpl,now});}catch{return json({error:'Could not access Strava. Reconnect before trying again.'},400);}
      // Owner endpoint only; bounded pagination; no raw records are written to storage.
      const seen=new Set(),recent=[];let complete=false;
      for(let page=1;page<=PREVIEW_MAX_PAGES;page++){
        const authorized=await store.getConnection(uid);if(!consented(authorized)||authorized.previewConsentAt!==connection.previewConsentAt)return json({error:'Strava preview authorization was withdrawn.'},403);
        const endpoint=new URL('https://www.strava.com/api/v3/athlete/activities');endpoint.search=new URLSearchParams({after:String(after),before:String(before),page:String(page),per_page:String(PREVIEW_PAGE_SIZE)}).toString();
        let response;try{response=await fetchImpl(endpoint.toString(),{headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(10000)});}catch{return json({error:'Could not check Strava. Try again later.'},502);}
        if(response.status===429){const retryAfter=cooldownSeconds(response.headers.get('Retry-After'),now());await store.deferPreview(uid,now()+retryAfter*1000,connection.previewConsentAt);return retryResponse(retryAfter);}
        if(response.status===401||response.status===403){await store.disablePreview(uid,connection.previewConsentAt);return json({error:'Strava preview authorization was withdrawn.'},403);}
        if(!response.ok)return json({error:'Could not check Strava. Try again later.'},502);
        const rows=await response.json().catch(()=>null);if(!Array.isArray(rows)||rows.length>PREVIEW_PAGE_SIZE)return json({error:'Unexpected Strava response.'},502);
        for(const row of rows){
          if(row?.athlete?.id!=null&&String(row.athlete.id)!==String(connection.athlete.id))continue;
          const kind=row?.sport_type||row?.type,started=Date.parse(row?.start_date||''),id=String(row?.id??'');
          if(!cyclingTypes.has(kind)||!Number.isFinite(started)||started<=after*1000||started>=before*1000||!id||seen.has(id)||excluded.has(id))continue;
          seen.add(id);recent.push({startedAt:new Date(started).toISOString(),sportType:kind});
        }
        if(rows.length<PREVIEW_PAGE_SIZE){complete=true;break;}
      }
      const current=await store.getConnection(uid);if(!consented(current)||current.previewConsentAt!==connection.previewConsentAt)return json({error:'Strava preview authorization was withdrawn.'},403);
      if(typeof store.recordPreviewSuccess==='function'&&!await store.recordPreviewSuccess(uid,now(),connection.previewConsentAt))return json({error:'Strava preview authorization was withdrawn.'},403);
      recent.sort((a,b)=>b.startedAt.localeCompare(a.startedAt));
      return json({count:recent.length,complete,activities:recent.slice(0,20)});
    }

    if (route === 'upload' && request.method === 'POST') {
      const { id, name, tcx, virtualRoute } = await readJson(request);
      if (typeof id !== 'string' || !RIDE_ID_PATTERN.test(id) || !validTcx(tcx)) {
        return json({ error: 'Invalid ride upload.' }, 400);
      }
      const scope = (await store.getConnection(uid))?.scope || '';
      if (!scope.split(/[ ,]+/).includes('activity:write')) return json({ error: 'Connect Strava and allow activity uploads first.' }, 400);
      const mappedSahara = virtualRoute===SAHARA_VIRTUAL_ROUTE;
      if (mappedSahara) {
        if(!validSaharaTcx(tcx,virtualRoute)||typeof store.getNativeVirtualMapTcx!=='function')
          return json({error:'Invalid projected virtual route.'},400);
        const ownerTcx=await store.getNativeVirtualMapTcx(uid,id);
        if(!ownerTcx||ownerTcx!==tcx)return json({error:'Saved owner virtual trace or map permission could not be verified. Wait for cloud save and retry.'},403);
      } else if(virtualRoute!==undefined||ordinaryTcxHasCoordinates(tcx)) {
        return json({error:'Unexpected or unverified coordinates in native ride export.'},400);
      }
      const prior = await store.getUpload(uid, id);
      if (prior) return json(prior);
      const reservation = await store.reserveUpload(uid, id, { status: 'submitting', createdAt: now() });
      if (!reservation.created) return json(reservation.upload);
      let token;
      try { token = await accessToken({ uid, store, config, fetchImpl, now }); }
      catch (error) {
        await store.deleteUpload(uid, id);
        return json({ error: error.message }, 400);
      }
      const form = new FormData();
      form.set('file', new Blob([tcx], { type: 'application/vnd.garmin.tcx+xml' }), 'ride.tcx');
      form.set('data_type', 'tcx'); form.set('sport_type', 'VirtualRide');
      if (mappedSahara) form.set('description', 'vRide virtual route (Sahara map projection). Map coordinates are simulated, not the rider\'s physical location. Not an outdoor activity.');
      else form.set('trainer', '1');
      form.set('external_id', `vride-${uid}-${id}`); form.set('name', String(name || 'VRide').slice(0, 120));
      let response;
      try { response = await fetchImpl('https://www.strava.com/api/v3/uploads', {
        method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form,
      }); }
      catch {
        const unknown = { status: 'unknown', error: 'Connection lost during upload. Check Strava before trying again.' };
        await store.saveUpload(uid, id, unknown);
        return json(unknown);
      }
      if (!response.ok) {
        await store.deleteUpload(uid, id);
        return json({ error: `Strava rejected the upload (HTTP ${response.status}).` }, 502);
      }
      const result = await response.json();
      const upload = { uploadId: String(result.id_str || result.id || ''), status: result.status || 'Processing',
        error: result.error || null, activityId: result.activity_id || null };
      await store.saveUpload(uid, id, upload);
      return json(upload);
    }

    if (route === 'upload-status' && request.method === 'GET') {
      const id = url.searchParams.get('id') || '';
      if (!RIDE_ID_PATTERN.test(id)) return json({ error: 'Invalid ride ID.' }, 400);
      const upload = await store.getUpload(uid, id);
      if (!upload) return json({ error: 'Upload not found.' }, 404);
      if (!upload.uploadId || upload.activityId || upload.error) return json(upload);
      let token;
      try { token = await accessToken({ uid, store, config, fetchImpl, now }); }
      catch (error) { return json({ error: error.message }, 400); }
      const response = await fetchImpl(`https://www.strava.com/api/v3/uploads/${encodeURIComponent(upload.uploadId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) return json({ error: `Could not check Strava upload (HTTP ${response.status}).` }, 502);
      const result = await response.json();
      const updated = { ...upload, status: result.status || 'Processing', error: result.error || null,
        activityId: result.activity_id || null };
      await store.saveUpload(uid, id, updated);
      return json(updated);
    }
    return json({ error: 'Not found.' }, 404);
  };
}
