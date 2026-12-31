# Collie normal-entry plan (design only, HOLD pending native QA)

Feature candidate `f9d86989776001146fe442890c7b3687f7918772` contains local
`qaHerriotCollie=1` testtrainer route hook only. Do not remove that guard,
merge this plan, or activate the normal app until the actual native QA on
the measured source has passed. No broad scope or other route is approved.

## Exact normal pilot scope

- Route ID `herriot-high-dales-reverse`, exact compiled record key
  `herriot-high-dales-reverse@herriot-dales-r2-485ae6673f934f6b`, length
  28837.287371616414 m (tolerance .02 m). Physical `herriot-upper-dale`
  **forward**, source station 1020 m, route progress 3105.5841095524393 m,
  canonical side +1. One physical event stable ID, at most once per ride.
  Market forward and Upper Dale reverse remain distinct HOLD candidates.
- D85–100 explicit graphics only; selected ordinary solo/free ride,
  `peloton===false`, `live===false`, no active pacers, no race/TT,
  real camera view 0, not paused, route progress 0–50 m, actual session
  known. Derive mode from the same existing real ride state as bounded
  Swaledale bird, including share checkbox and online rider models. Unknown
  data fails closed. Never infer solo from absent group mesh alone.
- Do not use any source-origin route other than the exact record above.
  No changes to itinerary, terrain, geometry, direction, physics, trainer,
  braking, or existing scenery owners. Keep collie distinct from bird pilot.

## Candidate implementation sequence AFTER native QA GO

1. Initial hidden stage: use normal actual placement-ready start, no QA
   parameters. Recalculate source's 8 m same-side path on actual scene
   with full shared owner index (including existing private entrances,
   currently accepted pasture boundaries and legacy scenery), measured
   ground/road distances, terrain owner, pad/water guards, actual sight at
   70/35 m. Require all bounds and actual full body swept distance to road
   edge >=3.44 m. If actual values no longer match, skip, no source reroll.
   Same actor from shared articulated collie library, no separate model.
   The initial actual camera must prove the enclosing dog sphere outside
   its frustum twice (before and after async loading), and current progress
   must still be <=50 m. The source prediction 64.09 degrees / 1678.8 m is
   only a CPU clue, not permission to stage. First-frame visibility failure
   means HOLD, not a fade or visible introduction.
2. Revalidate identical source/actor once between progress anchor-100 and
   anchor-36, before 35 m trigger, using fresh streamed actual scene,
   actual ground mesh, real current rider sight. Reject changed support,
   moved owners or replan; keep safe existing actor if visible and retire
   out of view. If actor remains visible at distance, do not replace LOD;
   fixed near model is 17 draws / 3008 triangles (shared Astra rig). Outside
   camera frustum there should be zero draws; measure actual frame pacing,
   no-event matching single baseline and any extra draw count before release.
3. Normal ticks trigger .5 s stationary startle, smooth ramp up/down to
   1.8 m/s trot along measured path, no road entry. Ground pitch/roll and
   toe/paw stance measured each frame; path never leaves source reserve.
   Actual dynamic guard must be checked before translating the actor, and
   missing ground/IK stops on last safe pose. No forced rider control,
   collision object, jump, teleport, changed camera or video speed.
   On arrival at exact 8 m refuge, settle naturally, keep same model until
   actual full camera frustum excludes it. Do not hard-remove a visible
   resting actor merely because user slows, pauses or graphics/mode changes.
4. Cleanup/gating: one actor/one event per ride; pause freezes visible pose,
   normal unpause retains state. Hidden or already-invisible actor may
   retire instantly; if mode switches visible before trigger, suppress
   activation, hold passive. If already committed off-road movement is
   visible, permit only safe completion of the already audited retreat then
   invisible retirement. If physical support/obstruction unexpectedly
   changes, stop at last safe measured pose with stationary paw contact;
   no new path. End/route switch disposes because actual scene ends. Any
   mode/detail eligibility loss permanently prevents new activation until
   a new ride. Full source lifecycle and repeat-lap CPU tests mandatory.

## Native release gate (still open)

- First run the existing local D85 QA candidate solo plus actual peloton
  exclusion. Only after actual hidden stage, fresh near source, visible
  movement frames, paw ground contact, full 8 m retreat and actual invisible
  exit all pass, implement the normal gate. Native ordinary group path must
  show actual peloton true, no runtime, zero collie actor mounts.
- Then test bounded normal startup without `qaHerriotCollie` or
  `qaPlacement` URL flags; local testtrainer can expose read-only audit and
  authorize one idle checkpoint after hidden normal start. Preserve actor
  identity through checkpoint; real ordinary 24 km/h motion throughout
  trigger, movement, refuge and invisible retirement. A separate native
  no-checkpoint continuous first 3.106 km takes about 7.8 sim minutes at
  24 km/h, more on actual browser depending on performance. If a scheduled
  GPU slot does not permit that, disclose not ridden continuously and rely
  on full-route CPU lifecycle only for that part. Do not claim full ride.
