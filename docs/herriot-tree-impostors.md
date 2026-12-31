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
