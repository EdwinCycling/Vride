# Sella cut-wall HDR corruption — diagnosis and guarded normal repair — 26 Dec 2026

Baseline review .14 `6246423`, normal actual compositor (not a direct diagnostic
render), Colfosco F station 1743.5m, R49462m. Existing from earlier .12/.13.
This work is isolated; not deployed. The independent physical cut-rim fan from
France .15 is not the fix for this visual corruption and is not changed here.

## Observed mechanism and counterproof

The normal compositor at detail75 shows square HDR flares and a black dotted
line extending beyond the outer road berm. For the F frame y305:550 image ROI
(1240x820 actual render), baseline has 10,154 nearly-white pixels (all RGB>248),
660 nearly-black (all RGB<5). Diagnostic toggles in the *same actual camera*
confirmed (all other components unchanged):

| Diagnostic only | White | Black | Observation |
|---|---:|---:|---|
| normal .14 | 10154 | 660 | large bloom squares + black stippling |
| no bloom | 4 | 0 | tiny bright points, not a suitable fix |
| no rays | 10357 | 10 | secondary propagation even with uAmt=0 |
| no lens | 11836 | 1008 | not source |
| no shadows | 10129 | 659 | not source |
| no points / lines / emissives | ~10109–10158 | ~654–657 | not source |
| no pavement | 10724 | 653 | not source |
| no scenery/vegetation | 10157 | 655 | not source |
| no cut group | 0 | 0 | cut source localized |

Applying the exact independent .15 terrain-rim fan (with Sella EPSG25832
experimental guard) reduced analytical rim gap but failed the P0 normal F/R
screenshot. F 10114 white /656 black, R292 white vs prior325. The underlying
physical edge gap and the HDR corruption are independent; no claim that the
former is fixed for Sella by the present normal-only patch. Analytical regular
terrain F/R × d35/75/100 fan probe (separate candidate, not committed): 487,170
post-fan samples, old max gap .809m, old overlap1.447m, corrected outer rim
error ≤2.274e-12m, +3014..3655 fan triangles. Source geometry remains held.

A second diagnostic isolated only the wall (not shoulders/grass): removing
`Virtual rendered cut wall` removed both artifacts, while the actual missing
wall exposes a white background strip that does **not** bloom. Therefore the
sky leakage itself is not the cause. The smoothed wall normals include 350
zero-length vertices in the tested fan geometry. Toggling *only* its original
normal map off leaves 10112 white/652 black; a simple alternate material gives
9/0 but loses desired terrain texture. Restoring flat per-face normals (same
wall geometry, original material/normal map and bloom/rays/lens) immediately
produces 0/0. This establishes invalid or cancelling smoothed normal directions
as the rendering cause; no GPU floating-point NaN readback is claimed.

## Narrow correction

`assets/simulated-cut-wall-normals.mjs` groups coincident vertices but computes
per-corner smoothed normals only from directions with dot ≥0.25 against that
corner's own face normal. Dot² weighting preserves continuity among compatible
faces. Opposing directions are not merged; a collapsed triangle gets a finite
unit fallback (a valid coincident direction or up). For any nondegenerate face,
each corner remains in its hemisphere so barycentric interpolation cannot
cancel to zero. Original face positions, UVs and index/count are untouched.
Original shader, normal map, sun intensity, bloom, rays, lens, rain/weather,
terrain grid, cut widths, distance/ascent, source flowers/trees/buildings and
near-tree LOD remain unmodified. Rooted cut grass instances retain exact matrix
values, verified by real Three.js test. No blanket flat shading, disabling bloom,
clamping global HDR, or disguising a hole.

`safeCutNormals` option defaults false. `ride.html` activates it only for
`SIM_ROUTE && !!real.terrainOriginEPSG25832` (Sella), while other routes retain
existing normals. The common helper is a pure module, not a new route engine.
Review integration must preserve the .15 France-only `rimGrid` option,
current route connectors, and all Codex changes. Use cache/version once per
root integration, not in this isolated proof branch.

## Verification

