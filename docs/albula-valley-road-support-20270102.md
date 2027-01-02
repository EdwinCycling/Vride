# Albula valley road-support: native verification (2027-01-02)

Private base `8efe750a` / `1.20270101.20`. This is CPU proof, not a released change or a new native browser ride. The real source DEM, rail data, route graph, geometry/elevation profiles, road and paint vertices, summit seam and other route regions are unchanged.

## Evidence and bounds

The 1 January native 100% frame at Albula road km 11.000 found survey tile `2772_1171` terrain first-hit over the road stripe at pixel (169,394). Coarse 5 m placement corners correctly blended terrain at their positions but interpolated across the carriageway. The prior exploratory full-tile refinement corrected the sampled terrain overlap but gave a 0.374 m outer-edge mismatch. The current patch confines itself to `2772_1171` + `2773_1171`, surveyed local x around the km 11 valley route, z -3740…-3180 m with smooth 30 m end fades, lateral influence <=5.2 m. The road is `albula-road-2` only. Rail-owned cells are never replaced. Raw source border samples of the adjacent tiles match 201/201; the single shared crossing uses their source-derived 1 m profile between z -3340 and -3220 (both endpoints align all three grid strides). Outside that span the tile border is identical to its own previous LOD. Existing north/south and outer west/east boundaries are untouched.

Within selected coarse cells the original planes are subdivided on the 5 m grid, and only subcells requiring a cut (or the shared border) become 1 m triangles. The road support is cut-only apart from canonicalizing the shared border to the finest native source profile at lower LODs. Retessellation replaces, never overlays, the original projected terrain area; the tile height provider reads exactly its new Float32 triangle surface. Mesh colors/rock/grass inherit the original interpolation; untouched base normals and fine/coarse perimeter normals inherit original surface normals. The camera, road datum, source DEM and rail remain authoritative. With a rail conflict or unexpected source scope/topology, the correction does not apply; an unexpected cut across an internal perimeter throws rather than silently opening a crack.

## CPU acceptance evidence (`node --test tools/albula/road-support.test.mjs`)

Every row uses the actual packed Swiss source DEM and road geometry compiled in the repo:

| Survey stride | 72,992 station/lateral samples failing 5 cm clearance before → after | Min. patched station clearance | 115,974 actual emitted road-ribbon triangle samples failing before → after | Min. patched actual ribbon clearance | Added ground triangles, both tiles |
| --- | ---: | ---: | ---: | ---: | ---: |
| 5 m | 4,764 → 0 | 0.236 m | 8,273 → 0 | 0.213 m | 20,352 (15,936 + 4,416) |
| 10 m | 28,613 → 0 | 0.143 m | 45,687 → 0 | 0.125 m | 18,486 (14,346 + 4,140) |
| 20 m | 36,386 → 0 | 0.109 m | 57,927 → 0 | 0.073 m | 20,280 (15,828 + 4,452) |

- 19 exact old camera pixels probed against the same source road/paint; 14 old survey-first hits restored to road/paint; (169,394) restores paint. This is a CPU ray replay from the actual old camera, not a new screenshot.
- 9 shared-edge LOD pairings, 961 points per pairing, <0.2 mm difference throughout the 120 m common profile. Other tile boundaries/outside canonical span unchanged; internal perimeter geometry agrees at <0.2 mm, identical projected area, no wrong-wound faces or multiply overlapping owner samples. Sampled actual mesh rays agree with placement height <0.2 mm.
- Ground triangle counts 5 m: 78,894→94,830 west, 78,270→82,686 east (+20.2%/+5.6%). 10 m: 19,664→34,010 west, 19,476→23,616 east (+73.0%/+21.3%). 20 m: 4,886→20,714 west and 4,822→9,274 east (+323.9%/+92.3%). The relative low-LOD increase is noteworthy even though the absolute ~20k two-tile increase is bounded. No extra permanent draw call, since the unified survey mesh is reused. Actual render p95 and setup time remain unproven.

