# Fleet Moss upland scenery candidate

Baseline: 5339dfe4 (.05), virtual source metres, not a surveyed real-world inventory.

## Existing coverage

- Park Rash: no explicit historical scene site in the central plan.
- Buttertubs North: two heather sites (350 and 590 m).
- Fleet Moss: the original sheep (470 m) and heather (720 m) on a 2.086 km edge; keep both unchanged.

The new Fleet-only layer proposes three sparse groups: west heather/grass around 1080ÔÇô1090 m; east grass/heather/sheep around 1450ÔÇô1492 m and one 14 m dry-stone remnant at 1430 m; high heather/grass at 1780ÔÇô1790 m. Long empty stretches remain. No new mesh, road, terrain shaping, modern race object, sign or livestock claim. Two extra animal proposals were removed after the source slopes rejected them; no relaxed thresholds.

The coordinator includes these sites in the existing scene-probe areas and placement signature, and evaluates them last against the same shared object index after historic, village, route-life, race and wildlife reservations. Missing terrain, obstructed footprints, unsafe slopes and reservations still reject normally. Only real physical Fleet Moss source samples are used, with no extrapolation outside a clipped interval. Rendering uses the existing historical library and stream/LOD. No data source, model or licence change.

## Verification

`node --test tools/herriot-fleet-moss-sites.test.mjs`: 3/3 tests, eight approved source sites on both 58 m and 125 m Float32 triangulated coarse ground fixtures using actual vRide geometry/height functions. Existing reservations remain exactly unchanged, F/R source order gives equal outputs; wet, occupied or missing ground yields zero placements. Native scene obstacles and rendered visibility are not independently proven by these CPU fixtures. Before release, test real graphics 35/85 both directions around 1080, 1430ÔÇô1492, 1780ÔÇô1790; assert actual accepted item IDs/ground contact and no old-owner change, check rider-facing images and frame performance. If the scene rejects any candidate, hold it rather than changing road/terrain or clearing another owner. No deployment from this branch.
