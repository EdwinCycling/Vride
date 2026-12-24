# Owner-original activity source interface — 2026 only

This build ships the import procedure, not a live source implementation. `assets/owner-original-source-registry.mjs` deliberately returns `null`. There is no API integration, provider credential field, network fallback, or CSV choice in this flow. The application displays **Waiting for an approved owner-original source** and cannot start source reads or archive writes. Existing Strava API preview remains separate and unchanged.

## Replace the empty resolver only after source review

`approvedOwnerOriginalSource()` is the single compiled-in resolver. Return `null` until there is an independently permitted owner-supplied-original channel. When reviewed, return the same immutable adapter object for the lifetime of the page (do not create a new object for each call):

```js
// Interface only; no source implementation or approval provided here.
const source = Object.freeze({
  id: 'my-owner-original-source', // stable non-secret slug, version it for incompatible cursor changes
  kind: 'owner-supplied-original',
  approvedForDurableOwnerImport: true, // ONLY when independently reviewed and actually permitted
  async readPage({ owner, year, afterCursor, limit, signal }) {
    // Implement an authorized owner-original source here; respect signal and
    // exact owner/year/limit. Never provide API-derived records or credentials.
    throw new Error('Owner-original source not implemented');
  }
});
// approvedOwnerOriginalSource() may return this adapter ONLY after review.
```

### Page response

`readPage` returns `{entries, nextCursor, complete}`. `entries` is an array (at most `limit`, currently 25), each element exactly `{owner, kind:'owner-supplied-original', activity}`. The owner must be the requesting account, and the activity must be an eligible normalized indoor/outdoor cycling original with **calendar year 2026**. For the existing durable schema, the activity's `source` is `strava-export`, its exact `id` is `strava-export-<external activity ID>`, and its `stravaExport.sourceKind` must be `user-supplied-strava-bulk-export`; detailed samples, if available, require existing `user-supplied-strava-original-file` provenance and real validated recorded timestamps. These are provenance identifiers for owner-supplied originals, not labels for API-derived data. A different original data source needs a reviewed schema extension, not an invented source label. `planDurableRide` is the strict existing archive validator and must not be bypassed.

`afterCursor` is `null` for initial import, or the last durably confirmed **non-secret** checkpoint. `nextCursor` must be a stable resume-after-last-delivered-entry checkpoint: a nonempty string, up to 128 characters from `[A-Za-z0-9._:-]`, advancing for each nonempty page. It must not contain credentials, an activity payload, raw private metadata or an API cursor from a prohibited provider. The adapter must guarantee stable ordering and resume semantics even after a crash. `complete:true` signals no further current entries; a complete empty page does not move checkpoint. Do not fetch other years. Do not hand over other owners' data, and do not synthesize missing points or values.

## Execution and retention

- Explicit opt-in is scoped to account, adapter ID and year. The local browser stores only opt-in and non-secret checkpoint control metadata, not rides. On another browser, the checkpoint is absent; the durable account archive deduplicates replayed IDs again.
- Startup checks at most once per owner+source per page, only when authorized owner, available approved source, no active ride and ready account DB. Manual checks use the same path. Web Locks serialize per-owner/source runs and no lock means no run. Max 8 pages per run; there is no background polling loop. Empty incremental responses do not access the archive DB.
- Entire source page is validated before any archive write. Durable `createDurableRideArchive` handles immutable exact IDs, same-ID conflicts, deleted tombstones, sample chunk integrity and owner isolation. Exact native upload-ID matches are excluded when present in existing owner rows. No guess-based fuzzy merging; distinct/ambiguous originals require review instead of overwrite. A failure during save or checkpoint does not advance the old checkpoint; repeat is idempotent and existing saved data remains intact. Opt-out or owner switch cancels more reading/writing; an already committed prior page remains in its owner archive.
- The archive projection never stores source raw file paths, raw coordinates, external credentials or fabricated samples. The existing calendar/detail/analysis reads the account archive; the job requests a refresh after confirmed writes. Any refresh failure is reported separately from successful DB persistence.
- No Strava API-derived data can be made durable by this interface. The source must have independent owner-original provenance and actual permission for this workflow. The current build does not provide any live source, activate an API flag, or import real rides.

Tests use synthetic adapter pages and the real existing archive logic on a mocked Firebase SDK; no network provider, actual user data or production database is touched.

## Exact activity mapping (current archive schema)

The schema is not an API response schema. Supply only independently authorized owner-original records. The current archive explicitly recognizes the existing original-export provenance; use a different source label only after the archive schema itself is reviewed and extended. Every supplied record is validated with `planDurableRide(activity, {ownDataConfirmed:true})` before the page's writes. Values omitted from source are `null`, not fabricated zeros.

