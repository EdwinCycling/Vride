# Review sync with Codex mobile Google QR fix (.29)

Normal two-parent merge, 26 December 2026. Existing review `10aa606` (.28
runtime `b06fa2f`, with two later HOLD evidence checkpoints) and current main
`973b0f57263965955b6cb8ef906712c8df0a86f8` (Codex 1.20261226.03), common
ancestor `93a7fcf`. The mobile Google QR sign-in fix belongs to the existing
Codex stream. Preserve its exact five auth/UI/test blobs:
`assets/companion-controller.css`, `firebase/companion-remote.js`,
`firebase/vride-firebase.js`, `remote.html`, `tools/companion-signin.test.mjs`.
Every blob equals main, no handmade auth changes. The only conflicts were
shell cache number and visible version. Retain the complete review shell
module union (all .28 route/scenery/terrain modules); advance shell 350 and
visible .29 once. Main's obsolete lower cache/version are not copied back.
No route geometry, selector, Strava, analysis, terrain, trainer or native QA
activation is changed by this merge. Main remains separately owned by Codex.

65/65 targeted tests on merged tree PASS, including new companion sign-in,
QR pairing/protocol, Firebase session/presence, account scope/settings and
existing Pienza, source terrain, cut normals, Sella spruce, atmosphere and
route catalogue. TypeScript noEmit PASS. No sign-in/account writes were
performed by this verification. Edwin reported that .03 phone login works
in the separate Codex session; this is user-confirmed phone login only, not a
verified physical trainer ride or a guarantee of other mobile controls.

Public build PASS, including original route-gate/source regeneration and
5/5 build weather checks. Built seven relevant auth/UI/ride/cache/version
files hash-identical to their source. No production deployment by this
merge.
