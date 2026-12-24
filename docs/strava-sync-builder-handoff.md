# Strava sync builder handoff

## Integration

1. Fetch origin and inspect the target branch, worktree and active worktrees.
   Preserve all existing changes. Use a separate worktree for integration.
2. Locate the Strava sync commit on `origin/feature/strava-owner-sync-20261224`.
   Review its diff and cherry-pick the commit onto the integration branch.
   Resolve overlaps against the current implementation, especially
   `ride.html`, `netlify/functions/strava.mjs`, `netlify/functions/strava/core.mjs`,
   `assets/durable-history-controller.mjs`, `assets/analytics-summary.mjs`,
   `sw.js` and `version.js`. Preserve the other thread's changes.
3. Keep the existing Firebase authentication and Netlify Functions architecture.
   The sync uses the existing owner archive, with source `strava-api` and
   the shared Strava activity ID for deduplication. Never label API data as
   `user-supplied-strava-bulk-export`.
4. Verify owner isolation, exact decimal string IDs, tombstones, changed-ride
   review markers, missing heart rate as null, no GPS or secrets in output,
   rate-limit checkpoints and startup toast behavior. Never automatically
   retry after HTTP 429. Review the real Firestore transaction behavior.
5. Run `npm ci`, `npm run typecheck`,
   `node tools/build-strava-api.cjs --check`, `npm run build` and the Strava
   and owner-original tests. If editing the TypeScript helpers, regenerate
   their committed JavaScript with `node tools/build-strava-api.cjs`.
   Run emulator-backed tests with the Firebase emulators available. The
   previous broad run also found a pre-existing GPX hash mismatch.
6. Resolve the visible version and service-worker cache against the target
   branch. Follow AGENTS.md for the integrated change. Verify the final diff
   before committing and pushing the integration branch.

## Production gate

Strava's API policy sections 5.5 and 6.2 restrict persistent API archives.
Obtain applicable written permission before enabling or deploying this
permanent sync. Do not treat OAuth consent as Strava's permission. Do not
deploy, change production configuration or run a real-account sync as part
of this merge without explicit authorization.

The existing Netlify variables are `STRAVA_CLIENT_ID`,
`STRAVA_CLIENT_SECRET`, `APP_ORIGIN`, `STRAVA_CALLBACK_URL` and
`FIREBASE_SERVICE_ACCOUNT_JSON`. Keep their values server-side. The
documented callback is `https://vride-cycling.netlify.app/api/strava/callback`.
Check actual environment configuration without printing secret values.
