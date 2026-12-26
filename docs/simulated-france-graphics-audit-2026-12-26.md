# France graphics audit and candidate, 2026-12-26

Baseline: `788e973` (`1.20261226.12`), detached worktree. No shared `ride.html`, `sw.js`, version or production changes. Screenshots were captured locally in offline Chromium, using the existing ride animation frame after the camera settled; older screenshot tests often invoked `renderer.render(scene,camera)` directly even when the real graphics profile uses the composer. This distinction matters.

## A. HDR fog clipping (not snow)

At `sim-summit-connector-reverse`, station 0, actual cockpit position `[-3151.1001, 2068.8200, -4750.2002]`, a ray into the distant white silhouette hits terrain at altitude `2052.84 m`, distance `3.20 km`, authored `snowline=0`. Detail 75 actual standard composer produces a grey/taupe mountain; direct diagnostic rendering at the exact same camera clips the same mountain to white. Detail 35 really does use direct rendering (`graphics-settings.js`: composer ≥55), and therefore clips in the actual user experience. This is not a reason to alter snow altitude, route geography, source terrain or gradients.

Measured golden-weather HDR `FogExp2` color `[1.1409770250,1.0816056728,1.0730959177]`, intensity `0.0007`, renderer exposure `.33`. The vendored Three r160 shader mixes fog after `tonemapping_fragment` and `colorspace_fragment` in direct rendering; in a render target the OutputPass maps the HDR result after fog composition. In the detail-35 mountain ROI, 92.32% of pixels have all RGB components >250 in the actual direct frame; a local experiment supplying the matching ACES-display-linear fog temporarily reduced it to 0%; mean RGB 245.51/246.19/246.96 → 176.16/173.67/173.99. Detail75 composer reference mountain ROI >250 = 0%, direct frame = 99.63%; temporary ACES fog direct mean 179.81/176.46/176.01 versus composer 179.58/176.53/176.04. This correction is approximate for partly fogged surfaces because shader blend/output order remains different; it fixes the fully fogged HDR clipping without changing lighting or geometry.

`assets/simulated-france-atmosphere.mjs` copies the existing Three r160 ACES fit coefficients from the bundled MIT-licensed source (`assets/vendor/three/0.160.0/LICENSE`). The helper temporarily supplies a separate display-linear `FogExp2.color` object to the direct renderer, restores the original reference in `finally`, and avoids mutating the original HDR Color used by sky and weather materials. The mapped Color object is reused per Fog. Neither composer nor environment PMREM passes should use this helper.

**Integrated in review .14 (cache335):** final render branch uses `renderDirectWithDisplayFog(THREE,renderer,scene,camera)` when `(!activeGraphicsProfile.composerEnabled || !composer) && SIM_ROUTE && real?.terrainOriginEPSG2154`; otherwise preserve exactly the ordinary render/composer call. The module and sky v3 are in SW/cache335 and version bumped once. Guarded build runs the focused fog and sky tests. Native/world/coast/Sella direct fog remains untouched pending separate review. The common sky fix below is independent.

## B. Two-column vertical sky stripe

At detail75 standard actual composer frame, a visible vertical line crosses the sky at x627/x629 of the 1240×820 canvas. Pixel-column mean absolute RGB jump over top 25% of image: 5.74/5.77; adjacent smooth gradients roughly .5. Direct equivalent: 5.80. Disabling the distant cloud plane or weather dome, doubling camera far and swapping the Three Sky box for a recentered sphere did not change it. The actual fair-weather sky is `assets/landscape-sky.js` with the authored periodic `vride-cloudbanks.webp` directional atlas. Implicit texture sampling uses a longitude modulo; near the 0/1 wrap, the GPU treats the derivative as a full texture-width jump, sampling an inappropriate coarse mip for two columns.

