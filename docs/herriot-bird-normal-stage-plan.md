# Reverse Dales bird: bounded normal-pilot candidate, not published

## Accepted scope and remaining QA

Exact `.14` Swaledale reverse D35 full native flight was accepted in local QA
on `1ba6e325`; evidence summary `db73b878`. No production entry has been
enabled. The D35 witness used the authorized idle-only test checkpoint;
normal uninterrupted route lifecycle, D85 visual quality, and normal
application performance are separate acceptance questions.

For stronger natural visibility, `tools/herriot-bird-lead-audit.mjs` measures
the exact same Dales wall perch and same-side trajectory at D35 and D85.
All 55/45/40/35 m trigger leads pass the same full source sweep. The 35 m
variant starts at 34.92 m actual source distance rather than 54.69 m, uses
the identical ~33.853 m trajectory, and keeps at least 2.55 m horizontal
clearance from the road edge. D85 actual source stone top is 255.704 m;
it must be measured again on the actual native near wall. At 24 km/h the
35 m lead predicts 74.05° exit heading versus 52.72° at 55 m, and at
3 m/s it predicts 54.6°. These are CPU estimates, not camera acceptance.

The new closer option remains explicit local-only QA: `HERRIOT_RARE_STAGE=1`,
`HERRIOT_RARE_NEAR=1`, `HERRIOT_NATIVE_GPU=1`, `HERRIOT_DETAIL=85`, `HERRIOT_DIRECTION=reverse`,
`HERRIOT_SKIP_CHOOSER=1`. It stages the actual single existing wall at near
LOD (no model scale change), preserves the wall and bird UUIDs through the
idle checkpoint to 38 m before the source perch, remeasures the mounted
stone top and actual near-scene, and runs ordinary 24 km/h trainer frames
until a genuinely invisible exit. Full optical entry/exit guards remain.

The D35 accepted native run used the runner's default SwiftShader software
rasterizer, explaining its extremely low real-time frame cadence. That
result establishes geometry and lifecycle QA, not real GPU performance.
The D85 runner now requires actual Chrome's hardware WebGL path (same
`--enable-webgl --disable-software-rasterizer` flag pair as the independent
native tree QA), checks for known software fallback, uses 1360×900, and
records actual WebGL vendor/renderer plus mean/p50/p95 rAF timing during
the unchanged 24 km/h simulation. No extra per-frame scene raycasts.

## Native D85 hardware QA acceptance (.15)

Candidate `c90736e9` completed the exact reverse 35 m lead pilot on .15
with the NVIDIA Quadro T1000 Max-Q ANGLE Direct3D11 renderer, not
SwiftShader, canvas 1289×853, and no context loss. The actual existing
near-LOD wall top was y=255.889680 m. Hidden start and later visible perch
used the same wall UUID `6b529ba1-9b25-4a8b-a674-24ccf0d1bf0a` and same
articulated bird UUID `b98c7fdf-c382-42ca-bdc2-2b01bb2666da`. Real near-scene
revalidation passed. The rider's normal 24 km/h simulated progress advanced
44.772667 m in 8.489 wall seconds (6.7159 sim seconds), with 195 rAF timing
samples, mean 43.27 ms, p50 33.4 ms, p95 83.5 ms. The full actual bird path
33.854655888 m completed at rider progress 21736.123015 m; final pose
(-15687.693072, 262.262346, -13132.243714) was invisible by the actual
camera guard. Exactly one completed/spent event; no error, suppression or
fallback; model removed after invisible exit.

Real native screenshots in the local evidence directory
`vride-herriot-rare-bird-D85-20261231` are `rare-reverse-perched.jpg`,
`rare-reverse-takeoff.jpg` (clear bird silhouette above the detailed wall),
and `rare-reverse-flight-07.jpg`, with `rare-reverse.json` containing the
actual scene/identity/exit/renderer metrics. The later shot was captured
after the sampled 15.75 m mark, as the bird moved toward the left edge.
No model scale change and no actual screenshot substitution.

