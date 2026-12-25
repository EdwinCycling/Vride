import { createHash } from 'node:crypto';
import { checkStravaActivity, extractRateLimits, fetchStravaActivitiesPage } from './stravaApi.mjs';

export const SYNC_CONSENT = 'strava-own-ride-sync-v1';
const cycling = new Set(['Ride','VirtualRide','MountainBikeRide','GravelRide','EBikeRide','EMountainBikeRide','Handcycle','Velomobile']);
const hash = text => createHash('sha256').update(text).digest('hex');
const number = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
// Strava estimates power without a meter. Only measured power is sensor data; otherwise null.
const measured = (row, v) => row?.device_watts === true ? number(v) : null;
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
    summaryMetrics: {averagePower:measured(row,row.average_watts), maximumPower:measured(row,row.max_watts),
      averageSpeedKmh:number(row.average_speed) === null ? null : row.average_speed * 3.6,
      maximumSpeedKmh:number(row.max_speed) === null ? null : row.max_speed * 3.6,
      averageCadence:number(row.average_cadence) || null, maximumCadence:null,
      averageHeartRate:checked.averageHeartRate>0?checked.averageHeartRate:null, maximumHeartRate:checked.maxHeartRate>0?checked.maxHeartRate:null,
      weightedAveragePower:measured(row,row.weighted_average_watts),
      ...(number(row.suffer_score)!==null?{sufferScore:number(row.suffer_score)}:{}),
      ...(number(row.pr_count)!==null?{prCount:number(row.pr_count)}:{}),
      ...(number(row.kudos_count)!==null?{kudosCount:number(row.kudos_count)}:{})},
    ...(Number.isSafeInteger(row.athlete_count)&&row.athlete_count>0?{groupSize:row.athlete_count}:{}),
    stravaApi: {sportType:kind, summaryOnly:true, powerEstimated: row.device_watts !== true && number(row.average_watts) !== null}
  };
  const summaryJson = stable(summary);
  return {id:summary.id, header:{schemaVersion:1,source:'strava-api',externalId:id,rideType:summary.rideType,
    calendarYear:Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'Europe/Amsterdam'}).format(new Date(start))),
    startEpochMs:start,summaryJson,sampleCount:0,chunkCount:0,payloadHash:hash(summaryJson+'\n'),migrationId:''}};
}

export const SYNC_ZONE = 'Europe/Amsterdam';
export const SYNC_MODES = new Set(['full','year','incremental']);
// Incremental checks re-read the last 14 days so renamed/edited recent rides are reconciled.
const DAY_MS = 86400000, OVERLAP_MS = 14 * DAY_MS, PAGE_SIZE = 200;
export class StravaRevokedError extends Error {}

/** Local midnight on 1 January in the archive zone, as epoch milliseconds. */
export function yearStartMs(year, timeZone = SYNC_ZONE) {
  const guess = Date.UTC(year, 0, 1);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
    .formatToParts(new Date(guess)).map(p => [p.type, p.value]));
  const local = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  return guess - (local - guess);
}
export const currentYear = (at, timeZone = SYNC_ZONE) =>
  Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone }).format(new Date(at)));

/**
 * Validates the requested scan. `full` scans every activity, `year` one calendar
 * year and `incremental` (startup) only rides after the last synced ride.
 */
export function parseSyncRequest(body, at) {
  const mode = body?.mode === undefined ? 'full' : body.mode;
  if (!SYNC_MODES.has(mode)) return null;
  if (mode !== 'year') return body?.year === undefined || body?.year === null ? { mode, key: mode, year: null } : null;
  const year = body?.year;
  if (!Number.isInteger(year) || year < 2000 || year > currentYear(at)) return null;
  return { mode, key: 'year-' + year, year };
}