Candidate patch retains the existing atlas, all sky colors/lighting/weather/time, and the same number of texture samples. It corrects the longitude component of implicit derivatives by subtracting the nearest integer; supplies explicit gradients to texture2DGradEXT / WebGL2 textureGrad, with the original sampling as fallback when gradient extension unavailable. Actual same-camera detail75 standard compositor pixel-column jumps drop from 5.74/5.77 → .57/.56; direct 5.80 → .17. The range x40–60% in the patched compositor has no column jump greater than .63. WebGL1 machine execution not confirmed; guarded fallback remains the original path.

## C. Separate confirmed geometric cut-edge gap (not fixed here)

The narrow light diagonal line on the left verge of the same actual cockpit frame is not an alpine material artifact. Seven targeted screen rays through the slit at pixels (359,336),(358,337),(355,339),(350,343),(349,344),(345,347),(344,349) found no nearby terrain/wall: two saw sky and five hit distant ground 5.7–7.1 km away. Adjacent rays hit the nearby terrain or wall at 13.6–14.1m. 360 paired probes at 1.5cm offsets around both outer rims, first 18 road rows, found 0 outside terrain misses, 56 inner wall misses (some offset/tangent ambiguity), maximum observed terrain-above-wall difference .301m at virtual station75.52m, and maximum overlap .627m. The earlier exact pavement fringe endpoint ray is separately documented in the Croix source audit; this is a visual outer cut rim, not a rider lane contact fault.

`mountSimulatedCutWalls` currently joins `ground(rim endpoints)+.025` linearly along the road row; the original DEM is piecewise grid triangles and its cut boundary may change slope mid row. The next separate repair should split the outer cut rim at DEM grid crossings and diagonal intersections or construct a continuous terrain-sampled closure strip, preserving the existing road/cut XY and actual ground. Verify screen rays, continuous seam height on both directions, cut-plane support, no overlap of pavement, and other SIMs. Do not mask an actual geometric hole with white color tweaks.

## D. Source-based Télégraphe valley (next task)

Existing held visual packet `assets/beta-route-packages/france/telegraphe190.json`, EPSG2154 origin `[972425,6463130]`, IGN BD TOPO Open Licence 2.0; 83 mapped footprints with representative authored roof/facade architecture, 314 mapped building rows, source forest masks. Dry fit against actual generated route axes and displayed source-triangulated Copernicus ground (not measured source building floor elevation): across full Marmotte Croix and Glandon F/R plus standalone Télégraphe F/R, 82 footprints within 120m of the actual road, 81 clear every 2m boundary probe from the cut and wheel corridor, 76 have foundation relief ≤3m. Exact same acceptance counts in all six; 1 rejected distance, 1 road/cut, 5 relief. Existing `gardena/colfosco-scenery.mjs` renderer supports grounded boundary skirts and detailed representative alpine facades; reuse and cull rather than inventing new buildings. Separate visual source candidate only. No false survey-height or actual road release claims.

## Evidence location

Local outputs (not committed; not user credentials): `vride-france-graphics-evidence-20261226` (`normal` = actual composer, `direct` = diagnostic), `vride-france-graphics-evidence-20261226-35` actual direct fog experiment, `vride-france-graphics-evidence-20261226-75` post-sky normal versus direct, `vride-france-cut-evidence-20261226`. `tools/simulated-france-atmosphere-browser.py` is an offline local test harness that temporarily instruments only the actual final render branch (does not edit ride.html) to compare raw/corrected frames in both graphics profiles. Geometry/profiles untouched. No production deployment.

### Final helper and actual-frame verification