## Before integration/publication

- Mount a current-main aligned private browser ride in both directions at actual km 10.7, 11.0, 11.24 (rail-free shared source boundary), 11.27, near end fades; compare same-camera old/new actual scenes and moving frames, verify road shoulder, paint, vegetation ground contacts, and no new terrain seam or shading flicker on LOD change or absent neighbour. Inspect rail in the vicinity unchanged. The road test covers the measured affected segment (10700–11270), not every road on Albula.
- Measure duration for native cold start, terrain load/settle, draw calls, triangle count, moving p95 both directions at same settings, 100% detail and at least one lower detail setting. Compare to current production; HOLD if regressions outweigh improvement.
- No version bump or deployment during CPU-only candidate. Root must recheck main before integration and bump once only for a verified release.

## Native browser gate, 2 January (tested runtime `520805a3`)

Full allowlisted build passed with exactly one new Albula pin (`road-support.mjs`) and one changed Ventoux pin (`ride-scene.mjs`); 48 Albula files and 169 Ventoux terrain/image tiles checked. The native Chrome runs used exact `.20` source and candidate build hashes, isolated local loopback/no external requests, hardware WebGL (NVIDIA Quadro T1000), actual local test-trainer power/cadence and no forced speed. They were not real trainer hardware tests. Forward A/B used the identical candidate build with only original `.20` ride-scene source substituted in baseline; native camera positions matched exactly, forward directions matched within 1e-15.

| Native stop | Baseline p95 → candidate p95 (ms) | Survey-first rays before → after | Candidate scene triangles / calls | Candidate powered motion (m) |
| --- | ---: | ---: | ---: | ---: |
| F 100%, 11000 | 17.2 → 17.8 | 8 → 0 of 19 | 5,580,979 / 1,498 | 7.95 |
| F 100%, 11240 | 17.5 → 17.1 | 17 → 0 of 19 | 4,212,696 / 1,240 | 4.33 |
| R 100%, 11240 | candidate 21.2 | candidate 0 of 19 | 10,577,968 / 2,214 | 9.43 |
| R 100%, 11000 | candidate 21.4 | candidate 0 of 19 | 9,873,917 / 1,999 | 9.85 |
| F 55%, 11240 | candidate 17.5 | candidate 0 of 19 | 4,089,948 / 1,233 | 4.33 |
| F 55%, 11000 | candidate 19.3 | candidate 0 of 19 | 9,264,056 / 1,962 | 8.85 |

- Forward 100% whole-scene tris grew +0.25% and +0.36%, identical draw calls; cold readiness was 64.89 s baseline / 60.80 s candidate. Candidate reverse/lower cold readiness 59.88/61.31 s. Reverse and low detail were not baseline performance comparisons. Native low detail stop order differs and can leave both nearby tiles in stride 1 rather than stride 1/2.
- Six candidate stops: 13 seam stations per stop, exact west/east ground height equality, exact ray/heightAt parity, no absent triangle hits; actual mixed stride 1/2 and same stride 1/1 tested. Three lane ground contacts per stop match actual rendered surface, road clearance positive throughout. No WebGL loss/error or captured page error. Actual screenshots checked forward and reverse for corrected carriageway/markings; no remaining wedge at sampled positions. Existing coarse slopes are still visibly modelled, not a visual-quality-9 declaration.
- Four isolated GPU sessions explicitly closed. No continuous native recording across the entire corridor, actual source-boundary absence, or native end-fade screenshots; their geometry was tested on CPU. 20 m render geometry was CPU-tested, not directly resident at this camera. The service worker was blocked in local harness; built version and both runtime `.mjs` paths are already network-first. Release must retain latest main changes, bump the visible version and current SW cache once, regenerate manifests if integration touches their bytes, and verify an ordinary live client refresh against the deployed hashes.
