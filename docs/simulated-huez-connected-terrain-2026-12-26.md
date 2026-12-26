# Huez source-relative connected terrain candidate (runtime planner only)

Based on Glandon wide static budget child 22130b90 and source-only Huez packet 1a94de29 (cherry-picked 27f0e65). Extract already validated connected planner and shared normal/chunk mount verbatim into simulated-connected-relative-terrain.mjs; Glandon is a thin source adapter, unchanged output and public API. Historical independent reference old exact module versus extracted wrapper produces byte-equivalent serialized plan fingerprints (stats, all selected cell IDs, every node ID/delta/base/residual/edge/boundary/uses) for actual Glandon N F at d75 a76990e3ab471014f26bcbcb6d1c2ad1cc1a960cb36585ded1d9215c2edb5471 (2145 cells,107250 triangles) and d100 7eb03b28e23652744f61469886de079e9db25effae2d08222064093a9ffb1a37 (2706 cells,194832 triangles). Portable regression guard uses these independently obtained fingerprints, not an absolute worktree path. No new height formulas nor change in Glandon's d75 static cap/higher d90 detail.

Huez uses same accepted regional origin, published relative/source protection adapter, original road geometry and actual cut cells, all mapped protections and explicit representative active-water rectangles. Whole parent-cell >=40m road clearance, exact unchanged source cells at cut/support/structures/water and exterior seam; connected clusters >=4 cells, shared internal fine nodes; source-relative parent residuals only (not real absolute source elevation). Static region-specific budget: d75-89 target16m max1450 cells/40k unique vertices/50k triangles, d90+ target14m cap1800 cells/60k/80k; low tier caps substantially smaller. Combined caps additive, never reducing established Glandon quality; at d75 <=180k triangles by declared region caps and <=140k conservative shared vertices, d90+ Glandon max155k shared nodes plus Huez max60k, combined conservative triangle upper bound390k (2*155k+80k, typically considerably lower). No dynamic LOD/shape switch. Region ownership disjoint by source bounds; combine fails closed on any shared parent cell or incompatible grid, retaining first Glandon plan (including pilot fallback) unchanged.

CPU actual loaded-route/cut fixture checks d75 (not live browser, no grade adjustment):
- Huez classic F/R: each891 safe whole cells /3.647km2 /15,640 shared vertices /28,512 triangles,16 connected components; min road41.075/41.029m. Source-relative residual RMS4.870 to 2.963/2.959m.
- Full Marmotte via Glandon F/R: each1394 safe Huez cells /5.705km2 /24,961 shared nodes /44,608 triangles,42 components, minimum40.830m; sum with established Glandon111,500 triangles =156,108.
- Full Marmotte via Croix F/R: same Huez count, min40.821m; sum with Glandon16,950 triangles =61,558. Source relative RMS5.010 to 3.059m four full routes. 18,848 Huez changed non-boundary nodes. Actual selected source cells reject mapped/cut/protected and explicit test rectangle; exact-zero exterior seam and bounded gradient. All six F/R fixtures preserve original route and terrain fingerprints, no overlapping cell ownership, combined sampler returns single source owner. CPU plan timings vary widely under active laptop load: full Glandon F~12.7s total and R~23s, not normal playback performance.
- Static pure 8/8 before final portable fingerprint/actual THREE test, subsequent 2/2 incl actual THREE shared attributes, exact shared seam and transparent sampler, no duplicated triangle. No browser/graphics approval yet.

## Runtime integration handoff (HOLD pending actual A/B)

From exact current .31 integrated ride.html, do not overwrite Codex work. Add independently loaded Huez module only for SIM France with points near its source bbox (+650m) and guarded same Lambert93 origin. Compute Huez plan using exact same ground, grid, cut and protectedRects active water as Glandon. Preserve current glandonFullPlan and pilot fallback in their original variable; call combineRelativeTerrainPlans(existingGlandon,huezCandidate), retain safe Huez plan only. In meshH check original Glandon plan then Huez plan (use null sentinel not truthiness); base triangle omission OR both ownership sets. Mount Huez separately using mountSimulatedHuezFarRelativeTerrain, append existing source attribution once, traverse disposal for both groups on pagehide. Do not mount combined wrapper as if a single geometry. No need to load Huez 721KB packet on Glandon-only, Sella, coast or native worlds; shared connected module uses prior source sampler. Preserve Glandon pilot fallback explicitly. Cache/bump once in serial integration, cache new modules and versioned imports.
Acceptance: actual standard composer same-camera F/R at several prespecified Huez road stations, actual fine interior/outer/shared rays, roots/contact, route geometry/grade, representative water protected, independent critique. Compare actual combined Marmotte boot/geometry, static budgets; no native FPS claim. Raw sources are not published; existing IGN Licence Ouverte2.0 source metadata and exact source regeneration in source-only doc. No source-only estimate equates to actual rendered terrain or professional-quality score.

## Actual isolated .32 runtime proof - PASS for limited relative shape

Exact .32 baseline 8e3407c with source/planner cherry-picks and actual production
Huez mount. Baseline is same renderer and unchanged Glandon wrapper, with
Huez activation disabled in test-only served HTML before geometry creation.
Candidate uses the real mount unmodified by test instrumentation; normal
actual detail75 composer/bloom ON. Four offline Chrome contexts exit0:
classic F/R baseline and candidate, 3 prespecified stations each, 8 adjacent
engine animation samples per context (32 total); same camera, quaternion,
contact, distance, ascent and grade exactly. No external API/account/trainer
or ride-history writes. F stations2,7,12km; R12.7,7.7,2.7km; original F
14650.69m/1159.3m ascent and R14710.79m/28.8m ascent unchanged.