**D85 hardware reverse QA GO; production HOLD.** The pilot still uses a
local QA-only idle checkpoint, and therefore is not the full uninterrupted
22.47 km production lifecycle witness. Graphics/mode changes and a normal
ride still require explicit acceptance. The .16 release is not part of
this recorded .15 witness and must be checked separately.

## Standard normal-lifecycle QA on .16 (still no production gate)

The .16 branch adds an explicitly isolated normal-lifecycle test mode. It
does not expose the idle checkpoint, does not seek or freeze the route, and
uses the same ordinary actual 24 km/h trainer motion from the selected
reverse route start. Hardware D85 and the 35 m lead are required. The normal
smoke first requires a genuinely hidden mounted bird by 50 m, observes at
least 30 m of ordinary additional riding with the same hidden model/wall
identities and no visible event, then uses the actual pause UI and verifies
cleanup. This is a startup/lifecycle smoke, not a flight witness.

Run only in an authorized test environment with:

`HERRIOT_RARE_STAGE=1 HERRIOT_RARE_NEAR=1 HERRIOT_RARE_NORMAL=1 HERRIOT_NATIVE_GPU=1 HERRIOT_DETAIL=85 HERRIOT_DIRECTION=reverse HERRIOT_SKIP_CHOOSER=1 node tools/herriot-native-check.mjs`

An optional `HERRIOT_RARE_NORMAL_FULL=1` runs the whole actual route from
start to the natural event exit without a checkpoint; this is around 56
simulation minutes at 24 km/h and may take 70+ wall minutes on this hardware.
It is not a short test, and must not be silently accelerated or started
without an available GPU slot. Until it and visible pause/graphics lifecycle
checks pass, the normal production activation remains disabled. No normal
user route is modified in this branch.

## Bounded normal production candidate (.16, separate unreleased branch)

The next candidate contains the actual normal entry, not an activation on
published main. It checks the precise reverse route record
`herriot-swaledale-reverse@herriot-dales-r2-e397105b1e9c47df`, route length
22470.675682 m, and D85–100 graphics, selected ordinary single ride,
no live/TT/peloton/pacers, and start progress <=50 m. It fails closed if
the account/mode state is unknown, the actual wall owner is absent, the
native start is visible, the route record changes, the actual near scene
cannot revalidate by takeoff, or any physical guard rejects the path.
Only the measured reverse Dales perch can start, once per ride. Forward,
all other routes and all other rare events remain disabled.

Normal startup does not depend on `qaHerriotRare*` or `qaPlacement` flags.
Only the local testTrainer exposes the diagnostic/idle checkpoint hook.
The explicit test runner `HERRIOT_RARE_PRODUCTION_CHECK=1` (with the D85
hardware reverse stage options above) navigates without those QA flags,
checks that the real normal pilot staged hidden at the actual start, then
uses the local test-only idle checkpoint and ordinary actual 24 km/h motion
for the full real trigger/exit. `HERRIOT_RARE_PRODUCTION_GROUP=1` is a
separate native exclusion test: actual peloton setting, no rare runtime or
model. Neither changes the production activation criteria or fabricates a
physical ride; the full uninterrupted 21.7 km approach remains unrun.

Mode/detail lifecycle: an unseen staged actor is canceled invisibly. A
real pause holds an already-visible pose stable (no motion/new trigger),
then resumes the same state if the mode stays eligible. A visible perched
actor affected by mode/graphics changes becomes passive, never triggers,
and retires only once invisible. A previously committed visible off-road
flight may naturally finish its already-audited trajectory and retire;
no new group/live event, no retargeting or rider controls. The pinned
existing wall remains stable until it is safe to release. Unexpected
physical obstruction or changed support fails closed; this is a safety
fallback, not successful visual acceptance. These transitions have CPU
regression coverage and still require normal native lifecycle checks.

