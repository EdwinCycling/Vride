/**
 * Strava API v3 client and activity verification procedure.
 *
 * Server-side API helpers adapted for Vride's Netlify Functions.
 *
 * Safeguards:
 * - Strict allowlisted host: https://www.strava.com/api/v3
 * - Validates activity IDs as positive decimal strings (never raw paths)
 * - Excludes `latlng` by default; callers must explicitly request locations
 * - Reads and exposes Strava rate-limit headers safely
 * - Keeps API and user-supplied export provenance distinct
 */

const STRAVA_API_BASE = 'https://www.strava.com/api/v3';
const DECIMAL_ID_PATTERN = /^[1-9][0-9]{0,29}$/;

const CYCLING_SPORT_TYPES = new Set([
  'Ride',
  'VirtualRide',
  'GravelRide',
  'MountainBikeRide',
  'EBikeRide',
  'EMountainBikeRide',
  'Handcycle',
  'Velomobile',
]);

export interface StravaRateLimitInfo {
  limit15Min: number | null;
  usage15Min: number | null;
  limitDaily: number | null;
  usageDaily: number | null;
  readLimit15Min: number | null;
  readUsage15Min: number | null;
  readLimitDaily: number | null;
  readUsageDaily: number | null;
}

export interface ActivityCheckItem {
  code: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface CheckedStravaActivity {
  id: string; // Decimal string to avoid JS float precision loss
  name: string;
  sportType: string;
  activityType: string;
  rideType: 'indoor' | 'outdoor' | 'other';
  startedAt: string | null;
  startedAtLocal: string | null;
  timezone: string | null;
  calendarYear: number | null;
  distanceMeters: number;
  elapsedSeconds: number;
  movingSeconds: number;
  elevationGainMeters: number | null;
  averageSpeedKmh: number | null;
  maxSpeedKmh: number | null;
  averagePower: number | null;
  maxPower: number | null;
  weightedAveragePower: number | null;
  averageCadence: number | null;
  averageHeartRate: number | null;
  maxHeartRate: number | null;
  kilojoules: number | null;
  hasDeviceWatts: boolean;
  hasHeartRate: boolean;
  isTrainer: boolean;
  isManual: boolean;
  isPrivate: boolean;
  isFlagged: boolean;
  gpsStripped: boolean;
  overallStatus: 'pass' | 'warn' | 'fail';
  checks: ActivityCheckItem[];
}

export class StravaApiError extends Error {
  status: number;
  rateLimit: StravaRateLimitInfo;
  retryAfterSeconds: number | null;

