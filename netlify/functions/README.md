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
