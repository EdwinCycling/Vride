# Strava integration: feasibility and configuration

Status: updated 30 November 2026 against Strava's official developer documentation. The repository contains server-side OAuth/token and activity-upload code; reading activities and importing their GPS routes is not implemented. Direct API access is technically possible, subject to the scope, rate-limit, retention, display, and use restrictions below.

## What an ICSA result can send

Strava's Uploads API accepts activity files in GPX, TCX, and FIT formats. The upload is asynchronous: the API returns an upload ID, then the client checks the processing status until Strava returns an activity ID or an error. Upload requires the OAuth `activity:write` permission. ICSA now exports a TCX from timestamped trainer samples with elapsed time, distance and available power/cadence/heart-rate data. For rides on an imported GPX route, ICSA can also export a GPX by mapping recorded distance onto the source route's GPS points. Generated courses have no real-world GPS position, so they are exported as TCX only.

Official references: [Uploads](https://developers.strava.com/docs/uploads/), [API reference: upload activity](https://developers.strava.com/docs/reference/#api-Uploads-createUpload).

## Current OAuth and upload code

Strava uses OAuth 2.0. The repository has OAuth start/callback, connection-status and disconnect handlers, token refresh, and TCX upload/status handlers in `server.cjs` and `netlify/functions/strava/`. The browser calls the connection and upload endpoints. The Strava client secret and refresh token are handled server-side. The current authorization request asks for `read,activity:write`, and the upload path checks `activity:write`. This is source-code support; it does not establish that Strava credentials, live OAuth, Firestore, or a Netlify deployment are configured.

Official references: [Authentication and token refresh](https://developers.strava.com/docs/authentication/), [Getting started and app registration](https://developers.strava.com/docs/getting-started/).

## Showing activities and importing one as a Vride route

This is technically possible through Strava's API, but the read path is not present in the current Vride handlers:

1. **Authorize activity reading.** Strava's current OAuth scopes distinguish `activity:read` (Everyone/Followers activities) from `activity:read_all` (also Only You activities). The existing authorization request does not ask for either scope; the legacy `read` scope alone does not grant activity access under the current scope definitions. Ask only for the scope the user needs and show what it grants before connecting. [Authentication](https://developers.strava.com/docs/authentication/), [OAuth scope update](https://developers.strava.com/docs/oauth-updates/).
2. **Load a small activity list first.** `GET /athlete/activities` supports date filters (`after`, `before`) and numbered pages; the documented default page size is 30. It has no text-search parameter. Vride can show the first page, let the user search/filter the metadata already loaded, and load more pages only on request. A title search across the full history would require paging through more metadata. Do not fetch GPS streams for every listed activity.
3. **Fetch route data only after selection.** For a completed activity, `GET /activities/{id}/streams` can return the requested `latlng`, `altitude`, and `distance` sequences. The API reference documents this as streams, not as an activity GPX download endpoint; Vride would need to convert the selected streams into GPX or feed them into the existing route parser. For a saved Strava route (a different resource from an activity), the API does have `GET /routes/{id}/export_gpx`; private routes require `read_all`. [API reference: activities, streams and route GPX](https://developers.strava.com/docs/reference/).
4. **Reuse Vride's GPX route workflow.** The converted track can enter the existing GPX analysis/import path, which already handles route preview and elevation-profile smoothing. Further smoothing of GPS geometry/road bends would be Vride-side processing; the Strava API supplies the source coordinates and does not smooth the route.

## Important Strava limits and terms for route import

- Default API limits are 100 non-upload/read requests per 15 minutes and 1,000 per day (the overall defaults are 200/15 minutes and 2,000/day). Newly created apps start with capacity for one athlete; additional capacity up to 10 and then beyond requires Strava's settings/review process. This supports lazy paging and fetching one selected route at a time rather than backfilling every ride. [Rate limits and athlete capacity](https://developers.strava.com/docs/rate-limits/).
- Strava's API Agreement effective 1 June 2026 says a user's Strava data can only be displayed to that user; its policy limits API-data caching to seven days and restricts storing geographic data beyond that exception. It also requires deletion when the user disconnects or requests deletion. A permanent Strava-derived GPX in Vride's saved-route library, or showing its geometry to other riders in a shared world, therefore needs written clarification/approval from Strava before implementation. [API Agreement](https://www.strava.com/legal/api), [API Policy: display, geographic data, retention and deletion](https://www.strava.com/legal/api_policy).
- The same API Policy prohibits using Strava API data and derived data to develop, train, evaluate, or operate AI applications. Vride's product name includes “AI”; whether a deterministic personal-route playback feature is considered use by an AI application is not resolved by the API docs. If the route data would reach an AI feature, treat that as blocked pending written Strava guidance. [API Policy §5.3](https://www.strava.com/legal/api_policy).

**Feasibility conclusion:** the API can provide a paged list and the selected activity's route streams. The UX can avoid large fetches by loading 30 summaries at a time and fetching a single route only after the user chooses it. The main open issue is policy: API-sourced GPS likely cannot be kept as a permanent saved GPX or exposed to other riders under the published 2026 rules. Until Strava clarifies that route-import use in writing, manual GPX import remains the lower-integration path, with its own data-handling terms to review.

## Immediate alternative: export your own activity as GPX

Strava's website lets an athlete download GPX from their own activity page using the More menu. Activities without GPS produce an empty or unusable GPX. Vride already accepts GPX files and can save the selected route locally. This is a manual file import, so Vride does not need to call the Strava activity-list or stream endpoints; do not infer permission to share the route with other people from the export option. [Strava Help: export activity files](https://support.strava.com/en-us/articles/15401919-how-do-i-export-my-strava-data?mobile_site=true).

Vride's existing smoothing changes elevation samples; it leaves the latitude/longitude path intact. That smooths the ride's height profile, not GPS corners. If “smoother” means the road line itself, that is a separate optional geometry change and would alter the recorded path.

## Does the user connect every ride?

No. After the one-time authorization for the ICSA Strava app, the app can reuse the authorization by refreshing its short-lived access token. The refresh token must be stored securely and the latest refreshed value retained. The user may need to authorize again if they revoke ICSA, the token becomes invalid, or ICSA requests a permission they did not grant. The results screen should still ask for a per-activity **Sync to Strava** action so nothing is uploaded without the rider's choice.

## Configuration sequence before enabling direct sync

1. Register an ICSA application in Strava's API settings and configure its callback domain. As of this research, Strava says creating an app requires a Strava subscription; new apps begin in single-player mode (the owner's athlete account only).
2. Configure the existing server-side handlers with the HTTPS callback, app ID/secret, and secure token storage. Store `client_secret` and refresh tokens only server-side, never in client code.
3. The current OAuth flow requests `activity:write` for upload. Add `activity:read` only for browsing Everyone/Followers activities, or `activity:read_all` if the user explicitly needs Only You activities; the 2026 route-import retention and AI-policy issues above must be resolved before enabling that feature.
4. From the result screen, send the selected TCX to the server, upload it to Strava, poll the upload status, then show the resulting Strava activity link or a clear error. Keep per-ride upload user-initiated and add duplicate protection using a stable per-activity external ID.
5. Request broader Strava access only if the app is later offered to additional athletes. API quotas and Strava's current developer rules also apply.

## Recommended delivery path

The results screen offers **Export TCX for Strava** and, when the ride used an imported GPS route, **Export GPX**. Exports can be downloaded or written to a user-selected folder in supported browsers; automatic export is optional. Upload the file manually in Strava. This requires no account connection or stored Strava credentials. The direct-sync handlers already exist in source; runtime credentials and the live deployment still need separate verification. Do not label a file download as completed sync.

Strava also announced an API host transition: its changelog says `https://api-v3.strava.com` becomes available starting 4 January 2027 while the existing `www.strava.com/api/v3` endpoint remains documented. Use the host documented for the actual integration launch date and verify the current changelog before release. [Strava API changelog](https://developers.strava.com/docs/changelog/).