| Field | Contract |
|---|---|
| `id`, `stravaActivityId` | Current archive exact immutable ID `strava-export-<positive decimal ID string>` and matching decimal external ID string, 1–30 digits. Do not coerce large IDs to JS numbers, generate fake IDs, or reuse IDs for multiple records. The job deduplicates exact IDs and existing immutable archive records. |
| `source` | `strava-export` only for the existing verified owner-original export schema; **not a synonym for API response**. |
| `rideType` | `indoor` or `outdoor`, only cycling. Do not relabel another sport. |
| `startedAt`, `endedAt` | ISO UTC timestamp with `Z`; start is mandatory. End may be absent/`null` only if unknown; derived end is explicitly recorded via `endedAtDerived`. |
| `routeName` | Owner-original activity/route name, no private notes or filenames. |
| `distanceMeters`, `durationSeconds` | Nonnegative finite meters, positive finite seconds; required. `elapsedSeconds`, `movingSeconds`, `pausedSeconds` are optional seconds, null if unavailable. |
| `ascentMeters`, `descentMeters`, `maxElevationMeters` | Optional finite meters; null if unavailable. |
| `workKj`, `calories` | Optional kJ, kcal; null if unavailable. |
| `summaryMetrics` | Optional finite `averagePower`, `maximumPower`, `weightedAveragePower` (W); `averageSpeedKmh`, `maximumSpeedKmh` (km/h); `averageCadence`, `maximumCadence` (rpm); `averageHeartRate`, `maximumHeartRate` (bpm). Missing values null. |
| `stravaExport` | Existing owner-original provenance: `sourceKind:'user-supplied-strava-bulk-export'`, `calendarTimezone` IANA zone (year must evaluate to 2026), `timezone`, `activityType`, `sportType`, `sourceRow`, `sourceDateText`, `durationBasis`, `units`, `effectiveUnits`, `detailsAvailable`, `summaryOnly`, `endedAtDerived`. Preserve known unit/date provenance; no raw private manifest/file contents. |
| `samples` and `stravaOriginalDetails` | `samples:[]` for summary-only. When actual owner-original recorded samples are available, supply the existing validated detail shape (see below); no invented time-series, no raw coordinates. |

### Optional original sensor sample detail

The existing archive supports up to 80,000 recorded samples per ride and at most 8 MiB / 44 detail chunks; initial atomic saves over 3 MiB need the existing separate detail-attachment path (not automated by this job; such a page remains retry-required without advancing its checkpoint). The existing archive validates detail provenance `user-supplied-strava-original-file`, `format:'fit'|'tcx'|'gpx'`, `sampleCount`, `geometryRetained:false`, `summaryPreserved:true`, original recording start/end, validation and coverage. Each sample has strict increasing UTC `recordedAt`, `elapsed` seconds from first sample (actual recorded time, no fabricated points), nonnegative integer `segment` monotonically nondecreasing, and nullable supported numeric channels:

```json
{"recordedAt":"2026-03-20T09:00:00.000Z","elapsed":0,"segment":0,"distanceMeters":0,"power":0,"speed":0,"cadence":null,"heartRate":null,"elevation":12.3}
```

Supported range checks: distance 0–10,000,000m, power 0–5,000W, speed 0–216km/h, cadence 0–300rpm, heart rate 1–300bpm, elevation -1,000–10,000m. Heart rate absence is null, not zero; actual zero power/cadence is retained. The durable archive deliberately does not retain raw GPS `lat/lon`, route geometry/polyline, raw filenames, original file bytes, photos, descriptions, credentials or unsupported arbitrary channels. Existing original detail parsers can use recorded GPS coordinates transiently for validated distance derivation if separately chosen; the coordinates themselves are not archived. Do not promise GPS route playback or use inferred distance/grade to fill gaps. Keep the owner's own original file separately if needed.

## Synthetic request/response example

The procedure makes **no provider API request**. This illustrates its call to a hypothetical reviewed owner-original adapter only:

```js
await source.readPage({
  owner: 'synthetic-owner', year: 2026,
  afterCursor: null, limit: 25, signal: abortController.signal
});
```

```json
{
  "entries": [{
    "owner": "synthetic-owner",
    "kind": "owner-supplied-original",
    "activity": {
      "id": "strava-export-12345", "source": "strava-export",
      "stravaActivityId": "12345", "rideType": "outdoor",
      "startedAt": "2026-03-20T09:00:00.000Z", "endedAt": "2026-03-20T10:00:00.000Z",
      "routeName": "Synthetic owner original", "distanceMeters": 25000,
      "durationSeconds": 3600, "elapsedSeconds": 3600, "movingSeconds": 3500,
      "pausedSeconds": 100, "ascentMeters": 120, "descentMeters": 120,
      "maxElevationMeters": 48, "workKj": null, "calories": null,
      "summaryMetrics": {"averagePower": 150, "averageSpeedKmh": 25}, "samples": [],
      "stravaExport": {
        "sourceKind": "user-supplied-strava-bulk-export", "calendarTimezone": "Europe/Amsterdam",
        "timezone": "UTC", "sourceRow": 1, "activityType": "Ride", "sportType": "Ride",
        "sourceDateText": "synthetic ISO start", "durationBasis": "elapsed",
        "units": {"distance": "m"}, "effectiveUnits": {"distance": ["m"]},
        "detailsAvailable": false, "summaryOnly": true, "endedAtDerived": false
      }
    }
  }],
  "nextCursor": "owner-original-seq-001",
  "complete": false
}
```

