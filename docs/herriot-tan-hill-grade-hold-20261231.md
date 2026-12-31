# Tan Hill rideability / Inn ownership HOLD — 2026-12-31

Base `b7bbbc42` (North contour candidate). No route, pad, placement or runtime changes in this investigation. The original source is unchanged.

## Existing physical constraint

- Muker–Tan Hill road: 1203.091m, 113.538m net ascent, forward peak 15.1%, longest >10% 940m; reverse peak 15.2%, longest >10% 187m. Existing raw relief discrepancy reaches 110.91m.
- Inn anchor: pad `tan-inn` centre `(−17511.13112,−14935.03936)`, y 289.23623, yaw −2.037; unchanged access `(−17526.316900,−14942.680836)`, y 290.105716, old road station 1140m. Fixed footprint/access/owner ID must remain.
- Summit `herriot-tan-hill` `(−17500,−15000)`, y 299.569389. The last 63.091m after the Inn anchor averages 15%; under the fixed positions/height and old geometry constraint, cannot lower this to 12–13% without lengthening the road after the Inn or changing pad/crest contact. A short existing exception can be explicitly retained rather than deform the owner.
- Safe suffix splice candidate at old station 1121.658716m, world `(−17534.658896,−14926.346507)`, road y 287.354523. Retain the subsequent 81.432m of the source geometry and its exact original elevation, including Inn approach/exit, summit and existing outbound tangents. Any new prefix must maintain the old tangent at the seam (direction about +0.46x/−0.89z), smoothly transition from ≤10% to the short existing 15% burst, and update the logical chainage of the fixed Inn record to its **new physical distance**, not move its world coordinates or identifier.

## Rejected contour candidates

Terrain-aware grid path search followed by stochastic control improvement screened adjacent physical roads (including changed Buttertubs North and existing Moorland), self clearance and radii. Initial 2.997km prefix had minimax departure ~27.0m, too large. A refined 3.007km pre-Inn prefix tested with symmetric endpoint-fixed grade envelope (`.098` secant limit), max interpolated grade 9.92%, zero >10% on prefix. Actual relief departure −13.689m at prefix station 1062, world `(−16931.44,−14639.00)`, and +15.674m at station 2953, world `(−17536,−14879)`. This is a material reduction from the old road's ~111m deviation, but the newer fill is only ~60m before the Inn splice: not safe to release without a better solution and native rendered terrain/support gate. Coarsely sampled candidate radius ~20m; no full native gate performed.

Candidate local x/z controls (authored coordinates; world X offset −1800), **not for production**:

```
[-15500,-14000],[-15505,-14065],[-15440,-14108],[-15301,-14190],
[-15202,-14248],[-15017,-14215],[-15184,-14833],[-15176,-15258],
[-15340,-15239],[-15620,-15305],[-15789,-15181],[-15631,-15073],
[-15550,-14996],[-15552,-14933],[-15620,-14878],[-15736,-14879],
[-15747,-14903],[-15734.658895545243,-14926.346506704997]
```

The binding envelope pair is prefix station 2947.878m/raw height 266.486m to the fixed old splice at 3007.431m/287.355m. A 59.55m physical run needs about 20.87m elevation gain; a 9.8% prefix can provide only ~5.84m, hence at least 15.03m fill somewhere. A better candidate must change this corridor, not increase the trainer lag or flatten the displayed grade. Moving this approach south/east risks the Inn's protected terrain; moving west risks Moor-return road/owners. Preserve the Inn and coordinate Tan Hill + Moor-return grading together using a native local terrain witness, then native both-way wheel/road/earth support, source tangents and before/after scenery. Do not mount the rejected candidate or publish partial geometry.
