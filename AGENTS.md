# Vride repository instructions

- Keep the user-visible version in `version.js` as the single source of truth.
- For every completed user-visible change or release, run `node tools/bump-version.cjs` once before the final verification and commit. Format: `1.YYYYMMDD.NN`, with the calendar day in Europe/Amsterdam and a two-digit daily sequence starting at `01`. The script advances an existing same-day version and resets the sequence on a new day. Do not bump for repeated tests or unchanged builds.
- Keep the version visible on the route-selection page. Include `version.js` in each deployment and keep it out of stale service-worker caches.
- Do not publish local test data, `.vride-local`, credentials, or secrets. Build the public site using the allowlist in `tools/build-netlify.cjs`.
- Use `main` as the single shared integration and test baseline. Eddy works on routes and terrain. Analysis, training and Strava work use the same baseline. Fetch and check `main` before starting and before integrating. Keep isolated work branches temporary, preserve other builders' changes and coordinate overlapping files. Do not merge private or HOLD route work without its release checks. Record the integrated commit and visible version when handing work over.
