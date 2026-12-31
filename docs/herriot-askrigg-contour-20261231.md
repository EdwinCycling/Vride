# Askrigg–Darrowby physical contour correction (candidate)

**CPU GO / native HOLD until inspected independently in both directions.** Base `.07` `d5d2d119`. No production publish, trainer scaling, routing-ID or library-model changes.

## Real source terrain alignment

Old road was 1,999.871m, with net fall 90.79m and a deep central relief basin. Existing vertical profile stood as much as 46.102m above the authored raw relief. New physical route is 2,698.643m (+698.771m), same nodes and net elevation; it follows a longer east-side contour around the basin, not a superficial resistance cap. Raw cut/fill improves from −3.535/+46.102m to −2.899/+6.779m (maximum fill at local1498.855m, world x−15012.440 z−14286.279). The physical terrain roadbed uses the same profile. Native visual gate must inspect this fill location and the actual road/berm silhouette, not presume CPU contact alone proves visual quality.

Runtime Hermite grade sampled at each metre over central 10m windows:

| Direction | Old max | Old longest >10% | New max | New longest >10% |
|---|---:|---:|---:|---:|
| Askrigg → Darrowby | 15.06% | 383m | 9.34% | 0m |
| Darrowby → Askrigg | 15.22% | 985m | 9.59% | 0m |

New axis minimum sampled bend radius19.01m, nonadjacent self gap >56m, new middle >152m from other Herriot roads and >80.7m from protected pad centres. Existing junction bearings/turns exactly preserved. Physical ribbon/support over 40/58/80m relief proxy grids: 3,380 probes per grid, zero missing/below-ground/uncovered/omitted, actual boundaries retained. No bridge exception on this road.

## Protected owners and junctions

Original first208.491m (68 axis points) and last244.632m (all Darrowby junction arm geometry) are byte-identical. Both local profile portions are preserved, with original Darrowby suffix stations shifted by exactly the new middle length. All sampled hamlet/owner access road XYZ, y, tangents and both Darrowby home access stations match original within 0.00001m. The two houses and wall originally had absolute stations 1956.87143/1945.87143; these are now derived as existing physical distance43/54m from Darrowby, leaving their fixed XYZ, pad, yaw, access and IDs unchanged. All twelve junction turns and native planner test owners remain valid. No other owner/source changes.

## Route library

All 23 existing route IDs remain the same; 16 affected physical fingerprints change automatically, seven unaffected including Dales Classic TT unchanged. No route definitions altered. Default 160W/75kg short pairs now: Dales & Buttertubs 12.47km/416m 45.8/46.2min, Fleet & Park Rash 11.66km/423–424m 45.6/45.8min, Dales Panorama 14.60km/506–507m 55.3/55.9min, Tan & Buttertubs 15.68km/629m 66.0/66.3min; the latter remains duration-based short, not a hard15km limit. Existing 30–60/>60 filters still 6/2. Existing longer route pairs remain ≥15km. Short test upper distance guard relaxed only to16.5km, duration unchanged.

33/33 focused regression tests (Askrigg physical source/ribbon, Darrowby full terrain/owners/12-turn gate, world graph, Luna long routes and short catalogue). TypeScript verified with the already installed compiler/type roots, production Netlify static build successful. Next actual browser ride in both directions: Askrigg village/stores and Darrowby homes/wall roots/access, inspect new winding corridor, fill crest at1499m, physical lane/road support and actual performance before any release.
