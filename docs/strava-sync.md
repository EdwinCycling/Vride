# Strava ride sync

Enable the sync in Settings under the Strava connection. Strava asks for
activity read access, including private rides. On each signed-in startup the
app scans the athlete's activities in pages and saves cycling summaries in
the owner's existing ride archive. Runs, walks and other sports are skipped.
The toast reports the number added. Settings can also start or disable sync.

The server stores the checkpoint separately. A rate limit pauses the scan
until the next manual run or startup after the waiting period. Existing
archive IDs and deletion markers are respected. Changes to previously synced
rides are marked for review and are never silently overwritten. No GPS streams
are requested during sync. Summary metrics are available to the analysis
workspace; recorded interval analysis requires actual recorded samples.

## Configuration

Netlify Functions use `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`,
`APP_ORIGIN` and `STRAVA_CALLBACK_URL`. Firebase Admin uses the existing
server-only `FIREBASE_SERVICE_ACCOUNT_JSON`. Keep all credentials in
Netlify's environment variables. Never put tokens or secrets in client code.

For the documented production origin, the existing callback route is
`https://vride-cycling.netlify.app/api/strava/callback`. The alternative
`/auth/callback` route is also supported. The Strava settings page asks for
the authorization callback domain, `vride-cycling.netlify.app`. The full
redirect URI must match the configured callback URL.

The API policy currently limits caching and prohibits persistent Strava API
archives without an applicable permission. Obtain appropriate written
permission from Strava before enabling this persistent sync in production.
See https://www.strava.com/legal/api_policy sections 5.5 and 6.2.

## Development

Run `npm ci`, `npm run typecheck`, `node tools/build-strava-api.cjs --check`
and `npm run build`. After editing the TypeScript helpers, regenerate their
committed server-side JavaScript with `node tools/build-strava-api.cjs`.
Netlify Functions retain the existing Firebase bearer authentication and
server-side OAuth state store. No separate Express session or popup is used.
