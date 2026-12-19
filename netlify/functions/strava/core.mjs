import { createHash, randomBytes } from 'node:crypto';

export const STATE_TTL_MS = 10 * 60 * 1000;
export const MAX_TCX_CHARS = 900_000;
const STATE_PATTERN = /^[a-f0-9]{64}$/;
const RIDE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,100}$/;
const hash = value => createHash('sha256').update(value).digest('hex');
const json = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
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
  if (connection.expiresAt > now() / 1000 + 60) return connection.accessToken;
  if (store.refreshConnection) {
    return store.refreshConnection(uid, async refreshToken => {
      const response = await fetchImpl('https://www.strava.com/oauth/token', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: config.clientId, client_secret: config.clientSecret,
          grant_type: 'refresh_token', refresh_token: refreshToken }),
      });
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

  return async function handler(request) {
    const url = new URL(request.url);
    const route = url.pathname.replace(/\/$/, '').split('/').slice(-1)[0];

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
    let uid;
    try { uid = (await verifyIdToken(bearer, true)).uid; }
    catch { return json({ error: 'Sign in first.' }, 401); }
    if (!uid) return json({ error: 'Sign in first.' }, 401);

    if (route === 'start' && request.method === 'POST') {
      if (!configured()) return json({ error: 'Strava is not configured.' }, 503);
      const state = randomBytes(32).toString('hex');
      const stateId = hash(state);
      await store.createState(stateId, { uid, expiresAt: now() + STATE_TTL_MS, callbackReceived: false });
      const authorization = new URL('https://www.strava.com/oauth/authorize');
      authorization.search = new URLSearchParams({ client_id: String(config.clientId),
        redirect_uri: config.callbackUrl, response_type: 'code', approval_prompt: 'auto',
        scope: 'read,activity:write', state }).toString();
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
      await store.saveConnection(uid, { accessToken: token.access_token, refreshToken: token.refresh_token,
        expiresAt: token.expires_at, scope: pending.scope || String(token.scope || ''),
        athlete: token.athlete ? { id: token.athlete.id, firstname: token.athlete.firstname || '',
          lastname: token.athlete.lastname || '' } : null });
      return json({ connected: true });
    }

    if (route === 'status' && request.method === 'GET') {
      const connection = await store.getConnection(uid);
      return json({ connected: Boolean(connection), athlete: connection?.athlete || null,
        scope: connection?.scope || null, configured: configured() });
    }
    if (route === 'disconnect' && request.method === 'POST') {
      await store.deleteConnection(uid);
      return json({ connected: false });
    }

    if (route === 'upload' && request.method === 'POST') {
      const { id, name, tcx, virtualRoute } = await readJson(request);
      if (typeof id !== 'string' || !RIDE_ID_PATTERN.test(id) || !validTcx(tcx)) {
        return json({ error: 'Invalid ride upload.' }, 400);
      }
      const scope = (await store.getConnection(uid))?.scope || '';
      if (!scope.split(/[ ,]+/).includes('activity:write')) return json({ error: 'Connect Strava and allow activity uploads first.' }, 400);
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
      const mappedSahara = virtualRoute === 'sahara-dunes-v1' && (tcx.match(/<Position><LatitudeDegrees>/g)?.length || 0) >= 2;
      if (mappedSahara) form.set('description', 'vRide Sahara Dunes. Virtual route; map coordinates are simulated, not the rider\'s physical location.');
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
