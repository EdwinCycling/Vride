# Simulated bridge rail audit — 26 Dec 2026

Scope: rail placement only. Original simulated route centerline, altitude, trainer grade, bridges/decks and supports remain unchanged. Live source `fc2a60e` and review `63c5b90` use identical France `france.json` and identical previous `mountSimulatedBridges` rails. No production deployment. Baseline captures use exact .15 code with old structure module, not a reconstruction of every historical .39 graphic setting.

## Reproduction

Glandon north forward: old rails use segment-normal offset 3.72m while the road uses row-bisector normals and 3.5m halfwidth; no polygon clearance. At detail35/75/100, 19/24/13 rail segment-sides intrude exact paved triangles (same height within approx 1.5m). Long Marmotte Glandon detail35/75/100: 90/95/45 sides. Old geometry footprints verified by Shapely; worst Glandon rows821/822 (6.560–6.567 km), same-height 0.082m² intersection; worst Marmotte rows3634/3635 at km29.052 0.130m² intersection. Existing ordinary road fence placer checks only center-point clearance but is not mounted on real-backed SIM routes; no claim it caused this particular complaint.

## Candidate

`assets/simulated-bridge-rails.mjs`: same row normals as actual road; exact triangle spatial index; conservative swept footprint radius 0.16m covers beam width/extension and extra clearance, height interval protects nearby same-level road while allowing grade-separated crossings. Keep portions on solid bridge deck only; trim/reject an unsafe subspan on corners. Posts have oriented slab top sampled analytically and base anchored .045m below deck top. A longitudinal slab-edge post may overhang a few centimetres; its base center remains supported. Consolidated safe adjacent sections within 4m prevent unnecessary close posts. Deck and route unchanged; no claim these virtual viaducts correspond to actual structures. Runtime imports cache-busted, SW list updated (global build version must increment at integration).

Final independent Shapely footprint checks for Glandon F/R and Marmotte F detail35,75,100: 0 intersections in all 9 configurations. Glandon d75 F/R retain 986.67/1051.83m = 93.8% of rail length, 329 panels, 385 posts; min panel 1.57m, max4m. Marmotte d75 retains 10618.25/11027.94m = 96.3%; d35 11331.20/11747.70m=96.45%. Glandon rail gaps under a sharp bend are intentional placement refusals, not a navigation safety certification. Original baseline also had visual gaps and rail intrusions. 4 real Three InstancedMesh tests pass (straight, 90° turn, nonadjacent same-level, lower crossing). First genuine regression test failed before patch.

Reproduce: `node --test tools/simulated-bridge-rail-clearance.test.mjs`; `node tools/audit-simulated-bridge-rails.mjs glandon --dump`; `python tools/audit-simulated-bridge-rail-footprint.py rail-clearance-output.json` (requires Python numpy/Shapely). `node tools/audit-simulated-bridge-rails.mjs` verifies planner across base routes (30) and 35/75/100 settings; `--derived` selects combined routes. Browser harness captures normal final rendering path: `python tools/simulated-bridge-rail-browser.py --out PATH --route sim-glandon-north-forward --detail 75 --mode golden --station 6564 --sequence`; comparison flag `--rail-baseline` serves exact earlier road structure module. Same-camera JSON captures include station, camera, quaternion, length, ascent, context loss and rail counts. Sequence is closely spaced 8m samples, not yet consecutive animated motion frames; do not infer flicker-free ride.

Local QA evidence folder under user temp: `vride-rails-before-20261226`, `vride-rails-after-20261226`, `vride-rails-final-reverse-20261226`, `vride-rails-final-forward-20261226`, `vride-rails-marmotte-final-20261226`, `vride-rails-marmotte-before-20261226`. Fresh independent reviewer confirmed visible old post/rail intrusion at forward 6572 and new outside white line; reverse normal 3 frames clean. Still open: real continuous animation frame capture, full route visual run, comparison of every derived route after integration and tester verdict. No automatic claim of route completion or quality 9.

## Separate substantive defects

Glandon source virtual sampling ~8m between linear rows: 238 >15°, 96 >25°, 19 >45°, worst 82.4° at km18.839. Raw neighbouring grade changes max 8.94pp; current 24m runtime grade sampling softens trainer response but not visual mesh. Marmotte: 1,095/437/119 above thresholds respectively, 179° km56.622; exact source manifest mapParts 295/296 are one segment followed by its reverse, ~146m each, endpoint 45.343383,6.292434 in Saint-Étienne-de-Cuines. Verify route intent against actual road network before altering the source and distance. Suggested solution: source-bounded C1 adaptive resampling, locally 1–1.5m max spacing and ≤3° heading change per sample, ≤0.6m source deviation where validated, maintain elevation/grade/station and real hairpins. Check overlap and gates, independently compare before/after rider views. Do not blindly smooth a reversal. Terrain is Copernicus 30m source blurred twice then 60m serialized; visible mesh at D75 ~64m, hence angular ridges, cut banks, unrealistic striping, low flora density. Refine near route using legitimate fine IGN elevation tiles already held by project where verified, preserve source true roads and cut contact. Actual Marmotte detail35 frame shows a large existing white terrain seam/void beneath bridge at km29.052; reverse Glandon shows angular cut wall. Rail fix does not address these.