Both actual directions891 cells/3.647km2/28,512 triangles,47 spatial chunks,
15,640 shared and16,449 rendered vertices incl exact copied chunk borders.
Actual frustum triangles F2496/5632/9408, R16320/11296/6432; no dynamic LOD.
Actual 324/324 road rays across baseline and candidate all hit/no burial,
max contact error <2.3e-13m;52 fine interior/312 outer/shared near seam
rays all hit, zero coarse duplicate/ownership overlap; max sampler .324mm,
max seam .624mm. 129 actual generic scenery root placements, all fine-ground
rays hit, max root .0613mm and actual mesh ground .281mm. Zero JS/Shader/WebGL
errors and no context losses. Fine source plan F955.9ms/mount34.2ms,
R896.7ms/mount33.7ms locally vs baseline plan63.5/15.4ms; total boot
baseline F18.32s/R17.98s and candidate F17.84s/R17.51s, variable headless
load, no measured native performance claim. Full combined Marmotte
F/R source/cut/planner tests already passed before mount; actual combined
browser intentionally deferred to higher-priority Huez floating-strip
diagnostic GPU slot. No actual full-world proof claimed in this release.

Independent picky visual review of all six A/B saddle views: pass limited
relative source relief without new visible seam/gap or meaningful shape
loss; F0/F2 subtle more natural hill profile, F1 almost identical, R1 slight
background hill fold, R0/R2 subtle. **No professional landscape jump.**
Giant planar/angular hills, hard material bands, repeated cones,
dark diagonal suspended strip at F7km (exists baseline too), angular deep
cut/terraces and sparse landscape remain existing issues. The strip is
separate P0 investigation; do not imply this terrain refinement fixes it.
Preserve existing near-road/support geometry, source physical-route HOLD,
no quality-9 claim.

Proof folder vride-huez-relative-proof32-20261226: original full normal PNG
and exact JSON camera/ray stats, forward-site-0..2-comparison.jpg,
reverse-site-0..2-comparison.jpg (left baseline/right candidate), and motion
JSON+first/last full PNG per context. Runtime changes only separate Huez
conditional source scope, shared meshH/omit, owner mask guard, distinct
mount/disposal and source attribution. No shared/live edits; serial
integration needs Glandon wrapper cache bust v1->v2, new module cache entries,
release cache/version once per actual release. Huez combined same-scene
runtime acceptance remains outstanding as noted above; no broad claim.

## Actual full combined Marmotte acceptance (single context) - PASS

Exact sealed .32 runtime 18f9249, no product changes in this evidence child.
One offline full Marmotte via Glandon context normal detail75 composer/bloom ON,
not another stand-alone route or direct QA renderer. Prespecified Huez
162682.78914981516m and Glandon45898.21248646047m; actual route length
175236.21m /5736.5m virtual ascent; respective live test grades -2.921244%
and +0.885505%, existing physical route untouched. Two normal full-scene
captures and eight adjacent engine-iteration samples at Glandon
45898.21248646047..45906.96248646047m. Final exit0, no JS/WebGL/context loss,
external requests blocked, no actual trainer/account/ride save.

Actual region pair matches independent CPU prediction: Huez1394 cells
(5.705km2),44608 triangles,91 chunks /26176 rendered verts; Glandon2230
cells (9.127km2),111500 triangles,109 chunks /62627 rendered verts.
Combined3624 cells/14.832km2/156108 triangles/200 chunks/88803 rendered
vertices. Zero overlapping parent ownership, actual mapped source masks
rechecked all selected cells; zero protected-source/cut/representative-water
intersection, all exterior boundary deltas exactly zero, global min road
clearance40.447m. Grand Maison active protected-water rectangle
[-9774.9862,-4138.7658,-7632.4781,-1429.4] preserved. Huez frustum22
chunks/8480 triangles at Huez, zero visible Huez chunks at distant Glandon;
culling works without changing terrain geometry or source sampler.

54/54 actual pavement rays hit across both normal views, no burial,
max contact error <2.3e-13m. On both actual source meshes combined:
52 fine-interior/312 outer/shared near seam rays all hit/no coarse duplicate,
max sampler .665mm and seam .478mm, 318 actual generic root placements
checked (153 Huez/165 Glandon), max root .061mm; 200 sampled fine-ground
root rays all hit/max .496mm. Both meshes, exact selected owner cell sets
and full geometry preserved between the distant rider stations.

Total boot23.54s, combined source plan2.29s, mount119.6ms in current local
headless run. Actual region mesh CPU attribute+index arrays sum 6,846,264
bytes (~6.53MiB) excluding renderer, temporary plans and other scene storage;
whole page approximate Chrome performance.memory JS heap250.0->252.8MB
(not calibrated and not GPU VRAM); renderer counters188->297 geometries,
52 textures (progressively visible/uploaded, not memory bytes). Adjacent
headless render intervals3.23-3.61s, no native hardware FPS/performance
promise, no broad per-context repeats. Combined actual forward full
Marmotte via Glandon only; other full orientations/variant verified by
CPU route/cut/source tests, independent classic F/R actual passed above.
Existing floating gravel shoulder P0 found separately; not changed or fixed
by this terrain proof. Full source geometry/terrain quality remains HOLD.

Evidence folder vride-huez-combined-proof32-20261226, two exact normal
sim-marmotte-glandon-candidate-0/1 PNG+JSON, motion JSON+first/last full PNG.
GPU handed directly to separate P0 shoulder diagnosis/fix agent. No release
version, shared worktree, production or source packet changed. This actual
combined proof supports serial integration of existing bounded terrain
candidate with normal cache/version procedure and performance caveat.
