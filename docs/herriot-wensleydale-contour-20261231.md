# Wensleydale physical contour (candidate, 31 December)

**Status: CPU GO / native HOLD until inspected independently in both directions.** No deployment, no trainer resistance multiplier, no itinerary/owner/pad/model changes. Base `1a58a437`.

## Physical correction

- Hawes→Askrigg old 1,188.479m, now 2,064.340m (+876m), same nodes and +57.73m net elevation. The old axis and 165 points through local station493.763m remain byte identical. The new route follows the relief via a broad north/west traverse, curves back southeast and joins Askrigg from virtually the original direction. There is no route overlap; minimum nonadjacent same-edge centre spacing >58m, adjacent route beyond junction exclusion >35m, min curve radius19.32m; fixed pad centres >60m even at the existing Askrigg endpoint.
- 10m runtime grade windows sampled at each metre, old→new:
  - F peak 15.15%→9.31%; longest >10% 510m→0m.
  - R peak 13.69%→13.51%; >10% 170m continuous→72m +84m (156m total); longest >12% 63m, no >15%. The protected farm-to-beck descent has a fixed 19.49m drop in only165m (11.8% endpoint mean). The two residual short ramps are the explicit compromise; do not make a superficial grade cap.
- Raw relief vertical departure −2.831m at1265.09m to +2.616m at1141.51m; terrain roadbed uses the same physical sampled profile.
- Hawes outbound tangent exactly unchanged, Askrigg changes only 5.31° from old tangent; separation from next branches at least68°.

## Existing owners

Farm station165 and access, barn85, pony95, meadow105, wall68, and nearby owner sample points exact at 8 decimal places. Beck420 centre XYZ/tangent/width/span exact; deck20.82m, local grade differs only0.0023 percentage points due upstream smoothing. The approach sample at410 differs −0.335mm; other compared sample heights unchanged. Actual original bridge placement and terrain mesh must still be inspected (CPU proxy exception alone is not a native bridge witness).

## Gate

CPU actual runtime ribbon and support on 40/58/80m elevation grids: 2,590 checks each, zero missing samples, zero road below ground, zero uncovered road, zero omitted support; intended beck span isolated. Regression tests verify grade, raw relief, existing source axis and owner sample hashes, same-edge gap, adjacent route clearance and junction angles. Next native rider-view in both directions: farm and barn roots/contact, actual beck bridge model root/deck at five lane positions and approach banks, new contour crest and tightest turn, no road intersections or terrain penetration, frame timing. Native HOLD if any object or bridge absent/floating. Existing route loop lengths will increase automatically; do not edit another builder's itinerary files.

### Additional bridge placement evidence (important)

The actual existing `yorkshire.1940.bridgeRiver` owner guard was exercised with six coarse resolutions 58–220m and four independent phases, using the existing water terrain. Only 13/24 approved; eleven rejected `bridge banks or grade`, worst observed bank gaps −13.20m/−5.32m at 220m phase .471. The Swaledale micro-patch is intentionally limited to short bridges and does not address this pre-existing long-bridge risk. This requires actual native root/bank verification and, where needed, a bounded long-bridge bank refinement as a separate task. No weakening of placement guards; the contour itself must remain on HOLD if the existing physical bridge cannot be demonstrated.
