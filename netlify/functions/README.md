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
