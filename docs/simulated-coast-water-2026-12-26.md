# Scheveningen bounded virtual harbour water — 26 Dec 2026

## Scope and provenance

Public held preview `assets/beta-route-packages/coast/coast-northbound-17157.json`
(SHA-256 `ddd502d5bdf79dfbd39ed20e32d2db70ab5256cb04c54bb3b716535eccb2c789`) and source
attribution artifact SHA-256 `05c95cf696148dd890e4c083df992dffc78cf7a32694b62af5fd012a20299b2b`.
Existing preview source offer: Kadaster / BGT via PDOK (CC0 1.0), water levels
illustrative. Source XY-only footprint: 70 vertices, 68 triangles, 1,703.25 m².
The full footprint crosses both actual virtual ride axes (approximately 1–1.5 cm
minimum sampled clearance), with virtual ground ~4.96–6.99 m, so copying the
complete water surface or introducing a fictitious bridge would be unsafe.

## Safe bounded fit

The two clipped pockets retain 847.64 m² (48 triangles), exactly the same shape
in both full directions and both relevant subroutes. The clipped boundary is an
authored adaptation, not the complete harbour. The 25 m tangent-space buffer is
verified against actual road **segments and every clipped triangle** by exact
intersection/distance checks, not sparse point samples. Min axis separation
24.546 m F, 24.572 m R; the existing maximum cut width is 18.05 m. No route,
station, elevation, grade, road support, terrain source array, graph or climb
gate is modified. Only the rendered terrain outside the road corridor is cut.
The original terrain grid and its physical height sampler stay intact. The
quay wall top follows the exact rendered base grid at its triangle seams;
representative sea-level water +0.045 m and submerged floor -0.65 m close each
pocket. Source vertical water height is deliberately not retained.

The two boats are independently authored scenery, not mapped boats; 6.4 m
hulls, conservative fit rectangle 6.6×2.4 m, actual boundary clearances
0.952/0.947 m, wall mooring rings 2.66/2.90 m from boat centers. Eight small
representative bollards stand on intact terrain. 160.69 m² of narrow paved quay overlays are trimmed at corners, reject
water/road intersections and verify ground contact. Quiet water does not use a shallow beach shelf. General scenery
placement excludes water plus a conservative land margin.

## Actual browser verification

Chrome 158 in isolated offline test context, no account, hardware trainer or
history writes. Both full directions at graphics detail 35: 192 water/floor/
terrain rays per route, zero missing/overlaps; water level error <0.001 m;
243 road pavement rays per route, zero missing; wall and bollard ground error
0 m. Final paving: 410 actual rays per direction, zero missing, maximum overlay
height deviation 0.00553 m from its intended 0.028 m offset; 16/7 nearby
representative scenery centers checked, no overlap. Course F 41,930.03 m/+111.1 m and R 41,789.70 m/+107.8 m unchanged. Rider
views show water and boat mast silhouettes, but deep 5–7 m banks limit
visibility; the actual small source footprint is not an expansive marina.
Detail-75 forward renderer additionally passed the water/road/wall/boat/bollard
checks and no nearby representative scenery center in the water pockets; this
was before the final narrow paving overlay and constant-water-shading adjustment. QA screenshots
include actual saddle, overhead and close boat views; these are not user rides.

Reproduce compact source `node tools/build-simulated-coast-water.mjs --check`,
focused `node --test tools/simulated-coast-water.test.mjs`, actual browser
`python tools/simulated-coast-water-browser.py --out <temporary-folder>`.

Still open: verified full harbour basin and actual bridge/underpass context,
Kurhaus/pier source models and continuous dunes/beach/boulevard differentiation.
Do not treat this bounded scene, illustrative water level or existing preview
roads as a real survey, full geographic replica or release of the HOLD source.

### Final high-detail and existing harbour regression

Final .08 forward detail 75 (after paving and water-shading adjustment) also
passed 192 water/floor/terrain, 243 road and 474 apron rays, zero missing or
buried samples, max apron height error 0.00913 m, 186.68 m² paving at the finer
render terrain grid, 16 nearby landscape centers with zero overlap. Both boats'
hulls/masts visible from the chosen normal saddle view. Existing .04 harbour
browser harness repeated on .08 F/R: exactly two retained source buildings
`source-harbour-2`/`source-harbour-3` and the authored direction-facing sign in
both directions; minimum building-to-road clearance 25.329/25.315 m, foundation
max 0.372 m, sign and foundation ground error 0, sign visible at 17.71/17.74 m,
no JavaScript errors. No production ride, account or trainer contacted.
