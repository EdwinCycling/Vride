# Ventoux context woodland performance: native review

## Scope and evidence

The candidate is based on GitHub main version 1.20261230.04 (`b4343916`). The hospitality revision changes only source-backed placement context: mapped restaurant/cafe/bar table anchors use an explicit OSM facade identity; only that terrace reservation can be exempted for its own umbrella, never a crossing access path. Existing covered Chalet Reynard terrace is not assigned another shade structure. Shared route-life rack is allowed only as a replacement for the three existing forecourt bicycle anchors after actual surface, road, cars, buildings and access checks.

Ordinary native Chrome route boot, product ride mode with local test trainer, about 5 m actual ride motion before monotonic station seeks. This is representative visual and performance verification, not a completed physical ride. At La Colombe (4.090 and 4.115 km) two actual table anchors mapped to OSM building 83911557 are 18.87 m and 21.11 m from road center, both retained across detail levels. No new parasol in the current winter season; four flowers rejected due existing geometry/path. At Chalet Reynard (15.300 and 15.325 km), actual three original bicycle anchors were present, but shared rack rejected on the existing parked-car reservation. Original bikes retained, no duplicate; covered terrace retained. No unsafe object or forced placement. Final 21.313 km hospitality sample was not captured: wait for all tiles to settle expired after 90 s. Existing prior native summit proof was not repeated for this candidate.

## Dominant rendering cost found

At exact 4.090 km the main .04-based unoptimized scene rendered **48,208,410 triangles / 3,015 calls**. Actual onBeforeRender mesh accounting equals reported renderer triangle count. Top 120 draws alone included 22.65M triangles in global 80-triangle background crown instances and 3.49M triangles in 20-triangle background trunks. One actual coarse spatial cell contained 9,250 separate trees. Native fine/coarse terrain was only 655,000 visible triangles at this station; terrain LOD alone would not resolve the primary cost.

The shared-background context trees outside measured tiles now keep every existing planted transform, instance color, count and original conservative bounds. Keep the existing 80-triangle closed crown and 20-triangle stem near the rider; only cells whose entire tree extent is distant use a closed 20-triangle crown and 6-triangle open-sided far stem. High detail enters far LOD at 1,800 m, returns near below 1,500 m; low enters at 1,100 m, returns below 800 m. Update only after moving 80 m or when the user profile changes. No change to physical route, elevations, measured tile mesh, landmark ownership, terrain sampler or near-model source. No removal or thinning of trees.

## Actual same-station A/B

Native source commit `f70567e6`, exact public build, unchanged route and camera station. Frame samples are stationary 34-frame windows on the user's GPU; frame times vary with machine load and are not an end-to-end ride FPS guarantee.

| Setting | Before draw calls | After draw calls | Before triangles | After triangles | Before p95 | After p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| High | 3,015 | 3,015 | 48,208,410 | 25,520,972 | 200.1 ms | 66.7 ms |
| Low | 3,015 | 3,015 | 48,208,410 | 25,520,972 | 216.7 ms | 83.3 ms |

47.1% fewer rendered triangles with all **714,765** context tree instances in 371 cells retained. High: 8,610 near / 706,155 far. Low: 6,381 near / 708,384 far. Same actual two table anchors; no browser error or graphics context loss. Real rendered camera rotated 0.60 rad: 2,160 calls / 22,754,285 triangles, same total tree count, continuous woodland view. A/B high/low full image and magnified distant forest crops inspected: near road, buildings, foliage and distant silhouettes visually almost indistinguishable; no obvious visual regression at that station. This is not a continuous moving LOD-threshold or fresh physical wheel-ray test; those remain required for broader release confidence. Existing placement/native route proofs remain separate.

CPU tests use actual Three geometry to confirm original matrix/instance color/count/mesh ID/bounds unchanged on near/far/near transition, and test distance hysteresis against full tree cell extent. Runtime manifest hashes updated. Static road geometry and physical terrain sampler untouched.

## Cache and next work

Private release version 1.20261230.05 and worker v520 reserve the next shared version; executable Ventoux `.mjs` files are network-first with offline fallback, while large terrain tiles remain cache-first. Existing browser upgrade and native wheel contact/threshold tests still required. No push from this review.

Further improvement candidates remain separate: actual spatial subdivision of huge context cells (without changing tree density) to improve frustum culling; native coarse tile fallback batches of up to 15,670 instances; native near-tree profile currently fixed high even on low user setting; fine terrain tiles linger after rider moves away, so safe asynchronous downgrade with current/adjacent hysteresis may help memory/geometry. None are claimed implemented here. Existing Ventoux scene is not yet a full visual or performance 9/10; priority remains graphics performance and authentic regional architecture/vegetation without forced props.