Next page uses `afterCursor:'owner-original-seq-001'` only after confirmed durable save. Same ID / same payload is a duplicate; differing data for an existing exact ID is a review conflict (never overwrite). Existing deleted ID is skipped. Different owner, wrong year, unsupported source, repeated cursor, invalid timestamp or conflicting duplicate within a page rejects that page before its first write. An empty complete page is `{entries:[],nextCursor:null,complete:true}`; it never advances a checkpoint or opens the archive DB. `complete:false` with empty entries is a protocol error. Page bound: 25 entries; run bound: eight pages/200 entries; a manual check can continue after the last confirmed cursor.

## Generic import/export procedure pseudocode (no provider extraction)

```text
IF no signed-in owner OR no approved owner-original adapter OR no explicit opt-in:
    show waiting/disabled, return without reads or writes
WHEN startup once, or user checks manually:
    acquire owner+source/year lock
    read owner-local non-secret checkpoint/opt-in
    IF backoff deadline not elapsed: report waiting; no read
    WHILE page count < 8:
        read next owner-original page for 2026 (max 25)
        validate adapter response and every entry owner/provenance/year/ID/samples
        if page empty and complete: stop; do not advance cursor or load archive
        load existing 2026 comparison once when first nonempty page arrives
        dedup identical IDs, skip intentional deletions/exact native external IDs
        save normalized validated new records to existing immutable owner archive
        only after confirmed save results, persist nonsecret cursor
        report progress (added / duplicates / conflicts / deleted counts)
        stop if complete, otherwise continue with confirmed cursor
    refresh owner history/calendar/detail after writes; report outcome separately
ON error/owner change/opt-out: stop; do not advance unconfirmed checkpoint
ON retry: re-read same page; existing immutable archive is idempotent
```

Owner-original export (conceptual interface, not a new export button): the owner may retrieve their already persisted, lawfully supplied originals from the account archive by listing the target year and reading each exact `id` under the same authenticated owner. Produce a portable manifest of normalized owner-original summaries and provenance plus any archived allowed recorded samples; preserve units, timestamps and IDs, retain nulls for unavailable metrics, validate hashes/complete sample counts, and never reconstruct raw GPS or unsupported fields. Export must not include other owners, actual provider credentials, raw original file contents that are not in the archive, or API response/caches. A future adapter may consume such independently authorized owner-supplied-original records through the same review process. This document does not authorize or explain bulk extraction of provider API data.

## Rate limiting and failure contract

The adapter may throw `new OwnerOriginalSourceError('Temporary pause', {code:'rate-limited',retryAfterMs:1800000})` from `assets/owner-original-import-job.mjs`. The job keeps the last confirmed checkpoint and stores only a non-secret local `retryNotBefore` timestamp; at least 15 minutes or the longer validated requested delay is honored before another attempt. It does not schedule an automatic retry or a poll; the next eligible startup/manual check enforces the deadline. Other errors fail closed, keep confirmed owner records and stop. If source delivery rights/access are withdrawn, the resolver must return `null` or stop returning approved status; disable the job and abort pending work. Never embed credentials, secrets, actual rider IDs/data, access links or raw source payloads in repository or logs; source authentication and authorization boundaries require separate review. No durable API-derived data, even if an end user consents to access.

## Files and tests

- `assets/owner-original-source-registry.mjs`: **empty source procedure** (returns `null`), sole compiled approval boundary.
- `assets/owner-original-import-job.mjs`: source contract, owner control store, paging, cursor/opt-in, recovery, rate-limit/backoff, progress.
- `assets/owner-original-archive-adapter.mjs`: bridge to existing archive, normalized provenance checking via `firebase/durable-ride-archive.mjs`, durable save and history refresh.
- `assets/owner-original-import-ui.mjs` + `ride.html`: disabled settings/startup wiring, explicit owner opt-in and check only when a reviewed source exists.
- `tools/owner-original-import-job.test.mjs`: synthetic pages, actual durable archive logic on mock SDK, tests no real network/DB. `node --test tools/owner-original-import-job.test.mjs`.
- Regression: `node --test tools/owner-original-import-job.test.mjs tools/durable-history-controller.test.mjs tools/strava-export-import.test.mjs tools/strava-history-store.test.mjs tools/strava-original-detail-store.test.mjs tools/ride-history.test.mjs tools/strava-preview-client.test.mjs tools/strava-preview-startup.test.mjs tools/strava-preview-intro.test.mjs tools/strava-preview-expiry.test.mjs tools/strava-preview-db.test.mjs netlify/functions/test/strava-preview.test.mjs netlify/functions/test/strava-core.test.mjs`.

No production deployment, real provider read, credentials, or real ride import was performed. The source interface is intentionally empty. The only default behavior is no source and no archival write.