The exact exported helper, including keeping the original HDR Color reference for the sky, was then exercised by the local actual-frame harness at detail35 and detail75. All 12 captures (two choices × golden forward, manual rain forward, golden rear × two graphics profiles) completed, zero JS or WebGL shader errors; camera position, source snow amount, raw HDR fog, and rain toggle matched in every paired comparison. At detail35 golden forward the same ROI again had whites 92.32% → 0% and mean 245.51/246.19/246.96 → 176.16/173.67/173.99. Manual rain remains 1 with exposure .5 and RGB 189.53/196.06/206.83 → 155.58/161.18/168.26, close to the ordinary detail75 rain compositor ROI RGB 159.29/163.96/170.62. Golden rear sky ROI unchanged. Detail75 composer deliberately bypassed helper: golden forward 179.59/176.51/176.01 vs 179.58/176.50/176.00, rear 179.04/187.80/195.91 vs 179.04/187.80/195.92; slight differences are normal animated clouds/rain, not weather state. All 4 focused tests pass. Outputs: `vride-france-atmosphere-final-20261226` in local Temp. This was the isolated candidate evidence; integration in shared review .14 followed. No production deployment.

### Integrated normal-render check .14

Integrated exact isolated source commit 53b37844 onto .13 0381a93, preserving all
prior geometry, source holds, Sella environment, route selector, Strava and
analysis. Runtime has one guarded France-only direct fog call, common sky
periodic sampling v3, and unchanged composer invocation. The updated browser
harness captures the actual animation branch, not a substitute renderer. Its
optional `--baseline-commit 0381a93` also serves that commit's exact old
`landscape-sky.js` so the comparison uses both historical runtime and sky.

Targeted 44/44 tests and source regeneration, TypeScript (existing local
compiler and typeRoots), guarded public build passed. No changes to weather
profiles, source data, ride geometry or snowline rules.

Actual .13 (0381a93) and integrated .14 frame evidence: Col de la Croix de Fer
summit connector reverse station 0, same camera/quaternions, six normal captures
per version: detail35 and 75 × golden front, manual rain front, golden rear.
Every screenshot used the ordinary final rendering branch. No JS/WebGL error
or context loss; source route length 2878.38 m, 12.7 hm and original HDR fog
unchanged. Manual rain remains 1, same exposure; snowline sample remains 0.
- At detail35 the same mountain ROI (27-36% H, 65-80% W) near-white RGB >250
  area went 92.3234% → 0.0000%; mean RGB 245.51/246.19/246.96 →
  176.16/173.67/173.99. Manual rain RGB 189.39/195.93/206.73 →
  155.46/161.08/168.17. This is display fog, not a modified snowline.
- At detail75 actual composer, ROI x800:1000, y220:300 mean RGB remains exactly
  179.5938/176.5404/176.0591 (0% clipped), demonstrating unchanged fog output.
  Sky seam columns 627/629 in top 25% RGB adjacent jumps 5.693/5.642 →
  0.571/0.540; local range 40-60% max 0.646.
- Local proof folders: `vride-atmosphere14-baseline-20261226` (.13) and
  `vride-atmosphere14-reference-20261226` (.14), e.g.
  `sim-summit-connector-reverse-35-golden-0.png` and detail75 counterpart
  with corresponding JSON metadata.

Full-route scope smoke: actual normal start frames of Marmotte Glandon and
Croix, both F/R and details35/75 (eight screenshots, 960x640 viewport), all
zero JS/WebGL errors and no context loss. All four route lengths and ascent
unchanged across detail profiles: Glandon 175524.27m / 5741.1hm F, 4609.1hm R;
Croix 177954.48m / 6043.4hm F, 4911.4hm R. Detail35 direct scope eligible,
detail75 composer ordinary path. Local `vride-atmosphere14-full-20261226`.
No end-to-end route completion or trainer test is inferred from a start frame.

Sella regression: same normal detail75 compositor Colfosco F station1743.5
and R station49462m as .13 evidence, identical camera, quaternion, station,
composer active; zero JS/WebGL/context loss. Mean absolute RGB across entire
frames .494 in both directions (animated weather/sky and common seam fix);
no new visible scene defect, existing compositor glow/stippling unchanged.
Folders `.13 vride-sella-valley-composer75-20261226` and `.14
vride-sella-valley-composer14-20261226`. French direct fog scope does not
apply to Sella.
