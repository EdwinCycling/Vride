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

## Vehicle HOLD

Both directions permit the old 100 m path but the 18 km/h exit is ~7 m
ahead, visibly in frame. Three longer physical source continuations per
direction failed the complete measured sweep; a >7% road hump also limits
the available corridor. Do not bypass these guards for a short visible
overtake. Moving the rider, fading the car, or using a fabricated path is
not a release criterion.