Release status: **candidate only, not main or Netlify** until combined .16
hardware proof and review. The previous .15 D85 native checkpoint result
remains separate from this actual normal startup candidate.

## Entire physical-route source audit

At 10 m stations along the `.14` 22,470.676 m reverse source, the Dales wall
perch at 21,738.676 m has exactly one physical-near interval:

| Radius | Route progress interval | Source leg |
|---|---|---|
| 500 m | 21,220–22,250 m | Dales road only |
| 270 m (D85 reach) | 21,470–22,010 m | Dales road only |
| 170 m (D35 reach) | 21,570–21,910 m | Dales road only |

No earlier pass on another leg comes within 500 m. No later pre-trigger
source heading >55° was found inside 500 m, so a hidden late-frustum stage
is currently unsupported. The actual native reverse starting camera
already verified hidden framing. These source results do not replace a
continuous native normal ride; they constrain a bounded design.

## Proposed production flow (disabled until verified)

1. Restrict exact `herriot-swaledale-reverse`, selected ordinary single ride,
   no peloton, TT, races, live or other riders. Require the initial actual
   camera's whole perch envelope outside its frustum, existing wall root
   hidden, and ride progress <=50 m. Unknown mode or late scene => skip.
2. Prewarm *one* existing planned wall map key and one actual articulated
   bird, no duplicate library or fixture. Choose near LOD for D85 and far
   LOD for lower graphics; pin this actual root until the bird finishes.
   Keep both invisible outside the ordinary stream window. Hidden idle
   pose is cached, no repeated wing animation, no raycast polling, no draw.
   Retained resources are one wall and one small actor; profile actual
   memory, draw calls and frame pacing against a no-event normal ride.
3. Keep the same identity throughout the actual 22.47 km ride. No production
   seek/checkpoint. Revalidate actual camera/contact and fresh near scene
   before the trigger; maintain measured same-side clearance. No rider
   speed, trainer or collision changes. A changing route or mode cancels
   the event and no later event can spawn from the old session.
4. Native D85/35 m acceptance first, then controlled actual normal
   start-to-finish ride (or sufficiently evidenced continuous real route
   session), model/root retention, route re-entry, pause/end/mode changes,
   and two laps without a repeated active event. Do not equate QA checkpoint
   with uninterrupted runtime acceptance. A graphics threshold change while
   hidden can safely cancel; while visible, define an out-of-view retirement
   strategy rather than silently swapping the wall or popping the actor.
   The present QA candidate cancels on such change, so this is not yet a
   production visual acceptance. No normal gate change before these pass.

## Subsequent separate source pilots

- Askbaro `781f38db`: Upper Dale 1020 both directions is a promising first
  off-road collie retreat; 8 m away from road, source edge clearance
  4.7→12.7 m, 2.30% grade / 1.95% crossfall. Market 360 forward only.
  Re-sweep actual rendered terrain and owners, use shared collie gait,
  hidden staging, safe final resting pose/retirement only when out of view.
- Astra `ec6a5f22`: Dales 602 forward airborne curlew flypast is a separate
  source candidate. Smooth vertical hinge, validate finer swept footprint
  (≤0.5 m samples), actual native terrain/trees/road/other owners and rider
  eye clearance; require verified continuation to invisible exit. No
  pursuit/repositioning or unsupported road crossing. Keep HOLD until
  native acceptance. Do not combine with the perched pilot.
- Pedestrian crossing has zero accepted physical source paths; cars remain
  HOLD on visible exit. No guess or fabricated fallback.

## Updated .16 normal production pilot evidence