  constructor(
    message: string,
    status: number,
    rateLimit: StravaRateLimitInfo,
    retryAfterSeconds: number | null = null
  ) {
    super(message);
    this.name = 'StravaApiError';
    this.status = status;
    this.rateLimit = rateLimit;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function parsePair(header: string | null): [number | null, number | null] {
  if (!header) return [null, null];
  const parts = header.split(',').map((p) => Number(p.trim()));
  return [
    Number.isFinite(parts[0]) ? parts[0] : null,
    Number.isFinite(parts[1]) ? parts[1] : null,
  ];
}

export function extractRateLimits(headers: Headers): StravaRateLimitInfo {
  const [limit15Min, limitDaily] = parsePair(headers.get('x-ratelimit-limit'));
  const [usage15Min, usageDaily] = parsePair(headers.get('x-ratelimit-usage'));
  const [readLimit15Min, readLimitDaily] = parsePair(
    headers.get('x-readratelimit-limit')
  );
  const [readUsage15Min, readUsageDaily] = parsePair(
    headers.get('x-readratelimit-usage')
  );
  return {
    limit15Min,
    usage15Min,
    limitDaily,
    usageDaily,
    readLimit15Min,
    readUsage15Min,
    readLimitDaily,
    readUsageDaily,
  };
}

// Server-only requests. Callers must normalize the response before returning
// or storing it. Location samples are opt-in and must be reduced to checkpoints.
// `after` (epoch seconds, exclusive) narrows the window for year and startup checks.
export async function fetchStravaActivitiesPage(token:string,page:number,before:number,fetchImpl:typeof fetch=fetch,after:number|null=null):Promise<Response> {
  if(!Number.isSafeInteger(page)||page<1||page>10000||!Number.isSafeInteger(before)||before<1)throw Error('Invalid page.');
  if(after!==null&&(!Number.isSafeInteger(after)||after<0||after>=before))throw Error('Invalid page window.');
  const url=new URL(STRAVA_API_BASE+'/athlete/activities');
  url.search=new URLSearchParams({page:String(page),before:String(before),...(after!==null?{after:String(after)}:{}),per_page:'200'}).toString();
  return fetchImpl(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(10000)});
}

export async function fetchStravaActivityDetailAndStreams(token:string,id:string,fetchImpl:typeof fetch=fetch,includeLocation=false):Promise<Response> {
  if(!DECIMAL_ID_PATTERN.test(id))throw Error('Invalid activity ID.');
  const url=new URL(STRAVA_API_BASE+'/activities/'+id+'/streams');
  const keys='time,distance,altitude,velocity_smooth,heartrate,cadence,watts'+(includeLocation?',latlng':'');
  url.search=new URLSearchParams({keys,key_by_type:'true'}).toString();
  return fetchImpl(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(10000)});
}

export function sanitizeStravaStreams(raw:Record<string,{data?:unknown}>):Record<string,(number|null)[]> {
  const result:Record<string,(number|null)[]>={};
  for(const key of ['time','distance','altitude','velocity_smooth','heartrate','cadence','watts']){
    const data=raw?.[key]?.data;
    if(Array.isArray(data)&&data.length<=80000)result[key]=data.map(v=>typeof v==='number'&&Number.isFinite(v)&&(key!=='heartrate'||v>0)?v:null);
  }
  return result;
}

async function stravaGet<T>(
  path: string,
  accessToken: string,
  query?: Record<string, string | number | undefined>
): Promise<{ data: T; rateLimit: StravaRateLimitInfo }> {
  const url = new URL(`${STRAVA_API_BASE}${path}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null) {
        url.searchParams.set(k, String(v));
      }
    }
  }

  const resp = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(15_000),
  });

  const rateLimit = extractRateLimits(resp.headers);

  if (!resp.ok) {
    const retryHeader = resp.headers.get('retry-after');
    const retryAfterSeconds =
      retryHeader && Number.isFinite(Number(retryHeader))
        ? Number(retryHeader)
        : null;

    let msg = `Strava API gaf HTTP ${resp.status}.`;
    try {
      const errBody = (await resp.json()) as { message?: string };
      if (errBody?.message) msg = `${msg} (${errBody.message})`;
    } catch {
      // Ignore non-JSON error body
    }

    if (resp.status === 401) {
      msg = 'Strava-sessie is verlopen of ingetrokken. Verbind opnieuw.';
    } else if (resp.status === 403) {
      msg = 'Geen toegang tot deze Strava-gegevens (controleer de OAuth-scopes).';
    } else if (resp.status === 429) {
      msg = 'Strava rate-limit bereikt. Wacht tot het 15-minutenvenster reset.';
    }
    throw new StravaApiError(msg, resp.status, rateLimit, retryAfterSeconds);
  }

  const data = (await resp.json()) as T;
  return { data, rateLimit };
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseStravaYear(startDateLocal: string | null, startDateUtc: string | null): number | null {
  const source = startDateLocal || startDateUtc;
  if (!source || typeof source !== 'string') return null;
  const match = /^(\d{4})-/.exec(source);
  return match ? Number(match[1]) : null;
}

/**
 * Normalizes a raw Strava API activity (stripping raw GPS/polylines) and runs
 * a complete, transparent quality & eligibility checklist.
 */
export function checkStravaActivity(
  raw: Record<string, any>,
  expectedYear: number | null = 2026
): CheckedStravaActivity {
  const checks: ActivityCheckItem[] = [];

  // 1. Safe decimal ID check (never coerce large IDs to JS floats downstream)
  const rawId = raw['id_str'] ?? raw['id'];
  const idStr = typeof rawId === 'string' ? rawId
    : Number.isSafeInteger(rawId) && rawId > 0 ? String(rawId) : '';
  const idValid = DECIMAL_ID_PATTERN.test(idStr);
  checks.push({
    code: 'id-format',
    label: 'Activiteit-ID formaat',
    status: idValid ? 'pass' : 'fail',
    detail: idValid
      ? `Geldige decimale tekst-ID (${idStr}).`
      : `Ongeldige ID ontvangen (${idStr || 'leeg'}).`,
  });

  // 2. Cycling sport type check
  const sportType = String(raw['sport_type'] ?? raw['type'] ?? 'Unknown');
  const activityType = String(raw['type'] ?? sportType);
  const isCycling =
    CYCLING_SPORT_TYPES.has(sportType) || CYCLING_SPORT_TYPES.has(activityType);
  checks.push({
    code: 'sport-type',
    label: 'Fietssport-type',
    status: isCycling ? 'pass' : 'fail',
    detail: isCycling
      ? `Herkenbaar fiets-type: ${sportType}.`
      : `Geen fietsactiviteit (${sportType}); overgeslagen voor fietsanalyse.`,
  });

  // 3. Indoor / outdoor classification
  const isTrainer = raw['trainer'] === true;
  const rideType: 'indoor' | 'outdoor' | 'other' = !isCycling
    ? 'other'
    : isTrainer || sportType === 'VirtualRide'
      ? 'indoor'
      : 'outdoor';

  // 4. Calendar year check
  const startedAt = typeof raw['start_date'] === 'string' ? raw['start_date'] : null;
  const startedAtLocal =
    typeof raw['start_date_local'] === 'string' ? raw['start_date_local'] : null;
  const calendarYear = parseStravaYear(startedAtLocal, startedAt);
  if (expectedYear !== null) {
    const yearMatches = calendarYear === expectedYear;
    checks.push({
      code: 'calendar-year',
      label: `Kalenderjaar (${expectedYear})`,
      status: yearMatches ? 'pass' : 'fail',
      detail: yearMatches
        ? `Valt in kalenderjaar ${expectedYear}.`
        : `Valt in jaar ${calendarYear ?? 'onbekend'} (verwacht: ${expectedYear}).`,
    });
  } else {
    checks.push({
      code: 'calendar-year',
      label: 'Kalenderjaar',
      status: calendarYear ? 'pass' : 'warn',
      detail: calendarYear
        ? `Jaar ${calendarYear} (geen jaarfilter actief).`
        : 'Kon het jaar niet uit de startdatum lezen.',
    });
  }

  // 5. Required distance & duration checks
  const distanceMeters = finiteOrNull(raw['distance']) ?? 0;
  const elapsedSeconds = finiteOrNull(raw['elapsed_time']) ?? 0;
  const movingSeconds = finiteOrNull(raw['moving_time']) ?? 0;
  const metricsOk = distanceMeters >= 0 && elapsedSeconds > 0 && movingSeconds >= 0;
  checks.push({
    code: 'core-metrics',
    label: 'Afstand & duur',
    status: metricsOk ? 'pass' : 'fail',
    detail: metricsOk
      ? `${(distanceMeters / 1000).toFixed(2)} km · ${elapsedSeconds}s totaal (${movingSeconds}s bewegend).`
      : 'Ongeldige afstand of duur (elapsed_time moet > 0 zijn).',
  });

  // 6. Heart rate absence check (never substitute 0 for missing HR)
  const hasHeartRate = raw['has_heartrate'] === true;
  const avgHr = hasHeartRate ? finiteOrNull(raw['average_heartrate']) : null;
  const maxHr = hasHeartRate ? finiteOrNull(raw['max_heartrate']) : null;
  const hrValid = avgHr === null || (avgHr >= 1 && avgHr <= 300);
  checks.push({
    code: 'heart-rate',
    label: 'Hartslaggegevens',
    status: !hrValid ? 'fail' : avgHr === null ? 'warn' : 'pass',
    detail: !hrValid
      ? `Ongeldige hartslagwaarde (${avgHr} bpm).`
      : avgHr === null
        ? 'Niet aanwezig; bewaard als null (nooit kunstmatig 0).'
        : `Gem. ${Math.round(avgHr)} bpm${maxHr ? `, max ${Math.round(maxHr)} bpm` : ''}.`,
  });

  // 7. Power sensor check
  const hasDeviceWatts = raw['device_watts'] === true;
  const avgPower = finiteOrNull(raw['average_watts']);
  const maxPower = finiteOrNull(raw['max_watts']);
  const weightedPower = finiteOrNull(raw['weighted_average_watts']);
  const powerValid = avgPower === null || (avgPower >= 0 && avgPower <= 5000);
  checks.push({
    code: 'power',
    label: 'Vermogensgegevens',
    status: !powerValid ? 'fail' : avgPower === null ? 'warn' : 'pass',
    detail: !powerValid
      ? `Ongeldig vermogen (${avgPower} W).`
      : avgPower === null
        ? 'Geen vermogensgegevens beschikbaar (null).'
        : `${Math.round(avgPower)} W gem. (${hasDeviceWatts ? 'echte vermogensmeter' : 'geschat door Strava'}).`,
  });

  // 8. Speed & cadence range checks
  const avgSpeedMs = finiteOrNull(raw['average_speed']);
  const maxSpeedMs = finiteOrNull(raw['max_speed']);
  const averageSpeedKmh = avgSpeedMs !== null ? Number((avgSpeedMs * 3.6).toFixed(2)) : null;
  const maxSpeedKmh = maxSpeedMs !== null ? Number((maxSpeedMs * 3.6).toFixed(2)) : null;
  const averageCadence = finiteOrNull(raw['average_cadence']);
  const speedValid = averageSpeedKmh === null || (averageSpeedKmh >= 0 && averageSpeedKmh <= 216);
  const cadenceValid = averageCadence === null || (averageCadence >= 0 && averageCadence <= 300);
  checks.push({
    code: 'speed-cadence',
    label: 'Snelheid & cadans',
    status: speedValid && cadenceValid ? 'pass' : 'fail',
    detail: `${averageSpeedKmh ?? '—'} km/u gem. · cadans ${averageCadence ?? 'null'} rpm.`,
  });

  // 9. Privacy & GPS stripping check
  const hadGps = Boolean(
    raw['start_latlng']?.length ||
      raw['end_latlng']?.length ||
      raw['map']?.summary_polyline ||
      raw['map']?.polyline
  );
  checks.push({
    code: 'gps-privacy',
    label: 'GPS & privacyfilter',
    status: 'pass',
    detail: hadGps
      ? 'Ruwe GPS-coördinaten en polyline bewust gestript uit de preview-uitvoer.'
      : 'Geen ruwe GPS-coördinaten aanwezig.',
  });

  // 10. Manual/flagged notice
  const isManual = raw['manual'] === true;
  const isFlagged = raw['flagged'] === true;
  const isPrivate = raw['private'] === true;
  if (isManual || isFlagged) {
    checks.push({
      code: 'flags',
      label: 'Bijzondere vlaggen',
      status: 'warn',
      detail: [
        isManual ? 'Handmatig ingevoerde activiteit' : null,
        isFlagged ? 'Gemarkeerd door Strava (flagged)' : null,
      ]
        .filter(Boolean)
        .join(' · '),
    });
  }

  const hasFail = checks.some((c) => c.status === 'fail');
  const hasWarn = checks.some((c) => c.status === 'warn');

  return {
    id: idStr,
    name: typeof raw['name'] === 'string' && raw['name'].trim() ? raw['name'].trim() : 'Naamloze rit',
    sportType,
    activityType,
    rideType,
    startedAt,
    startedAtLocal,
    timezone: typeof raw['timezone'] === 'string' ? raw['timezone'] : null,
    calendarYear,
    distanceMeters,
    elapsedSeconds,
    movingSeconds,
    elevationGainMeters: finiteOrNull(raw['total_elevation_gain']),
    averageSpeedKmh,
    maxSpeedKmh,
    averagePower: avgPower,
    maxPower,
    weightedAveragePower: weightedPower,
    averageCadence,
    averageHeartRate: avgHr,
    maxHeartRate: maxHr,
    kilojoules: finiteOrNull(raw['kilojoules']),
    hasDeviceWatts,
    hasHeartRate,
    isTrainer,
    isManual,
    isPrivate,
    isFlagged,
    gpsStripped: hadGps,
    overallStatus: hasFail ? 'fail' : hasWarn ? 'warn' : 'pass',
    checks,
  };
}