/** The Strava window (epoch seconds) for a new checkpoint. */
export function syncWindow(request, state, at) {
  const nowSec = Math.floor(at / 1000);
  if (request.mode === 'year') {
    const after = Math.floor(yearStartMs(request.year) / 1000) - 1;
    const before = Math.min(Math.floor(yearStartMs(request.year + 1) / 1000), nowSec);
    return { after, before };
  }
  if (request.mode === 'incremental') {
    // Small overlap so late uploads near the watermark are seen; IDs dedupe them.
    const mark = Number.isSafeInteger(state?.latestStartMs) && state.latestStartMs > 0
      ? state.latestStartMs - OVERLAP_MS : yearStartMs(currentYear(at));
    return { after: Math.max(0, Math.min(Math.floor(mark / 1000), nowSec - 1)), before: nowSec };
  }
  return { after: null, before: nowSec };
}

function retryFromLimits(limits, response, at) {
  const daily = limits.readLimitDaily !== null && limits.readUsageDaily !== null && limits.readUsageDaily >= limits.readLimitDaily;
  const nextQuarter = (Math.floor(at / 900000) + 1) * 900000;
  const nextDay = (Math.floor(at / DAY_MS) + 1) * DAY_MS;
  const retryHeader = Number(response?.headers?.get('Retry-After'));
  return Math.max(daily ? nextDay : nextQuarter, Number.isFinite(retryHeader) && retryHeader > 0 ? at + retryHeader * 1000 : 0);
}

const noStore = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const reply = (body, status = 200) => Response.json(body, { status, headers: noStore });

/** Default wall-clock budget per invocation; stays well below Netlify's 10 s function limit. */
export const SYNC_TIME_BUDGET_MS = 7000;
const HEADER_BATCH = 50;

