# Strava ride sync

Enable the sync in Settings under the Strava connection. Strava asks for
activity read access, including private rides. Cycling summaries are saved in
the owner's existing ride archive (`users/{uid}/rideArchive`) with source
`strava-api` and the shared archive ID `strava-export-<Strava activity ID>`, so
an activity that is already present (own bulk export or earlier sync) is never
saved twice. Runs, walks and other sports are skipped, as are rides that vRide
itself uploaded to Strava.

## Modes

- **Startup check** (`mode: incremental`): once per signed-in startup the app
  asks Strava only for rides after the newest synced ride (two days overlap;
  IDs dedupe). Without any synced ride it checks the current calendar year.
  Only new rides are saved. A toast reports the result, also "no new rides".
- **Sync all data** (`mode: full`): Settings, period "All years". Scans the full
  history in resumable pages.
- **Year selection** (`mode: year`): Settings, pick a year. Scans only that
  calendar year (Europe/Amsterdam). Completed years are marked with a check.

Each mode has its own server checkpoint in `stravaSyncProgress/{uid}/checkpoints`.
A Strava 429 pauses all modes until the waiting period ends; it is never retried
automatically. Existing archive rides, deletion markers and other vRide data are
never overwritten or deleted. Changes to previously synced rides are marked for
review. Missing heart rate, cadence and power are stored as `null`; power that
Strava estimated without a power meter is not stored as sensor data. No GPS
streams are requested during sync.

If the athlete revokes access on Strava (401, or a rejected token refresh), sync
is switched off and the app asks to reconnect. Disconnecting revokes the token
at Strava (`/oauth/deauthorize`) and removes tokens and sync state; rides already
saved stay in the archive and can be deleted per ride.

## Configuration

Netlify Functions use `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`,
`APP_ORIGIN` and `STRAVA_CALLBACK_URL`. Firebase Admin uses the existing
server-only `FIREBASE_SERVICE_ACCOUNT_JSON`. Persistent sync additionally needs
`STRAVA_SYNC_ENABLED=true`; without it the sync panel stays hidden and the sync
routes answer 403. Keep all credentials in Netlify's environment variables.
Tokens are only stored in `stravaConnections` (Admin SDK); Firestore rules deny
all browser access to the Strava server collections.

For the documented production origin, the existing callback route is
`https://vride-cycling.netlify.app/api/strava/callback`. The Strava settings page
asks for the authorization callback domain, `vride-cycling.netlify.app`.

Strava's API agreement (https://www.strava.com/legal/api_policy) restricts
storing Strava API data. Check that it allows this use before setting
`STRAVA_SYNC_ENABLED=true`.

## Development

Run `npm ci`, `npm run typecheck`, `node tools/build-strava-api.cjs --check`,
`npm run build` and `npm test --prefix netlify/functions`. After editing the
TypeScript helpers, regenerate their committed JavaScript with
`node tools/build-strava-api.cjs`. Real Firestore transaction behavior:

    cd firebase/tests && npx firebase emulators:exec --only firestore \
      --project demo-vride-a18fa \
      "node ../../netlify/functions/test/emulator/strava-store.emulator.mjs"
