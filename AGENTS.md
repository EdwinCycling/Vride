# Vride repository instructions

- Keep the user-visible version in `version.js` as the single source of truth.
- For every completed user-visible change or release, run `node tools/bump-version.cjs` once before the final verification and commit. Format: `1.YYYYMMDD.NN`, with the calendar day in Europe/Amsterdam and a two-digit daily sequence starting at `01`. The script advances an existing same-day version and resets the sequence on a new day. Do not bump for repeated tests or unchanged builds.
- Keep the version visible on the route-selection page. Include `version.js` in each deployment and keep it out of stale service-worker caches.
- Do not publish local test data, `.vride-local`, credentials, or secrets. Build the public site using the allowlist in `tools/build-netlify.cjs`.
