# vRide Mobile Companion

## Goal

The `/remote` page connects a phone to the ride running on a desktop. It is a live bike computer and remote control, not a ride simulation. Firebase is the source of live snapshots, and the desktop remains authoritative.

## Live screen

- Show the actual connection state: pairing, live, stale, offline, or disconnected.
- Display live duration, speed, power, heart rate, cadence, distance, and route name from the desktop snapshot.
- Offer Start only when a connected trainer is ready. Offer Pause, Resume, and End only for the matching ride state.
- Ask whether to save when ending a ride. Do not send the end command before the phone confirms.
- Show only the left, straight, or right branches currently offered for an announced World Map junction.
- Disable controls when the desktop is offline or its snapshot is older than five seconds.
- Request screen wake only after a tap; release it when the phone page is hidden.

## Pairing flow

The desktop creates the session in Firebase and requests a same-origin QR image from `/api/companion/qr`. The mobile page reads the session and secret from the URL fragment, clears browser history, signs in with Google, and writes a one-time claim to Firebase. Pair tokens expire after 90 seconds and cannot be reused. Either endpoint can disconnect the session.

Use the existing dark navy palette, mint for live state, amber for pause, and red for ending. Keep touch targets large, preserve safe-area padding, provide visible keyboard focus and live announcements, and avoid horizontal scrolling on narrow iPhone widths.

## Files

- `remote.html` and `assets/companion-controller.css`: mobile interface.
- `firebase/companion-remote.js` and `firebase/companion-desktop.js`: Firebase client connection and control flow.
- `netlify/functions/companion-qr.mjs`: same-origin pairing QR creation.
- `firebase/database.rules.json`: participant access and payload validation.
