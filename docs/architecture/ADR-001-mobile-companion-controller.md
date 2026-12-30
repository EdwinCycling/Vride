# ADR-001: vRide Mobile Companion Controller

- **Status:** Accepted; implementation uses Netlify and the existing Firebase project.
- **Date:** 2026-11-30
- **Decision owner:** vRide product owner

## Goal

The desktop vRide page owns the 3D scene, route runtime, trainer and sensor connections, and live ride state. A phone acts as a large-button controller and compact bike computer. Losing the phone connection must never stop or reset the desktop ride.

## Decision

1. **Desktop is authoritative.** Route, distance, timer, metrics, trainer behavior, junction options, and ride state come from the desktop. The phone displays a live snapshot and sends only an allow-listed command.
2. **Mobile route:** serve `/remote` from the same Netlify site. The page is a lightweight PWA screen; it does not load the ride scene or pair to Bluetooth.
3. **Hosting and transport:** Netlify serves the mobile page and renders the QR code. The existing Google sign-in authenticates both devices. Firebase Realtime Database carries live snapshots and commands; it does not store the ride history.
4. **One-time pairing:** the desktop creates a random session and 256-bit token. The QR points to `/remote#pair=<session>.<token>`; the phone removes the fragment before Google sign-in and writes a one-time claim to a token-scoped RTDB path. Rules allow that write only for the matching pending token and before its 90-second expiry. The desktop binds the claimant UID and clears the token. A session expires after six hours and either endpoint can revoke it.
5. **Realtime access:** the RTDB rules allow reads only to the controller and the claimed phone identity. The desktop writes snapshots and command acknowledgements; the phone writes allow-listed commands. The QR-rendering function has no Firebase Admin credential and receives only a same-origin pairing link.
6. **Transient traffic:** the desktop publishes a compact snapshot once per second. Discrete commands are sent only after a phone action. Reconnecting clients use the latest snapshot; queued commands older than five seconds are rejected. The phone marks stale data and disables controls. A disconnect never ends the ride.
7. **Safe commands:** `start`, `pause`, `resume`, confirmed `end`, a route choice offered for the current announced junction, and camera or window visibility changes during a ride. Each command has a unique ID, sequence, and send time. Both RTDB rules and the desktop validate the command. Ending on the phone requires choosing whether to save the ride.
8. **Screen awake:** request the Wake Lock only after a phone tap, detect unsupported browsers, and release it when the page is hidden. Wake Lock failure does not affect the ride.

## P1 scope

- One active phone paired by QR code.
- Start, pause, resume, and confirmed end with save/no-save choice.
- Available left, straight, and right World Map branches; hide choices that are not offered. Fixed routes and planned circuits do not expose unsupported branch controls.
- Live duration, speed, power, heart rate, cadence, and distance.
- Reconnect and stale-data states, phone screen-awake control, and desktop ride continuity while the phone is offline.

The phone also offers separate Windows, Voice and Camera tabs. Voice recognition runs on the phone only after a tap, when supported by the browser. The desktop applies the same allow-listed view commands used by the buttons. The phone shows the currently published view state and disables these controls when the snapshot is stale or updated rules are unavailable.

Trainer resistance, map/profile display, audio and haptic turn alerts remain later phases.

## Data and privacy

Pairing records contain the controller UID, companion UID after claim, the short-lived pairing token while pending, status, and creation/expiry/revocation timestamps. RTDB rules restrict session reads to participants, and the desktop clears the token immediately after a claim. Live measurements stay in the transient snapshot and are not added to Firestore ride history. Do not include email, account profile, or location in companion snapshots.

## Deployment requirements

- Use the existing `vride-a18fa` Firebase project and its Realtime Database.
- Deploy the repository's RTDB rules before using the pairing endpoints.
- Deploy updated RTDB rules when adding camera and visibility controls. The desktop falls back to the original snapshot if older rules reject the new fields, preserving existing ride controls.
- Deploy to a Netlify preview first, then test with a real desktop and phone on the same HTTPS origin.

The existing local Node server remains a prototype and is not part of hosted companion transport.

## Alternatives

- **BroadcastChannel or localStorage:** works only in one browser storage context and cannot connect a separate phone.
- **A long-running Node WebSocket server:** unsuitable for a static Netlify deployment.
- **Public Realtime paths or QR tokens as database keys:** rejected because they make possession of a database path the only access check.

## References

- [Firebase Google sign-in](https://firebase.google.com/docs/auth/web/google-signin)
- [Firebase Realtime Database security rules](https://firebase.google.com/docs/database/security)
- [Firebase Realtime Database transactions](https://firebase.google.com/docs/database/admin/save-data)
