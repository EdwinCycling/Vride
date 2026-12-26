# Glandon white square diagnostic — 26 December 2026

Status: investigation only; no release or global bloom change. Base `ec2d2a59cfb8b4914830e874bcfe4a43e9d66152` (.24). The large white square seen in actual normal detail-75 screenshots is distinct from an independently reported and not reproduced black-frame/rectangle issue.

Offline browser, standard compositor, no external traffic or account/trainer writes. At fixed source physical points F `[-4447.5,-7721.2001953125]`, R `[-5190.2001953125,-7099.7998046875]`, nearest route row station F15994.84058/R2914.74901, expected raster 1240×820. Test-only `tools/simulated-france-white-square-browser.py` instrumentation runs immediately before/after actual final render and restores altered properties; no production HTML modified. Normal connected saturated clusters F118/R949 pixels. With bloom temporarily off for diagnosis raw F2/R11 isolated saturated pixels, and base tonemap retains those exact pixels on tiny linear slits. Road env reflection strength zero, flat opaque road material, removing roughness texture, direct sun intensity zero do not remove square. Hiding R nearest unnamed mesh504 emitted an invalid black *whole* frame; excluded from causal proof. F terrain tile hiding increases glare. No fix is claimed. Next: exact 4×4 subpixel rays at those raw white pixel positions and temporary closure of candidate seams, then normal F/R proof with bloom still enabled.

## Proven source and F diagnostic

Independent actual-source mesh rebuild (the source grid, not the browser graphics-density terrain) shows the old coincident-vertex smoothing generates exact zero and face-opposed normals, matching the prior Sella HDR defect. Glandon N F 56,574 normals / 164 zero / 1,717 opposed / minimum dot −1.00000003, R 56,574 / 166 zero / 1,713 opposed / minimum dot −1.00000003. The existing hemisphere-safe helper produces zero invalid/opposed normals and minimum positive face dot 0.80495 F / 0.79939 R. Before and after positions/UVs and actual instanced flora matrices are byte-identical; only cut-wall normal-dependent appearance changes.

F exact 32 subpixel rays across raw bright pixels (690,345), (691,346) all hit local geometry, 18 terrain and 14 SIM cut surfaces (11 shoulder and 3 wall, at 37.39–41.77m), three wall hits at lateral 4.04995m. No sky gap. Temporarily applying the already-shipped Sella hemisphere-safe normal algorithm to nearby French cut walls removes the large normal-compositor glare (118 connected pixels, 121 saturated 37×37 ROI → 0; center [255,255,255]→[45,48,34]) while normal bloom remains enabled. Temporary added road-inner/shoulder-outer 3D seam closure does not remove glare (118 connected pixels each). Candidate changes only the existing safeCutNormals activation guard to include SIM French EPSG2154, retaining Sella and exact French rim grid. No road/support/fysica/weather/terrain-position changes. Focused source/normal/cut-rim tests 15/15 pass.

R repeated normal baseline 955 connected bright pixels / 956 ROI saturated; raw base tonemap 11 pixels at (523–525,329) and (515–522,330). All 176 exact subpixel samples hit local surfaces: 96 SIM cut, 78 legacy shoulder, 2 terrain. The identical nearby safe-normal substitution removes entire R connected cluster and saturated ROI to zero, center [28,34,28], normal bloom still enabled. Thus confirmed F/R normal defect rather than an open sky slit, not addressed with new geometry, removing shoulder, or disabling bloom. Source `vride-france-white-subpixel-20261226` local diagnosis includes exact raw normal vectors, screenshots and controls.

## Candidate actual production-guard validation

Actual deployed-style `ride.html` guard enabled for EPSG2154 and original EPSG25832. No test-only normal substitution, no postprocessing toggles. The proof samples 12 adjacent camera stations at 1.25m steps in the ordinary animation renderer using the local test-only offline seek, not a physical trainer ride. Prespecified central region x360..849/y250..469 checks pixels with all RGB>=250. Normal detail75 composer, rays and bloom all enabled. F: actual density 21,759 cut triangles/65,277 vertices, zero invalid or near-zero normal, min own-face dot .79726415, maximum unit-length error 4.83e-8, all 12 central regions zero saturated pixels. 120/120 pavement rays hit, zero buried, max contact error 2.27e-13m. F station end16,008.59058m, distance19,934.37m/ascent1480.3m. No JS/WebGL failures. Build and TypeScript pass. Candidate proof folder `vride-france-white-candidate-final-20261226`.

R final true guard likewise passes all 12 adjacent normal-compositor/bloom-on frames, central saturated pixels all zero (24/24 F/R). 21,759 cut triangles/65,277 normals all finite/nonzero, min own-face dot .79088815, max unit-length error 4.98e-8. 120/120 pavement rays hit, zero buried, max contact error 2.27e-13m. Combined F/R 240/240 contact rays. R end station2,928.499005m, unchanged distance19,934.37m/ascent39.2m. Normal WebGL context retained, zero JS errors. No blanket claim about every France location; the reported/reproduced Glandon white glare was fixed at both test camera regions. Remaining broader scenery, exposed cut visual fidelity and separate unverified black rectangles are not addressed here.
## Integrated review .27

Exact sealed `b5d0ce4` patch applied cleanly on review `.26` `46a89a1`, preserving
Colfosco spruce/architecture, Pienza revision, prior French rim/tunnel/water,
weather and Codex main `93a7fcf`. The unique production edit is the existing
safeCutNormals option guard: SIM only with EPSG25832 or EPSG2154 origin. The
already-published helper module, all positions/UVs/geometry/foliage and physical
road profile remain untouched, no global shader/bloom adjustment. Shell 348,
product `.27`; existing helper URL v1 unchanged. 26/26 integrated targeted
checks PASS, including finite normal/source checks, Sella six detail/route
contexts, Pienza history/route identity, lake and cloud/weather. TypeScript
noEmit and public build passed (including exact old source regeneration, route
gates and 5/5 build weather checks); public ride, version, SW and safe-normal/
valley modules hash match source. The earlier sealed candidate actual F/R
24 normal bloom-on adjacent frames/240 pavement rays remain the actual visual
proof for this exact scoped runtime. No duplicate integrated GPU run (queued
other physical testing); no trainer hardware, whole-France or black rectangle
signoff. Review only, no production deployment.
