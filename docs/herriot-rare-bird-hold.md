# James Herriot rare encounter — HOLD evidence (2026-12-31)

This is a private local native-QA candidate, not an enabled ride feature.
Only the measured Dales wall perch is eligible. Cars, crossings, dogs and
other perches remain unmounted, and no trainer commands are involved.

## Source survey

- Swaledale forward and reverse, the existing `dales-verge-stone` wall,
  canonical station 732 m, quarter-point of the wall source (station 745 m,
  52 m long). Actual near stone-mesh ray top: 255.892904 m.
- Both directions: a ~33.85 m same-side path away into the field, approved
  by the full terrain, occupancy, surface, air-clearance and view probes.
- At 18 km/h the endpoint's measured horizontal angle to rider heading
  is 50.05° forward / 46.37° reverse. This is a plausible frustum exit,
  not an actual animation acceptance.
- Earlier approach is physically occluded from the perch at forward
  300–255 m back and reverse 270–165 m back. Later approach is visible.

## Native forward (D48)

The actual Chrome ride mounted the existing wall and measured its exact
stone top at x=-15708.784491, z=-13106.316775, y=255.964886. The real planner
approved a 33.852874 m flight path at this actual detail level. Start was
671 m; the ordinary isolated test trainer advanced through the 677 m
trigger to 682.5 m. No perched bird or flying model mounted: the introduction
was already in the camera frustum, so the no-visible-pop guard correctly
kept it unmounted. No completed event, no screenshot of a flying bird,
no reverse native claim. The earlier D85 run timed out well before the
trigger and does not establish a physical rejection.

## Required next step

Preload the *same* existing wall owner and perched model during verified
earlier occlusion, with its streamed identity and actual stone-top ray.
Do not add a duplicate wall or show a bird hovering before its support.
Revalidate the visible exit with actual camera pose and speed, both
directions and a second lap. A mode switch, pause, or changed wall owner
must cancel the encounter. Do not remove the HOLD switch before a full
native near/far playback witness and normal-ride lifecycle validation.

## Native forward prewarm on combined .13

The original placement stream now prewarms the exact already-planned wall
under its own map key, uses the same far-LOD build, and keeps it hidden
until normal visibility. The unit test confirms one owner, one root, one
identity through hidden-to-visible transition. The isolated QA runner
permits an idle-only same-lap checkpoint only after a hidden bird is
actually mounted; it cannot reset a spent event or jump during flight.

The D35 native forward attempt at 290 m before the perch prewarmed that
existing hidden wall and measured its actual top at y=255.906548. The
complete 33.852874 m path was physically approved. However, the actual
rendered scene did not prove that the entire bird silhouette was occluded,
despite the offline source-scene ray result. No bird mounted, no checkpoint
was advanced, and no animation occurred. This is a conservative HOLD, not
an accepted animation. Reverse was not attempted. The next viable witness
is a genuinely out-of-frustum earlier approach or a fully rendered native
occluder, not an invisible/missing future object.

## Native reverse start diagnostic: genuine hidden framing

On combined .13, the read-only local D35 diagnostic (no actor or playback)
confirmed the exact same prewarmed wall and ray-measured far stone top
y=255.906548. At actual route progress 1.5 m, camera x=-14998.622272,
y=223.611613, z=-13200.624723, vertical FOV 65.75°, aspect 1.571429,
far 4970 m: the entire enclosing perch sphere is outside the actual camera
frustum, and the wall root is hidden. Native planner again approved a
33.854656 m path. This establishes a valid reverse start staging location,
not flight acceptance. Forward has no equivalent early source-frustum
witness and remains HOLD.

The .14 isolated reverse staging candidate rechecks the native hidden
start, requires confirmed single mode, prewarms exactly one existing wall
root, then permits a test-run-only idle checkpoint before the trigger.
It verifies unchanged bird and wall UUIDs, rechecks actual near-scene
clearance and the actual stone top before takeoff, and drives the actual
normal engine/render tick. Real camera exit is still mandatory. Neither
the diagnostic nor this QA-only candidate enables production rides.

## Native reverse partial actual flight on combined .14

The D35 isolated reverse run on .14 confirmed the hidden start and
mounted the articulated historical lapwing on the actual existing wall.
The wall and bird UUIDs remained exactly identical across the authorized
idle-only checkpoint into the visible approach. The actual wall top was
y=255.906548, the fresh near-scene obstacle and stone-top revalidation
passed, and the 33.854656 m path remained approved. The .14 route anchor
is 21738.675682 m after the South route's updated geometry.

At the normal 24 km/h isolated trainer, route progress advanced from
21680.675682 to 21697.675682 m. The 120-second real-wall limit expired
after 17 m of rider advance (2.55 simulation seconds) and 14.35 m of
actual bird flight (2.05 simulation seconds), with 178 sampled active
observations and no error or suppression. The bird remained in flight
and visible, with its original UUID. **The complete invisible exit was
NOT reached; completed remains false and production stays HOLD.**

Actual render captures: `rare-reverse-perched.jpg` and
`rare-reverse-flight.jpg` in the local native evidence folder
`vride-herriot-rare-bird-stage-20261231`; JSON `rare-reverse.json` records
the actual poses, stable UUIDs and partial motion. Both captures are
real rendered ride views; the bird is small at this distance and the
first flight capture is not sufficient for a detailed motion review.
Local test evidence is deliberately not included in production assets.

The low real progression corresponds to roughly 51 capped .05 s engine
steps over 120 real seconds, or ~0.425 ticks/s; repeated polls commonly
observed the same progress. The test runner now uses a longer 420-second
wall limit, 2 s poll interval, actual-frustum-only polling and captures
at 1/7/14/24/30 m flight distances. This reduces audit work but makes no
change to simulation time, trainer speed or actual entry/exit guards.
The full optical guard must still confirm the invisible exit at the real
camera pose, not the inexpensive frustum-only polling field. A successful
completed event stores that exit pose and actual progress.

## Vehicle HOLD

Both directions permit the old 100 m path but the 18 km/h exit is ~7 m
ahead, visibly in frame. Three longer physical source continuations per
direction failed the complete measured sweep; a >7% road hump also limits
the available corridor. Do not bypass these guards for a short visible
overtake. Moving the rider, fading the car, or using a fabricated path is
not a release criterion.
