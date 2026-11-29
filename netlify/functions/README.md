# Strava API for Vride

This Netlify Function is a server-side Strava OAuth and upload component. It verifies Firebase ID tokens with Firebase Admin, binds OAuth state to the verified Firebase UID, stores OAuth tokens and uploads in Firestore, and returns only connection/upload status to the browser. It does not connect the current Vride frontend or make any remote changes.

## Routes

- `POST /api/strava/start` — requires `Authorization: Bearer <Firebase ID token>`; returns the Strava authorization URL.
- `GET /api/strava/callback` — Strava redirect; stores the one-use authorization code server-side and redirects to the configured app origin with only the OAuth state.
- `POST /api/strava/complete` — requires the same signed-in Firebase UID that started OAuth; exchanges and consumes the callback state.
- `GET /api/strava/status` — returns connection status and athlete display fields, never tokens.
- `POST /api/strava/disconnect` — removes the server-side token and upload records. The user must separately revoke Vride in Strava.
- `POST /api/strava/upload` and `GET /api/strava/upload-status?id=...` — upload/check a TCX ride with `activity:write` scope.

All API calls except the Strava redirect callback require a valid, non-revoked Firebase ID token. State values are random, only their SHA-256 hashes are stored, they expire after ten minutes, and completion consumes them once. The callback authorization code and access/refresh tokens are never returned to the browser.

## Netlify runtime configuration

Configure runtime variables with Functions scope in the Netlify site settings. Do not put secrets in `netlify.toml`, source files, build output, or the browser app.

- `FIREBASE_SERVICE_ACCOUNT_JSON` — **secret** JSON for a service account scoped to the Vride Firebase project. It must be able to verify Firebase Auth ID tokens and access that project's Firestore. Prefer a short-lived workload identity integration if available; otherwise rotate and tightly restrict this key.
- `STRAVA_CLIENT_SECRET` — **secret** Strava application secret.
- `STRAVA_CLIENT_ID` — Strava application ID.
- `APP_ORIGIN` — exact HTTPS origin of the Vride frontend, with no path or trailing slash.
- `STRAVA_CALLBACK_URL` — exact HTTPS URL registered with Strava, using `/api/strava/callback` on the same site origin.

The Firebase Admin SDK bypasses Firestore Security Rules. Before this is deployed, Firestore rules must deny all direct client access to `stravaOAuthStates`, `stravaConnections`, and `stravaUploads` (and the site's user-data rules must be independently reviewed). The server-only collections currently use Firestore's managed at-rest encryption; this implementation does not add application-layer encryption. Never give the service account to browser code.

## Integration and release gates

1. The repository currently has no Netlify site/configuration or Firebase client integration. Add the Firebase-authenticated frontend calls to these routes and clear the `strava_oauth`/`state` query parameters after processing the callback.
2. Netlify must install `firebase-admin` while bundling this function. `package.json` is placed beside the function source here; verify the selected Netlify build setup resolves this nested dependency manifest. If it requires dependencies at the repository root, add the dependency to the root manifest during the hosting integration.
3. Create/configure the Strava application, register the exact callback URL, and provide its ID and secret in Netlify runtime settings.
4. Confirm the Firebase project's service-account access, Firestore rules, Firestore database availability/quotas, Netlify runtime plan and environment scopes before deploying.
5. Add Firestore TTL cleanup for expired OAuth state documents, and run local tests plus two-user/Auth Emulator and Firestore Emulator integration tests. The current tests cover handler logic with an in-memory fake store; they do not establish Firebase Admin, Firestore rules, Netlify bundling, or live Strava acceptance.

No Netlify or Firebase deployment, database write, Strava authorization, or upload was performed for this change.