/** Error text for debug output with any credential-looking fragment removed. */
export function safeErrorText(error) {
  const raw = String(error?.message || error || 'Unknown error');
  return raw.replace(/Bearer\s+[^\s"']+/gi, 'Bearer [redacted]')
    .replace(/\b(access_token|refresh_token|client_secret|code|token)(["'=:\s]+)[^\s&"',}]+/gi, '$1$2[redacted]')
    .replace(/[A-Za-z0-9_-]{32,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[redacted-jwt]')
    .slice(0, 300);
}

/**
 * One Strava list page per request. Debug data (phase, counts, page, last
 * activity ID, Strava status and rate-limit headers, elapsed time) is returned
 * with every response; it never contains tokens or secrets.
 * When the time budget runs out while saving, the checkpoint is not advanced and
 * the response says `partial: true, hasMore: true`; the next request re-reads the
 * same page and already saved rides count as existing (idempotent resume).
 */
export function createSyncPageHandler({ store, fetchImpl, tokenFor, now = Date.now, clock = Date.now, budgetMs = SYNC_TIME_BUDGET_MS }) {
  return async function syncPage(uid, body) {
    const at = now(), t0 = clock();
    const debug = { phase: 'connection', mode: null, year: null, page: null, before: null, after: null, rows: 0, cycling: 0,
      added: 0, updated: 0, existing: 0, review: 0, skipped: 0, deleted: 0, failed: 0, batches: 0, firstActivityId: null, lastActivityId: null,
      lastSavedActivityId: null, stravaStatus: null, rateLimit: null, partial: false, budgetMs, elapsedMs: 0 };
    const out = (payload, status = 200) => { debug.elapsedMs = clock() - t0; return reply({ ...payload, debug }, status); };
    try {
      const connection = await store.getConnection(uid);
      if (!connection?.athlete?.id || connection.syncConsentVersion !== SYNC_CONSENT ||
          !String(connection.scope || '').split(/[ ,]+/).includes('activity:read_all'))
        return out({ error: 'Enable Strava ride sync first.' }, 403);
      debug.phase = 'validate';
      const request = parseSyncRequest(body, at);
      if (!request) return out({ error: 'Invalid sync request.' }, 400);
      debug.mode = request.mode; debug.year = request.year;
      const athleteId = String(connection.athlete.id), consentAt = connection.syncConsentAt;
      debug.phase = 'sync-state';
      const state = await store.getSyncState(uid, athleteId, consentAt);
      // One rate-limit pause for all modes: never call Strava again before it ends.
      if (state.retryAt > at) return out({ error: 'Strava rate limit reached. Resume after the waiting period.', retryAt: state.retryAt, mode: request.mode }, 429);
      debug.phase = 'checkpoint';
      const checkpoint = await store.getSyncCheckpoint(uid, request.key, { athleteId, consentAt, page: 1, ...syncWindow(request, state, at) });
      const { page, before } = checkpoint, after = checkpoint.after ?? null;
      debug.page = page; debug.before = before; debug.after = after;
      if (!Number.isSafeInteger(page) || page < 1 || page > 10000 || !Number.isSafeInteger(before) || before <= 0 ||
          before > Math.floor(at / 1000) || (after !== null && (!Number.isSafeInteger(after) || after < 0 || after >= before)))
        return out({ error: 'Invalid sync page.' }, 400);
      debug.phase = 'token';
      let token;
      try { token = await tokenFor(); }
      catch (error) {
        if (!(error instanceof StravaRevokedError)) throw error;
        await store.disableSync(uid);
        return out({ error: 'Strava access was withdrawn. Reconnect Strava to sync again.', revoked: true }, 401);
      }
      debug.phase = 'strava-list';
      let response;
      try { response = await fetchStravaActivitiesPage(token, page, before, fetchImpl, after); }
      catch (error) {
        debug.error = { phase: 'strava-list', name: error?.name || 'Error', message: safeErrorText(error), timeout: error?.name === 'TimeoutError' || error?.name === 'AbortError' };
        return out({ error: 'Strava did not answer in time. Sync can resume.', hasMore: true }, 504);
      }
      token = null;
      const limits = extractRateLimits(response.headers);
      debug.stravaStatus = response.status; debug.rateLimit = limits;
      if (response.status === 429) {
        // Never retried automatically; the checkpoint stays where it was.
        const retryAt = retryFromLimits(limits, response, at);
        await store.deferSync(uid, retryAt);
        return out({ error: 'Strava rate limit reached. Sync can resume later.', retryAt, mode: request.mode }, 429);
      }
      if (response.status === 401) {
        await store.disableSync(uid);
        return out({ error: 'Strava access was withdrawn. Reconnect Strava to sync again.', revoked: true }, 401);
      }
      if (!response.ok) return out({ error: 'Strava could not be read (HTTP ' + response.status + '). Reconnect if access was withdrawn.' }, 502);
      debug.phase = 'strava-parse';
      const rows = parseStravaJson(await response.text());
      if (!Array.isArray(rows) || rows.length > PAGE_SIZE) throw Error('Invalid Strava page.');
      debug.rows = rows.length;
      if (rows.length) { debug.firstActivityId = idString(rows[0]?.id); debug.lastActivityId = idString(rows[rows.length - 1]?.id); }
      debug.phase = 'permission-check';
      const current = await store.getConnection(uid);
      if (current?.syncConsentVersion !== SYNC_CONSENT || String(current.athlete?.id) !== athleteId ||
          current.syncConsentAt !== consentAt) return out({ error: 'Strava sync permission changed.' }, 403);
      // Rides uploaded from vRide to Strava are already in the owner's vRide history.
      debug.phase = 'upload-mappings';
      const uploaded = new Set(await store.getAllUploadedActivityIds(uid));
      const plans = new Map();
      let latestStartMs = null, skipped = 0;
      debug.phase = 'plan';
      for (const row of rows) {
        const plan = planApiRide(row, athleteId);
        if (!plan) { skipped++; continue; }
        latestStartMs = Math.max(latestStartMs ?? 0, plan.header.startEpochMs);
        if (uploaded.has(plan.header.externalId) || String(row.external_id || '').startsWith('vride-' + uid + '-')) { skipped++; continue; }
        plans.set(plan.id, plan.header);
      }
      debug.skipped = skipped; debug.cycling = plans.size;
      let added = 0, updated = 0, review = 0, existing = 0, deleted = 0; const years = new Set();
      const entries = Array.from(plans);
      // Resume inside a page after a time-budget stop, but only when the page
      // still lines up with the saved boundary; otherwise start over (dedupe-safe).
      const offset = Number.isSafeInteger(checkpoint.offset) && checkpoint.offset > 0 && checkpoint.offset < entries.length &&
        entries[checkpoint.offset - 1]?.[1].externalId === checkpoint.offsetId ? checkpoint.offset : 0;
      debug.resumeOffset = offset;
      debug.phase = 'firestore-write';
      for (let i = offset; i < entries.length; i += HEADER_BATCH) {
        // Always save at least one batch so every request makes progress.
        if (i > offset && clock() - t0 > budgetMs) {
          debug.partial = true;
          if (typeof store.setSyncCheckpointOffset === 'function') await store.setSyncCheckpointOffset(uid, checkpoint, i, entries[i - 1][1].externalId);
          break;
        }
        const batch = entries.slice(i, i + HEADER_BATCH);
        let saved;
        try { saved = await store.saveSyncHeaders(uid, batch, consentAt); }
        catch (error) {
          debug.failed = entries.length - i;
          Object.assign(debug, { added, updated, existing, review, deleted });
          debug.error = { phase: 'firestore-write', name: error?.name || 'Error', message: safeErrorText(error), batchStart: i };
          return out({ error: 'Saving rides failed. Sync can resume; saved rides stay saved.', added, review, existing, years: [...years], hasMore: true }, 500);
        }
        added += saved.added; updated += saved.updated || 0; review += saved.review; existing += saved.existing || 0; deleted += saved.deleted || 0;
        for (const year of saved.years) years.add(year);
        debug.batches++; debug.lastSavedActivityId = batch[batch.length - 1][1].externalId;
        Object.assign(debug, { added, updated, existing, review, deleted });
      }
      const planYears = Array.from(plans.values(), h => h.calendarYear);
      const firstYear = planYears.length ? Math.min(...planYears) : null;
      if (debug.partial) {
        // Checkpoint stays on this page; the client calls again right away.
        return out({ mode: request.mode, year: request.year, added, updated, review, existing, deleted, skipped,
          years: [...years], firstYear, done: false, partial: true, hasMore: true, retryAt: null, rateLimit: limits });
      }
      const done = rows.length < PAGE_SIZE;
      debug.phase = 'checkpoint-advance';
      await store.advanceSync(uid, checkpoint, { done, firstYear, latestStartMs, mode: request.mode, year: request.year, at });
      const nextState = await store.getSyncState(uid, athleteId, consentAt);
      let retryAt = null;
      const dailyFull = limits.readLimitDaily !== null && limits.readUsageDaily !== null && limits.readUsageDaily >= limits.readLimitDaily;
      const shortFull = limits.readLimit15Min !== null && limits.readUsage15Min !== null && limits.readUsage15Min >= limits.readLimit15Min;
      if (!done && (dailyFull || shortFull)) {
        retryAt = dailyFull ? (Math.floor(at / DAY_MS) + 1) * DAY_MS : (Math.floor(at / 900000) + 1) * 900000;
        await store.deferSync(uid, retryAt);
      }
      debug.phase = 'done';
      return out({ mode: request.mode, year: request.year, added, updated, review, existing, deleted, skipped,
        years: [...years], firstYear: Number.isInteger(nextState.firstYear) ? nextState.firstYear : firstYear,
        done, hasMore: !done, retryAt, rateLimit: limits });
    } catch (error) {
      if (error instanceof StravaRevokedError) {
        try { await store.disableSync(uid); } catch {}
        return out({ error: 'Strava access was withdrawn. Reconnect Strava to sync again.', revoked: true }, 401);
      }
      debug.error = { phase: debug.phase, name: error?.name || 'Error', message: safeErrorText(error) };
      return out({ error: 'Strava sync failed during ' + debug.phase + '. Sync can resume.', added: debug.added, review: debug.review, existing: debug.existing, hasMore: true }, 500);
    }
  };
}
