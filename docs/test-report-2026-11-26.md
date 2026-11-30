# ICSA local crash and ride QA

**Date:** 26 November 2026  
**Target:** local server on port 3050  
**Result:** the reproduced startup failure is fixed; Codex browser, Chrome and the local simulated ride flow passed. Real trainer behavior and frame-rate benchmarks remain unverified.

## Cause and changes

- The one-second telemetry timer read `grade` while the asynchronous Three.js scene was still being built. `grade` was declared later in the module, so it was still in JavaScript's temporal dead zone. The browser logged `ReferenceError: Cannot access 'grade' before initialization` repeatedly, then replaced the loading message with a generic graphics-start failure. `grade` is now declared before the timer.
- The language observer could rewrite the same text and attributes it was observing, creating repeat mutation work. It now writes only when the translated value differs.
- The ride page still referenced the old unversioned translation script. Both entry pages now load `/i18n.js?v=7`, and the service-worker shell cache is `icsa-shell-v7`.
- Saving a completed ride now refreshes the in-page ride count and history list immediately.
- Existing renderer work also caps pixel ratio, antialias samples, light-ray samples, and vegetation density, and yields during large scenery builds.

## Verification

| Check | Result | Evidence |
| --- | --- | --- |
| Reproduce the ride startup failure | PASS | Browser console repeatedly showed the `grade` temporal-dead-zone error; boot overlay changed to the generic graphics-start error. |
| Updated ride startup in Codex browser | PASS | Ride page rendered; route details and Settings/profile tab opened; the page remained interactive through a 35-second observation. |
| Updated studio in Chrome | PASS | Marketing landing and `/ride.html` loaded; after 15 seconds, loading was complete, the route launcher was visible and there were no console errors. Settings/profile tab responded. |
| No-trainer guard | PASS | Chrome showed “Connect trainer to ride” disabled while the trainer was disconnected. |
| Simulated ride controls | PASS | On the isolated `127.0.0.1` origin: selected Beaufort 3 headwind, started, paused, resumed, opened end confirmation, and ended/saved. |
| Saved ride analysis | PASS | Result dialog showed date, route, duration, distance, power, speed, cadence, heart rate, ascent, work, calories and the automatic local-save status. |
| Ride-history refresh | PASS | After a second short simulated ride, the history count immediately changed from 1 to 2 and both rows appeared without reloading. |
| Current browser console | PASS | No errors or warnings on the final simulated run or Chrome ride page. |
| JavaScript and locale syntax | PASS | The inline ride module, `i18n.js`, `sw.js`, and `locales.json` parsed successfully. |
| Local server resources | PASS | Earlier direct HTTP checks returned 200 for the landing page, ride page, manifest, service worker, locales and app icon. |

## Limits

- The simulator uses generated telemetry and does not prove Bluetooth pairing, Tacx Road Feel, or trainer resistance with physical hardware. Chrome correctly had no trainer connected during this check.
- No Strava upload was made. The test checked the locally saved analysis only.
- No frame-rate or memory benchmark was collected. The scene completed in the observed browser sessions, but this is not a performance benchmark across machines.
- Two synthetic test activities are saved under the separate `http://127.0.0.1:3050` browser origin. The normal `http://localhost:3050` origin and its ride history were not used for the simulated rides.

Port 3050 remains running. The Codex browser and Chrome studio tabs were left open for continued use.