References for visual fidelity only: [Maurienne Tourisme Glandon](https://www.maurienne-tourisme.com/velo/les-grands-cols/glandon/), [Route des Grandes Alpes](https://en.routedesgrandesalpes.com/col-du-glandon), [official climb details](https://www.maurienne-tourisme.com/visiter_bouger/montee-cyclo-du-col-du-glandon-76554/). Actual route has six steep final hairpins, meadows, villages, river/large reservoirs, varying Alpine massifs; no photo pixels copied. Route data credit IGN BD TOPO licence ouverte 2.0; relief Copernicus WorldDEM-30 (see assets/simulated-routes/NOTICE.md). No surveyed road widths or bridge authenticity claimed.

## Final evidence update

Planner completed 26 derived variants × details35/75/100 (78 configurations), in addition to base30×3 (90 configurations; base run before merge consolidation, final merged panels rechecked); all ran successfully. This is placement planning, not independent browser validation of 56 routes. The final candidate exact independent Shapely check covers 9 Glandon/Marmotte configs only. Final F D75 exact normal frame at 6556/6564/6572 paired with previous `.15` rails: camera/quaternion identical, zero JS/WebGL/context loss, width/length/ascent intact. Marmotte D35 old and final at 29044/29052/29060 likewise exact matched camera and no errors. Reverse D75 three normal frames at 13362/13370/13378. Final Glandon F D75 six **actual consecutive rendering frames** via `--motion` at 6570–6571 m in forced .2m steps, normal composer path, progressive poses/quaternions, rail counts constant (329 panels/385 posts), no visible rail pop or intrusion in inspected frames0,2,5. This is a limited forced-motion scene, not a live trainer or full descent. Evidence `vride-rails-motion-final-20261226`. Angular road/terrain and gaps remain visible.

Source spur evidence: [Oisans Tourisme itinerary](https://www.oisans.com/equipement/la-marmotte/) dated 24 June 2026 specifies D927 into Saint-Étienne-de-Cuines then D74 toward Sainte-Marie, no deliberate out-and-back. The linked [public GPX](https://static.apidae-tourisme.com/filestore/objets-touristiques/plans/46/252/28703790/4065791.gpx) was fetched only for comparison, 2853 points, not used as replacement geometry. EPSG2154 distance from original mapParts 295/296 junction (957694.7,6476809.205) to official trace polyline **0.149m**, spur endpoint **146.310m** from trace. Spur measured 146.197m each direction, identical reversed segment; official route passes junction directly with no turnaround. [Savoie road authority order 22 June 2026](https://www.savoie.fr/upload/docs/application/pdf/2026-06/marmotte_granfondo_alpes_28juin206.pdf) independently confirms D927 and D74/D1006 junction route. Suggested separately versioned correction to derived route generation excluding this exact pair, preserving 294→297 junction, then regenerate route metrics/reverse variants/coverage and verify. No held source file was altered in rail change.

## Shared review integration .18 — additional exact geometry proof

Integrated exact candidate c836484/bf83a20 on .17 `7c957c5`, preserving .15 France
rim fan, .16 static continuation catalog/selector, .17 Sella normal correction,
all source geometry and route profiles. Structures v8 and rail helper v1 added
to cache339; visible version1.20261226.18. Original native/world route renderers
are untouched: actual SIM bridge placement has a single common call with the
same rendered row rights `R` and 3.5m halfwidth as its pavement. In addition to
168 candidate planner configurations and 9 independent France footprint tests,
full Sella F/R × detail35/75/100 were independently exported and checked by
Shapely: all six zero rail/post footprint intersections; 95.6–96.8% rail
length retained. Full Coast F/R × details35/75/100 had no active simulated
bridge slabs or rails (unchanged). That supports the same planner on all SIM
routes without a France-only exception. This is not a claim that all 56 routes
were separately rendered or that rails are real-world crash barriers.

Fresh integrated actual normal Glandon F6564m and R13370m, detail75, exact
same camera+quaternion as previous F baseline/R final candidate, length19934.37m
both, ascent1480.3/39.2hm unchanged. Both show rail/post geometry outside the
paved road. 329 panels,385 posts. `--paired-glandon --audit-geometry` samples
actual transformed beam/post boxes within 120m of the camera: 60 beams and
36 posts per direction, 5364 actual road mesh rays each (10728 total), zero
intrusions; 36 post base-center actual slab-top rays each (72 total), zero
unsupported or invalid embed depth. This verifies centers, not full post
footprint bearing. No JS/WebGL/context loss, ordinary composer/lighting intact.

TypeScript, 23 targeted tests and guarded public build passed (including 5 sky/
fog checks and source regeneration). Both rail and prior safe-normal helper
assets verified in allowlisted public output. Independent visible rail reviewer
accepted the specific fix, while remaining panel gaps and angular road/cut/
mountain geometry need separately tested improvements. No roof or road shape
change and no full trainer ride/subsequent live tester verdict yet.

Fresh integrated evidence: `vride-rails18-smoke-20261226`,
`sim-glandon-north-forward-75-golden-0-6564.png` and
`sim-glandon-north-reverse-75-golden-0-13370.png`, actual geometry JSON alongside.
Previous reference `.15` F `vride-rails-before-20261226` same station file
`sim-glandon-north-forward-75-golden-0-6564.0.png`; R isolated verified candidate
`vride-rails-final-reverse-20261226` station13370.0. No production deployment by
this isolated integration agent. Root review/push follows.