- Matching single-mode native no-collie camera measure should test frame
  pacing/draw calls as baseline; peloton is not a suitable performance
  baseline. Reuse real Chrome hardware renderer, report context loss or
  software fallback. Stable root, actual source/ground contact, no visible
  pops, no old passive flock/sleeping collie changes, no bird regressions.
- No version bump/cache or main/Netlify publication until root review and
  actual native proof on exact current main source. No road crossing,
  initially-on-road dog, other itinerary, peloton or live activation.


## .19 bounded candidate (not published)

Native local QA on .18 succeeded, including true peloton exclusion; see
`herriot-collie-retreat-qa.md`. Current normal candidate rebased cleanly
onto `.19` `760c5bd55da08b29ca99140aa6f676fd37ad4709`. Existing Wensley
sheep enclosure and every route/key/cache retained; no source scenery
or bird code changed. The new tiny `collie-pilot-policy.mjs` rejects unknown
route keys, wrong length, mode, detail and progress. Normal ride entry no
longer depends on QA flags; the same actual hidden stage and near scene
path/gait lifecycle is used. Debug audit and idle checkpoint only exposed
by local testtrainer. Mode and graphics loss prohibit new activation;
visible existing retreat finishes off-road or stays passive until frustum
exit. Changed live physical guard stops on measured last-safe grounded
pose rather than introducing a new motion path. All static models remain.

CPU targeted 28/28, including full 28.837 km route x2 at 24 km/h simulation
progress without checkpoint, one mount, one completed retreat, no repeat;
strict mode and route gate; visible mode change, last-safe rest and cleanup;
old bird and .19 pasture non-regression. Actual authored two-phase CPU
source metrics unchanged, including the newly accepted Wensley enclosure
in source owner preparation. The full itinerary was CPU-tested, not natively
ridden. Inline main module and native harness parse.

Next actual normal native command, after GPU allocation:

```powershell
$env:HERRIOT_COLLIE_PRODUCTION_CHECK='1'
$env:HERRIOT_NATIVE_GPU='1'
$env:HERRIOT_DETAIL='85'
$env:HERRIOT_DIRECTION='reverse'
$env:HERRIOT_SKIP_CHOOSER='1'
$env:HERRIOT_EVIDENCE='<local evidence directory>'
node tools/herriot-native-check.mjs
```

This selects normal runtime without `qaHerriotCollie` or `qaPlacement`
URL flags; audit must explicitly report `normalPilot:true`. Use separate
GPU run with `HERRIOT_COLLIE_GROUP=1` to verify actual peloton exclusion.
Local authorized idle checkpoint after real initial hidden stage, ordinary
24 km/h continuous motion through retreat and invisible exit, actual paw
contact and native camera screenshots. No version/cache bump or main push
from this candidate, pending native proof and root integration.


## Combined .20 native normal pilot GO (not published)

Rebased exact latest `.20` `e52ace49701e21d6eff68164fc8e96c6c990e0c7`
(weathered historical bridge assets and shared workshop/land/manifest) to
candidate `fb2366773ac0dc9e9f75b262dc99b19d13eccf6b`, no conflict, bridge
library and prior scenery unchanged. Targeted collie/gait/old bird/pasture
28/28, Netlify build and embedded 5/5 weather/fog tests passed.

Actual normal solo startup no `qaHerriotCollie` or `qaPlacement` URL flags:
`normalPilot:true`, real hidden start outside actual camera frustum, exact
actor UUID `9c39c98c-2486-43bd-9388-cdff98d37030` retained through fresh
actual visible near-owner/terrain/road/sight verification and full natural
8.000 m retreat. Ordinary testtrainer 24 km/h motion, no active seek or
camera trick. Initial authorized idle checkpoint only; uninterrupted first
3.106 km normal route not natively ridden (full itinerary x2 in CPU).
Final refuge same actual x -14634.764435477384, y 215.75324665786698,
z -15540.103108095409. Rider progress 3110.916109553317; actual frustum
exit invisible before removal, one spent, `phase:retired`, no error. 46
native stance samples max contact error 0.000000613 m, swing minimum
positive 0.000022729 m. Real NVIDIA Quadro T1000 Max-Q D3D11 renderer,
1289×853, not lost, 163 frames/6850.7ms mean41.837ms p50 33.4ms p95 50.2ms.
Actual idle, startle, trot and retreat rider-view screenshots captured.
Inspected trot image shows natural-scale black and white collie right of
road moving toward field. No obvious floating or clipping; no exhaustive
continuous-frame motion or matched no-event performance baseline claimed.

Local evidence `vride-herriot-collie-D85-normal20-20261231` (`collie-reverse.json`,
`collie-trot.jpg`, `collie-startle.jpg`, `collie-idle.jpg`, `collie-retreat.jpg`).
Separate actual normal D85 peloton exclusion also passed, no QA flags;
`peloton:true`, `runtime:false`, `mounts:0`, hardware context not lost.
Local evidence `vride-herriot-collie-D85-group20-20261231/collie-group.json`.
Both native commands exit0. GO for exact bounded normal candidate, not other
routes, racing, live group, initially-on-road dog or any pedestrian crossing.
Root must perform coherent version/cache release and deployment checks.