The earlier proposed QA-only design above is superseded by the bounded normal
pilot in candidate `aab7d17fc9dc86820df6b2303bb0858fbf796927`, based on .16
`2e16f01d6dc3b409d97215cc81bc0e3610bbdd0f`. It is not published to main or
Netlify; only the separate candidate has the normal entry enabled. Exact
route record and reverse, D85+, ordinary explicit free single mode, no
peloton, live, TT or active pacers, progress in the first 50 m, actual full
frustum-hidden entry, and actual existing hidden wall owner are required.
The stream pins one existing near wall, preserves identity, and retires
only after the actual invisible exit. No repeated event on a second lap.
Mode/detail changes suppress any newly triggered event; an already-visible
perch or committed flight is retained safely until invisible when physical
contact remains verified. Pause freezes visible state rather than popping.

CPU targeted tests 28/28 and build passed; full continuous source lifecycle
through two 22.47 km laps was exercised in CPU tests, not in native Chrome.

Native local QA at D85 (normal app entry without `qaHerriotRare*` or
`qaPlacement` URL flags) ran on NVIDIA Quadro T1000 Max-Q D3D11, canvas
1289 x 853, context not lost. An authorized local testtrainer idle checkpoint
advanced the *same* normally staged actor into the measured approach.
Hidden actual start and fresh near revalidation passed; the same wall UUID
`e7fde727-0fce-4a6f-b734-2035e5097b8d` and bird UUID
`0891a806-e39a-4d28-b3c0-f86706e96dad` were retained. Actual stone top
255.889680135 m. Normal 24 km/h motion advanced 45.86 m in 6.879 simulation
seconds over 8.503 wall seconds, 198 frames mean 42.695 ms, p50 33.4 ms,
p95 83.5 ms. The full 33.854655888 m same-side path ended at rider progress
21736.186348 m, actual camera visibility false; one completed and spent,
no suppression or error, model removed only after invisible exit.
Actual perched/takeoff screenshots and JSON are in local evidence
`vride-herriot-rare-bird-D85-normal16-20261231`; visual takeoff shows the
small natural bird silhouette above the real wall. No scale trick.

A separate real D85 browser session on the same candidate with actual
peloton active observed `peloton:true`, `runtime:false`, `mounts:0`,
no lost context. Evidence local `vride-herriot-rare-bird-D85-group16-20261231`.
Both native commands returned success. The normal mode startup/complete
flight and peloton exclusion are GO for this bounded candidate; full
21.7 km uninterrupted native approach and mid-flight mode switches were
not ridden natively. Mode retirement and repeat lap are CPU-tested. This
is not broad route authorization, racing interaction, or a release record.
## Combined .17 native revalidation

The .17 base `df2e7834d457e6eba2c61b7d6eace62120fd0d77` adds two verified
pasture boundaries and coherent cache pins. The candidate was rebased
without conflict to `5c6ac3000fbcbfacbe50146f16ff899fcaf69c02`. All base
scenery/route/cache files were retained; exact compiled reverse record key
and route distance unchanged, forward rejected. Normal pilot native test
repeated successfully, no QA flags for startup, actual hidden frustum and
same wall UUID `0e4a741d-f608-4048-9a67-8b94c48e9cd1` / bird UUID
`977a8596-eaee-4de8-9b86-f7155d848b9b` through near revalidation and flight.
Actual stone top remained 255.889680135 m. Real 24 km/h motion advanced
48.474667 m over 7.2712 sim seconds / 8.392 wall seconds. NVIDIA D3D11,
canvas 1289 x 853, context not lost; 203 frames mean 40.986 ms, p50 33.4 ms,
p95 83.3 ms. Exact complete 33.854655888 m same-side path, actual full
invisible exit at rider progress 21736.257015 m, one completed/spent,
no suppression or error, model removed only after invisible exit.
Local native evidence `vride-herriot-rare-bird-D85-normal17-20261231`.
Separate actual peloton native test occupied the same hardware and observed
peloton true, runtime false, zero rare mounts; local evidence
`vride-herriot-rare-bird-D85-group17-20261231`. Both commands returned 0.
Same limitation: actual normal entry plus authorized local idle checkpoint;
no uninterrupted full native 21.7 km journey, no broad production claim.