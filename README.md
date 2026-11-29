# Indoor Cycling Studio AI — ICSA cycling

A browser-based indoor cycling studio for smart trainers, built-in routes and GPX routes. The landing page is `/`; the ride studio is `/ride.html`.

## Run locally

Run `node server.cjs`, then open http://localhost:8791. The server listens only on this computer. The frontend uses Firebase Authentication with Google. Firebase rules and authorized domains must be configured before cloud data or multiplayer will work. The local server's older account and Strava endpoints are legacy prototypes; do not expose that server to the internet.

Ride history, routes and settings use per-user browser storage and Firestore synchronization. Conflicting versions require a choice. Trainer and heart-rate connections and export-folder permissions remain device-specific. Existing local data is not automatically imported. Do not publish `.vride-local/` or secrets.

## Strava

Direct Strava synchronization requires a configured Netlify server function and a registered Strava application. The function verifies Firebase identity and stores tokens in server-only Firestore collections. It is unavailable until the server credentials, callback URL and security rules are configured. See `netlify/functions/README.md`. Disconnect removes the local link; revoke access on Strava separately if desired.

Upload a saved ride from its results screen, or enable automatic upload in Settings → Export. Automatic upload is off by default and applies only to saved rides. Strava processes uploads asynchronously. The results screen displays processing, success or failure. TCX and GPX export remain available. Strava receives a stationary virtual ride with the TCX measurements; the TCX does not include a GPS track.

## Multiplayer

Live position sharing is opt-in. Firebase Realtime Database stores temporary positions for signed-in riders, with disconnect cleanup; matching fixed routes and World Map segments are shown nearby. Generated terrain and imported GPX do not broadcast positions because their geometry is not shared. Position sharing requires the deployed database rules.

## Public deployment

Netlify builds the public app with `tools/build-netlify.cjs`; its allowlisted output excludes local data and backend source. Netlify Functions provide the Strava API separately. Deploy and independently validate Firebase security rules, configure the authorized site domain, set server-only secrets, and perform live two-user and Strava checks before relying on the hosted service. The local Node server is not the production backend.

## Features and credits

The app supports Bluetooth FTMS smart trainers, optional heart-rate devices, ride metrics, GPX import and local export. Web Bluetooth requires a compatible browser and HTTPS or localhost. The PWA caches part of the app shell; Three.js and optional map tiles require network access. Tacx NEO Road Feel is experimental and disabled by default.

Textures: Poly Haven (CC0). Terrain: Environment Agency LiDAR Composite DTM, Open Government Licence v3.0. Roads, woodland and field boundaries: © OpenStreetMap contributors, ODbL. 3D engine: Three.js (MIT). The code is MIT licensed; the credited course data retains its own licence terms.