4 pure tests: opposite vectors, degenerate fallback, guaranteed hemisphere,
actual Three mesh unchanged position/UV/count/grass matrices and unit normals.
`tools/simulated-cut-wall-normal-browser.py` uses the ordinary normal final
animation render path with test-only station hold, no account/sensors, and three
consecutive frames. It audits all wall normals and their dot against the original
face normal, plus actual road, source-building ground, roof, and plant rays.

At detail75, full actual F/R Colfosco, golden and manual rain (4 modes, 12 normal
adjacent frames). Candidate normals only; no Sella fan: F wall triangles50,976,
152,928 normals; R50,682, 152,046 normals. Zero zero-length/nonfinite; worst unit
error 4.84e-8, min own-face dot .822. 120 road-contact rays per mode without
misses/burying; 200 foundations, 70 source roots, 10 roofs per direction/mode
without misses, max ground error4.18e-5m. All 30 buildings/361 plants remain.
Distances F51549.98m/1764.4hm, R51466.35m/1762.4hm unchanged. Weather fog,
exposure and manual rain=1 correct, bloom/rays remain enabled. The ordinary
screenshots show no square glow or black dotted line; the coarse mountain
geometry and existing road/cut visual angularity are separate improvements.

Local uncommitted evidence (all images actual animation unless named toggle):
- old normal .14 `vride-sella-valley-composer14-20261226`, F/R Colfosco PNG.
- exact diagnostic toggles `vride-sella-compositor-isolation-20261226`,
  `vride-sella-cut-material-proof-20261226`, F/R fan counterproof
  `vride-sella-fan-proof-20261226`.
- candidate detail75 `vride-sella-normal-safe75-20261226`,
  `sim-sellaronda-forward-75-golden-0.png` through -2 and corresponding reverse,
  both rain variants, metadata JSON beside images.

Detail35 normal direct path on the exact normal-only .14 candidate: F/R golden
and manual rain, 12 consecutive frames, zero JS/WebGL/context loss. F 50,802
wall triangles, 152,406 unit normals; R50,646, 151,938 unit normals; worst own
face dot .82176, worst unit error <4.86e-8. 120 road-contact per mode with no
missing/buried; all 200 foundations/70 source roots/10 roofs per direction/mode
pass, worst terrain-ray residual 6.93e-5m. All 30/361 source objects preserved.
Detail35 intentionally uses direct renderer (no composer), France-only fog
correction still not applied to Sella. Proof `vride-sella-normal-safe35-20261226`.

Rebased isolated on exact France .15 `63c5b90`: existing France-only `rimGrid`
fan retained unchanged; independent safe normals option still defaults false
and is enabled only for EPSG25832 SIM. New helper and structures v7 import in SW;
visible version/cache increment deferred to root integration after current .16
connector work. No shared worktree touched or deployment/push attempted.

## Shared review integration .17

Integrated exact candidate 02a0255 and 5ef91e3 onto .16 `863a811` (no .16 route
picker/connector or .15 France geometry overwritten, source data unchanged).
Service worker cache338 includes structures v7 and safe-normal module v1;
visible version1.20261226.17. TypeScript, 27 targeted tests (normal smoothing,
France rim, Sella source and .16 static continuation) and guarded public build
(including 5 atmosphere/sky checks and source regeneration) passed; both
module assets verified in the generated public build. Independent visual
quality critique is pending; P0 correct does not imply overall route 9/10.

Fresh integrated .17 normal detail75 F/R same Colfosco station (1743.5 /49462m),
three adjacent actual frames each: all six prior P0 ROI pixel counts 0 nearly
white and 0 nearly black, no JS/WebGL/context loss, ordinary composer, bloom
and rays all enabled. F152,928 / R152,046 wall normals remain finite/nonzero,
min own-face dot .82235, same 50,976/50,682 wall triangles, route length/ascent
unchanged. 240 total lane rays, 400 foundation, 140 root and 20 roof rays, zero
misses/burying; source 30 groups/361 plants unchanged. Evidence folder
`vride-sella-normal17-smoke-20261226`, `sim-sellaronda-{forward|reverse}-75-golden-{0|1|2}.png`
and matching JSON. The earlier 24 detail35/75 golden/rain frames and this
integrated six-frame smoke demonstrate the fix without re-running all cases.
