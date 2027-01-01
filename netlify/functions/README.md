# Strava API for Vride

This Netlify Function provides the Strava OAuth and ride-upload API used by the Vride ride settings. It verifies Firebase ID tokens with Firebase Admin, binds OAuth state to the verified Firebase UID, stores OAuth tokens and uploads in Firestore, and returns only connection/upload status to the browser.

## Routes

- `POST /api/strava/start` — requires `Authorization: Bearer <Firebase ID token>`; returns the Strava authorization URL.
- `GET /api/strava/callback` — Strava redirect; stores the one-use authorization code server-side and redirects to the configured app origin with only the OAuth state.
- `POST /api/strava/complete` — requires the same signed-in Firebase UID that started OAuth; exchanges and consumes the callback state.
- `GET /api/strava/status` — returns connection status and athlete display fields, never tokens.
- `POST /api/strava/disconnect` — removes the server-side token and upload records. The user must separately revoke Vride in Strava.
- `POST /api/strava/upload` and `GET /api/strava/upload-status?id=...` — upload/check a TCX ride with `activity:write` scope.

New Sahara Dunes circuit rides can include the recorded shape as virtual GPS in the Strava-only TCX payload. This is a fixed map placement in the desert, not the trainer location. The upload is labelled VirtualRide without the map-hiding trainer flag. Local file exports, old rides and other routes are unchanged.

All API calls except the Strava redirect callback require a valid, non-revoked Firebase ID token. State values are random, only their SHA-256 hashes are stored, they expire after ten minutes, and completion consumes them once. The callback authorization code and access/refresh tokens are never returned to the browser.

## Netlify runtime configuration

Configure runtime variables with Functions scope in the Netlify site settings. Do not put secrets in `netlify.toml`, source files, build output, or the browser app.

- `FIREBASE_SERVICE_ACCOUNT_JSON` — **secret** JSON for a service account scoped to the Vride Firebase project. It must be able to verify Firebase Auth ID tokens and access that project's Firestore. Prefer a short-lived workload identity integration if available; otherwise rotate and tightly restrict this key.
- `STRAVA_CLIENT_SECRET` — **secret** Strava application secret.
- `STRAVA_CLIENT_ID` — Strava application ID.
- `APP_ORIGIN` — exact HTTPS origin of the Vride frontend, with no path or trailing slash.
- `STRAVA_CALLBACK_URL` — exact HTTPS URL registered with Strava, using `/api/strava/callback` on the same site origin.

## Mobile companion

`POST /api/companion/qr` renders a same-origin `/remote#pair=...` link as a QR image. Firebase pairing, live snapshots, commands, and revocation use the Firebase client SDK and the RTDB rules; this endpoint does not need `FIREBASE_SERVICE_ACCOUNT_JSON`.

