# ADR-001: vRide Mobile Companion Controller

- **Status:** Accepted as the target architecture; local concept UI only in this change.
- **Date:** 2026-11-29
- **Decision owner:** vRide product owner

## Context

The desktop vRide page owns the 3D scene, route runtime, trainer and sensor connections, and live ride state. The phone should be a large-button controller and compact bike computer, not a second ride simulation. A disconnected phone must never stop or reset the desktop ride.

The current Node server is a local prototype. It binds to `127.0.0.1`, keeps login sessions and multiplayer presence in process memory, and stores local account/Strava data outside the public site. It cannot act as a shared phone-to-desktop service when the static app is hosted on Netlify. The repository has no Netlify or Supabase project configuration today. This ADR does not deploy a site, create a database project, or write to a hosted database.

## Decision

1. **Desktop is the source of truth.** It owns route, distance, ride timer, metrics, trainer/Bluetooth behavior, available junction choices, and whether a ride is active. The mobile page renders snapshots and sends a small allow-listed command set.
2. **Mobile route:** serve a lightweight PWA page at `/remote` from the same static origin as vRide. It does not render Three.js or pair to Bluetooth.
3. **Hosting and transport:** Netlify serves the static pages. Supabase Auth, Edge Functions, Postgres RLS, and private Supabase Realtime channels provide cross-device pairing and transport. Do not run a long-lived WebSocket server in Netlify Functions.
4. **No separate user account for pairing:** use Supabase anonymous sign-in for each endpoint. It collects no email or password, but it still creates an anonymous Auth identity. RLS must distinguish anonymous users with the JWT `is_anonymous` claim; do not authorize with user-editable `user_metadata`. Existing vRide user accounts and saved ride history remain a later, separate account-linking step.
5. **Pairing:** the desktop asks a server-side Edge Function to create one pending pairing. The function generates a cryptographically random one-time token, stores only its hash, and gives it a short lifetime (90 seconds). The QR points to `/remote#pair=<token>` so the raw token is not part of the HTTP request. The mobile page reads the fragment, immediately removes it from browser history, signs in anonymously, and submits the token to a claim function. Claim is atomic and one-use; the function binds the mobile anonymous user to the session. A session has a maximum lifetime and is revoked when the ride ends or the desktop disconnects it.
6. **Realtime authorization:** use a private topic such as `vride:companion:<session-uuid>`. RLS on `realtime.messages` permits only the two authenticated identities bound to that unexpired session. The session table itself has RLS and no public insert/update path. Service credentials remain in Edge Function secrets, never in the browser.
7. **Ephemeral traffic:** use Realtime Broadcast for ride snapshots and commands. Send a compact snapshot about once per second and discrete commands only on user action. Do not store the live metric stream in Postgres. Presence can show the connected/disconnected state, but is not the transport for frequent telemetry. On reconnect the phone requests a fresh desktop snapshot; queued commands are discarded. A stale snapshot is visibly marked.
8. **Command safety:** accept only `start`, `pause`, `resume`, `end`, and a route choice that matches an option currently offered by the desktop at the active junction. Include an idempotency ID and sequence number. The desktop validates every command and remains usable when the phone or Realtime is offline. Ending a ride requires confirmation on the phone.
9. **Screen awake:** request the Screen Wake Lock only after an explicit mobile tap, feature-detect support, and release it when the page becomes hidden or the ride ends. Wake Lock failure does not affect the ride.

## Scope by phase

### P1 — first connected release

- QR pairing and one active mobile controller.
- Start, pause, resume, and confirmed end.
- Links / rechtdoor / rechts only when those branches are offered by the active route.
- Live duration, speed, power, heart rate, and distance.
- Reconnect, stale-data state, phone screen-awake control, and desktop ride continuity offline.

### P2

- Trainer resistance controls when the connected trainer supports FTMS control.
- Camera, route map/profile, audio, and haptic turn alerts.

### P3

- Training-program controls, voice control, and Apple Watch integration.

## Data model direction

The pairing row is temporary infrastructure, not a ride record. It needs a session UUID, controller Auth UID, companion Auth UID, hashed one-time token while pending, status, `created_at`, `expires_at`, and revocation/claim timestamps. Delete expired rows with a scheduled cleanup. Do not persist power/heart-rate history in this table. When vRide account storage is introduced, saved rides can use an explicit owner-user foreign key and RLS; anonymous pairing identities must not silently become permanent owners.

## Consequences and deployment gates

- The current UI-only concept is not connected and must not show a live “Connected” state.
- A real pairing release requires a selected Supabase project, anonymous Auth enabled, private Realtime channels enforced, schema/migrations, Edge Functions, RLS tests, rate limits for anonymous pairing, and review of the project’s Realtime quotas and privacy retention.
- Netlify still needs a project and environment configuration. The current local account, Strava, and in-memory APIs need a separate hosting decision; this companion ADR does not make the existing local server production-ready.
- No hosted database writes, project creation, deploy, or public release are authorized by this ADR.

## Alternatives considered

- **BroadcastChannel/localStorage:** only connects tabs in the same browser storage context, so it cannot pair a desktop and iPhone.
- **The current Node process:** local-only bind and in-memory sessions do not provide reliable shared production state.
- **Public Realtime topic with an opaque URL token:** rejected because subscription and topic access would not be protected by a private-channel RLS membership check.
- **Postgres Changes for every metric:** rejected for transient, frequent snapshots; Broadcast is the intended low-latency message path, while Postgres holds only pairing metadata.

## References

- [Supabase Anonymous Sign-Ins](https://supabase.com/docs/guides/auth/auth-anonymous)
- [Supabase Realtime Authorization](https://supabase.com/docs/guides/realtime/authorization)
- [Supabase Realtime Broadcast](https://supabase.com/docs/guides/realtime/broadcast)
- [Supabase Realtime Presence](https://supabase.com/docs/guides/realtime/presence)

