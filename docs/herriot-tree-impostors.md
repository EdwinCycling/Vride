# Herriot central-tree impostor prototype (inactive)

Four orthographic views per species (willow, spruce, oak), generated directly from
the shipped 3D geometry / vertex colors and the existing foliage spray textures.
No separate models, no browser/GPU load, no change to the original regional atlas.
Run `python tools/bake-herriot-tree-impostors.py` with NumPy and Pillow. JSON
records source hashes, atlas hash, crops and the precise library model width,
height and ground pivot. Run `python tools/herriot-tree-impostors.test.py` to validate.

Integration: do not activate for non-Herriot regions. Use a single billboard facing
the camera, with the exact near-tree height and width fit. The card UV crop is selected
by the closest quarter-turn of the camera bearing in the **tree's local** coordinates:
0 faces +Z, 90 +X. Use identical deterministic tree ID, position, yaw, and instance tint
to the near model; continue to use original source dimensions for normalized world
scaling (not model dimensions as world metres). Fade complementary alpha-tested near/
far meshes only for actual promoted owners; restore originals on owner retirement.
A cross-plane impostor with the same crop applied to both planes is not equivalent.

Bake stores diffuse albedo (linear multiplication of shared vertex colors and spray,
then converted to sRGB), not weather, tone mapping or shadows. Bark base and tint are
matched, but the live canvas bark noise is approximated; original shared geometry
includes slight below-ground roots which are clipped at y=0. Silhouette masks use the
same 0.4/0.42 threshold concept (nearest texture sampling); alpha bleed contains no
new visible pixels. Existing far material vs near PBR light response is still a runtime
verification point; use matching light response (avoid double tint or double baked light).
Quarter-turn selection can pop; test at angle boundaries, or use stable nearest-view
with hysteresis and only cross-fade when required. Four views are the minimum prototype:
do not silently extend to other species or production before rider-camera checks.

Visual acceptance: the CPU preview shows central willow/oak full green crowns and
spruce tapered green limbs rather than the old beige cards. The central 3D shape is
not made more botanically detailed by this bake; it precisely reuses that geometry.
CPU proof is not a real browser lighting or high-speed transition test.

## Isolated runtime candidate (not live)
On the `.13` base, the new single facing card is a render-only instance for exact `herriot-*` tall source owners matching the three baked species (pollard maps to existing central willow). The original cross-card source matrix and physical triangles never move; its visual fragments are suppressed only when the replacement asset actually loaded. If loading fails, keep original renderer. New card and matching near 3D batches are tagged presentation-only; the existing physical source still participates in all scenery checks. One shared atlas/tint, central near pool count/triangles unchanged, exact source yaw/scale and stable shader world-space complementary dither. Original non-Herriot material untouched. Lower graphics still can use the normal near count budget; matched library loads only when needed. 27 targeted CPU tests plus two CPU bake checks; actual shader compile, high/low color and yaw comparison and graphics replan owner parity remain release gates. No broader scope.

Native first matched runtime F D85 `0f45f8a8`: 297 exact source owner matrices, all unchanged over mode toggles and detail40→85; previous 218 scenery owners retained (only Wensley existing wall y 9.5µm from .13 local entrance). Actual registered willow/spruce three views at 43–49m, 4,576/5,784 tris each, 0.1ms selection, measured frame p95 33.4–33.5ms before/after. No shader/route errors. Hue/silhouette now vastly closer but facing-card luminance still too bright (native median willow card103/120/40 vs near42/69/21; spruce92/103/50 vs46/63/29), so add scoped per-species linear card light calibration, not alter near model or any other route. Need real new images for willow, spruce and oak before any activation. Native proof `herriot-matched-atlas-F-3112` local.
