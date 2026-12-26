# Northern dune relief and soft soil - 26 Dec 2026

The existing held public source `coast-northbound-36894` has AHN6-derived
render-only terrain (Actueel Hoogtebestand Nederland, CC BY 4.0; https://www.ahn.nl/;
source integrity and attribution in `docs/simulated-dune-context-2026-12-26.md`).
Of 2,821 3m sample locations inside the 90m source window, 2,544 have a
terrain triangle; 277 are missing. The preview terrain relative visual height
range is -8.49..+6.05m. It cannot safely replace the virtual height datum.
Instead a dimensionless 0..100 positive illustrative form grid, with an explicit
missing-value sentinel, is regenerated from the public source by
`node tools/build-simulated-dune-relief.mjs --check`. No raw source height or
preview road is published by this adaptation.

The runtime mounts small fine-triangulated, rounded visual forms only in dry
intact coarse cells that have no existing terrain cut; a 40m road distance
protects the maximum 3.65+29m ordinary road support extent and fine triangle
footprint. All cell boundaries retain the exact old triangulated base height,
positive delta only and axis delta grade at most .23. The virtual DEM, wet mask,
ride axis, distance, ascent, grade, road contact and shoulder footprints are
unchanged. The rendered-ground sampler uses the exact fine triangles for
scenery placement. In the source-labelled dune context only, ordinary cut wall
cross-sections have modest monotonic rounded toe and crest (same endpoints);
cut-face flora still uses the actual triangulated faces. Local soil shader
reduces steep-rock contamination and grass normal ripple and simulates a very
small warm sand bounce in shadow. No other region's material is altered.

The package explicitly disclaims surveyed cycle-lane widths, legal access and
physical wheel-contact certification. The selected OSM/NWB route axes do not
include a per-edge cycleway width/type table; the adapted preview road mesh is
not a surveyed width. A narrower route-specific actual bicycle-path pavement
would require verified public road-type/width data and consistent pavement,
shoulder, cut, support and contact changes, not a fictional local width. This is
still open, as are broad landscape skyline accuracy and complete coastal urban
landmark coverage.

## Verification

Targeted 22 tests (dune source/shape/grounding, water, harbour, version/cache)
pass, source regeneration check passes, TypeScript check and public Netlify
packaging build pass; 56 routes, 45 with categorized virtual climbs and 99 gates
unchanged. Actual isolated Chrome F/R geometry proof follows below; no user
account, trainer, external request or production deploy.

Final actual detail-75 F/R browser passes, four identical camera station offsets
-70, -35, 0, +35 m. Actual engine grid is not the pure fixture grid: only 3 safe
cells per direction, 223 modified fine vertices each, peak +0.563m, minimum
changed vertex axis clearance 47.247/47.211m, max axis delta grade .194. Each
has 39 locally rounded wall quads. 192 actual relief terrain rays per direction,
zero misses, maximum rendered-height error 0.000042m, zero sampled seam height
error and zero altered terrain within 24m of pavement. 195 road-contact rays
and 66 vegetation terrain rays per direction, all hit; 78/82 cut-face plant rays,
all hit, maximum cut height error .000233/.000218m, no floating roots. 796/799
plants, zero wet-mask changes. Virtual distance/ascent remains exactly
41930.03m/111.1m and 41789.70m/107.8m. Zero JavaScript or WebGL shader errors.
The 17 additional SIM routes/stations/cut/loop regression tests passed.

Visual comparison: subtler sandy grain, less speckled cliffs, small rounded
local-profile improvement and modest warm reflected light. The bank still
appears strongly shaded on one side and the road/cut skyline is often angular
and wide; the safe outer relief is too low to transform the complete skyline.
This is a bounded incremental visual improvement, not a 9/10 quality claim or
finished Dutch dune network. Real cycling-width source and finer near-road
terrain fit remain the principal next tasks. Reproduce
`python tools/simulated-dune-context-browser.py --out <temporary-folder>`.