The Firebase Admin SDK bypasses Firestore Security Rules. Before this is deployed, Firestore rules must deny all direct client access to `stravaOAuthStates`, `stravaConnections`, and `stravaUploads` (and the site's user-data rules must be independently reviewed). The server-only collections currently use Firestore's managed at-rest encryption; this implementation does not add application-layer encryption. Never give the service account to browser code.

## Release checks

- The Netlify build installs the dependencies from this directory before bundling the function; keep its package manifest and lockfile together.
- Store runtime secrets in Netlify with the Functions scope. Changing an environment value requires a new deploy before a function can read it.
- Deploy Firestore and Realtime Database rules separately from the Netlify site. Review and test each rules file with the Firebase Emulator Suite before publishing it.
- Handler tests use an in-memory store. They cover OAuth state ownership, one-use callbacks, token handling, uploads, and account isolation, but they do not replace emulator tests or a live Strava authorization check.
- Expired OAuth-state documents are rejected by the handler; add Firestore TTL cleanup separately if automatic document cleanup is needed.

## Optional Strava read preview — release gate (default OFF)

`STRAVA_READ_PREVIEW_ENABLED` must remain unset/false in production until the operator verifies that the registered Strava application is authorized for the additional activity-read scope and has satisfied the current API Agreement/Policy, access-tier/eligibility/subscription requirements, application privacy and consent notices, provider deauthorization webhook and deletion obligations. This feature is mock-tested only. No real credentials or API activity data were accessed in development. Existing upload permission, OAuth flow and token storage are unchanged unless the owner explicitly opts in through the new separate preview-consent button after the gate is enabled. It requests `read,activity:write,activity:read` (Everyone/Followers visibility, not Only You), forces the Strava consent screen, and keeps OAuth credentials only in the existing server-only owner connection. It refuses to replace credentials if the athlete identity differs or upload permission is omitted. If a scope-upgrade revokes/rotates existing provider credentials, verify the upload path in a controlled owner-only live authorization test before enabling for users.

The preview checks once per app open only when explicit consent/version and read scope are present, and only after the most recent date in the owner's separate user-imported archive. No archive => no activity API request. It uses the authenticated athlete activity endpoint, at most two 200-row pages, filters cycling activities and strictly newer start timestamps, reports a lower-bound count if the result is truncated, and returns at most 20 minimal date/type list rows for temporary display. It never writes API activity records, route/location information, training metrics, summaries or lists to browser persistence or Firebase. No AI or combined ride analytics. Server stores only consent timestamp/version, existing server-side credentials, and a per-owner request cooldown timestamp (not activity data). Failure does not trigger automatic retries. 15-minute cooldown per owner; upstream rate limit Retry-After honored. Disabling preview clears consent/cooldown and browser memory immediately; existing upload connection remains. Full disconnect deletes existing connection and clears temporary browser state. Existing imported user-owned export rows are separate; preview never inserts/merges them.

Provider compliance checklist before enabling: current lawful and prominently accessible privacy policy covering exact data categories and methods, Strava monitoring/usage disclosure, user access and deletion confirmation, support contact and withdrawal mechanism; provider webhook for deauthorization so stale credentials/consent are promptly removed even without opening vRide; verify registered scope and service capacity under Strava's published limits and terms; store no Strava activity data beyond the transient display. If persistent cache is ever considered, separate explicit authorization and review against the seven-day limit, 48-hour source-deletion reflection, all-system deletion on withdrawal, and no aggregation/store beyond permitted cache; do not treat this implementation as approval. No AI processing or unauthorized agent interface. See https://www.strava.com/legal/api_policy (sections 2, 5, 6, 7), https://www.strava.com/legal/api and https://developers.strava.com/docs/getting-started/ plus https://developers.strava.com/docs/authentication/. Do not enable until blockers are satisfied and explicitly approved.

## Outdoor route provider budget (SEC-04)

The `/api/outdoor-route` endpoint keeps its existing 12 requests/min/IP/domain limit and signed-in owner verification. Before any provider request, an Admin-only Firestore transaction reserves 1 routing unit for a via route or 5 for a loop (the actual maximum calculation attempts), plus at most 1 optional wind unit. Invalid requests, local/GPX routes, and requests that never reach this endpoint do not reserve anything. This endpoint has no route-result cache. Reservations are deliberately not refunded when fewer attempts are needed, a request fails or the caller disconnects, preventing retry/concurrency abuse.

Default/hard ceilings (all configurable downwards, not upwards or to unlimited):

| Environment variable | Default / maximum |
| --- | ---: |
| `OUTDOOR_QUOTA_OWNER` | 30 route units per owner, Amsterdam calendar day (6 worst-case loops or 30 vias) |
| `OUTDOOR_QUOTA_OWNER_WIND` | 6 wind units per owner/day |
| `OUTDOOR_QUOTA_ORS_DAY` | 800 ORS units per rolling 24 hours |
| `OUTDOOR_QUOTA_ORS_MINUTE` | 32 ORS units per rolling minute |
| `OUTDOOR_QUOTA_BROUTER_DAY` | 120 BRouter units per rolling 24 hours |
| `OUTDOOR_QUOTA_BROUTER_MINUTE` | 20 BRouter units per rolling minute |
| `OUTDOOR_QUOTA_WIND_DAY` | 100 wind units per rolling 24 hours |
| `OUTDOOR_QUOTA_WIND_MINUTE` | 20 wind units per rolling minute |

Unset/empty uses the default. Zero disables the corresponding allowance. Invalid or above-ceiling values fail closed. Four fixed UID-hashed global shards partition each provider limit exactly; a full shard can deny earlier than the aggregate ceiling, without borrowing. Fixed rolling 15-minute/10-second buckets retain every bucket overlapping its window plus the 25-second reservation lifetime. The owner day uses Europe/Amsterdam (DST); providers do not reset at Amsterdam midnight. Each admitted ordinary call uses 3 document reads and 2 writes, plus 2 reads/1 write if wind is admitted. No route locations, tokens, request payloads or unbounded per-request documents are stored; the fixed owner document has a hashed UID and only day/counts. The optional weather lookup is skipped when its allowance is unavailable. External 429 sets a shared durable provider breaker from Retry-After (minimum 1 minute, maximum 24 hours; absent header 15 minutes). Already admitted requests have no more than their reserved units. No automatic provider fallback occurs on errors. Database/configuration failure returns 503 without reaching any external route provider; quota denial returns 429 with Retry-After. Local offline route planning, GPX and previously loaded data remain unchanged.

ORS standard limits: [2,000 Directions requests/day and 40/min](https://staging.openrouteservice.org/plans/). BRouter public hosting has [no published numeric quota verified](https://www.brouter.de/), so its budget is intentionally small. Open-Meteo's [free API](https://open-meteo.com/en/pricing) allows 10,000 calls/day for non-commercial use; this route-specific wind budget does not replace the separate weather-enrichment and client-weather budgets. The Admin Firestore [free quota](https://firebase.google.com/docs/firestore/pricing) is shared with the rest of the app. No guarantee of total project spend: authenticated/rejected function requests and Firestore reads can still consume resources; Netlify domain-wide aggregation is an Enterprise feature. Do not enable billing or change provider plans to deploy this guard.

Verification: `node --test netlify/functions/test/outdoor-quota.test.mjs netlify/functions/test/outdoor-routing.test.mjs`. The test doubles do not call production Firestore or real providers. Production limits should be approved before release.
