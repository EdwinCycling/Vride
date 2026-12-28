# Coast source station texture fix — actual .32 release candidate

Base `.32` exact 86ff8c3c943e7862a72fae8b2489cb78a369546f, source HOLD 3db3b059. Preserved latest Codex wildflowers/stones/reflectors. The original source-shared geographically matched four route-instance corner is restored together with the missing station-based coast strip V mapping. This fix changes only V phase from render row/spans to `stationAtRow(row)/lengthM*tiles`, for all coast strips (actual road and two shoulder strips measured), with Sella/France/world fallback unchanged. Geometry, physical width, elevation/grade/station profile, source terrain and contact are identical between before/after UV comparison. Relative to `.32`, the one bounded previously held source-safe canonical corner is added; all other existing corners unchanged. Scope does not claim whole route survey or visual quality 9. **Integrator** must bump module query and SW entry together from v3 to a fresh one; version/cache files deliberately unchanged here as agreed.

## CPU all six and native exact proof

6/6 targeted tests from `.32` rebase pass, including all six source-route fillets, shared canonical core, no newly overlapping/flipped pavement/shoulder/contact, source station/grade and all strip UV mapping. Pure station phase monotonic and scale-invariant, original source horizontal route distance remains authoritative (publication station distance). Intended center paint one-third of original ~12m texture repeat, ~4m dash / 8m gap on ordinary straights. Shared rounded centerline is ~1m physically shorter than original angular segment, so actual localized world-space phase is slightly compressed relative to source logical distance by design (no invented numerical route distance).

Native same-context normal composer D100 at identical camera before/after, geometry unchanged, three pose pairs each direction, actual road Float32 buffer positions and UVs measured. All three native strip buffers switched, road mapped. No page/shader errors, no context loss. Each direction 291 road and388 edge/land casts no misses/error/profile/grade/center/terrain-above. Native motion 80 sampled poses step0.2m across the 16m before/in/after; max heading change F2.2074°/R2.2074°, physical/logical sampling ratio F.864–.999, R.864–.999; actual imagery at ±4m and −8/0/+8m. Existing remaining adjacent angular edge and source overlaps *not* fixed; overall scenery sparse/low grade, no quality9.

Measured visible actual texture periods (world horizontal centerline meters, float32 mesh):

| Direction/offset | Old dash / gap m | Station V dash / gap m |
|---|---:|---:|
| F −8m | 3.271 / 1.641 | 3.996 / 6.998 |
| F 0m | .183 / .365 | 3.996 / 6.998 |
| F +8m | .181 / 5.151 | 3.985 / 7.964 |
| R −8m | 2.030 / 5.883 | 3.971 / 7.993 |
| R 0m | .181 / .362 | 3.474 / 7.512 |
| R +8m | 1.761 / 9.305 | 3.474 / 7.512 |

## Fixed pose detail toggle (software QA only, not hardware ride FPS)

F one live animation-loop 10s window at each 30→80→90→100→30, same stationary exact route station2024.4407, same camera pose/weather/no screenshots in measurement windows. Backend ANGLE SwiftShader CPU software. Very low samples and shader/load outliers: p95/p99 largely worst observed frame, *not valid real trainer FPS or hardware benchmark*. First frame F41.04s/R31.11s from boot-start (wall46.08/36.33s), first render15.996/13.578s respectively, software context. Detail captures show low detail simplified shrubs, higher detail richer visible foliage, return30 matches simplified scene, no new visible suspended objects in selected pose. Physical road UV stays correct at all tiers. Existing scenery not photoreal. High detail composer renderer counters last fullscreen pass only; do not compare them to full direct render counters. Need genuine hardware rider run for trustworthy performance.

| Detail | Frames | p50 ms | p95/p99 ms | >25/>50 ms | Direct draw calls / tris | Geometry/texture/program memory counters |
|---|---:|---:|---:|---:|---:|---:|
|30 start|13|709|9097|13 / 13|71 / 412342|259 /46 /66|
|80|3|4666|6463|3 / 3|composer last pass only|264 /47 /69|
|90|3|4294|4504|3 / 3|composer last pass only|264 /47 /69|
|100|3|4449|4626|3 / 3|composer last pass only|264 /47 /69|
|30 return|9|692|2428|9 / 9|71 / 412342|264 /47 /69|

No context loss; all detail steps same camera and speed0. No promise of hardware FPS. Actual screenshots/proof `vride-coast-station-uv-actual32-20261227/{F,R}/proof.json`, `coast-uv-FR-before-after.jpg`, `F/coast-uv-F-before-after.jpg`, `F/coast-uv-detail-sweep.jpg`, 12 D100 A/B PNGs and four intermediate motion PNGs. Local actual native code exact cf7fc542823641cd39f128070a7e3f3aa81aa3ce. No production push from this branch. Parent integration and approval pending.
