# Flanders far north rim exact coarse-owner witness — private candidate

Production baseline `77df149ee3864dbb8399a4fba86ca9b1a53de37d` (1.20261230.19); actual native ordinary selectable Flanders forward, 2-lap synthetic trainer, stationary source witness 128345 m; 40 visible owner rays, no browser/renderer errors. This is not a full ride.

## Findings

Dark distant polygon around screen (1200–1230,350–380) is the original WORLD coarse triangle adjacent to the existing fine north rim `z4956.522`. Exact native vertices `(9326.087,76.500839,4956.522)`, `(9391.305,63.059433,4956.522)`, `(9391.305,56.829582,4891.304)`; normalized face normal `(0.201,0.975,-0.093)` vs neighbouring fine `(0.197,0.954,+0.228)`. Fine and coarse agree in edge elevation, but outside northward slope is −0.0955 and fine inward continuation is +0.24. This is opposite the near bank previously repaired; do not reuse its downward relief blindly.

| Actual world X,Z | Rendered Y | Existing meshH | Existing baseMeshH |
|---|---:|---:|---:|
| 9338.085301,4955.971957 | 73.975428 | 75.294126 | 73.975444 |
| 9351.869755,4955.861301 | 71.123877 | 71.823505 | 71.123876 |
| 9362.733652,4953.534529 | 68.662562 | 68.587386 | 68.662547 |

Cause: `meshH` falls back to smooth-cubic WORLD sample off road, but the rider detail mesh that would render that sample is explicitly suppressed near the Flanders owned fine patch; the original triangulated coarse cell renders. A smooth query therefore disagrees with visible physical surface. Red neighbouring rock face is actual steep Flanders fine mesh, not this seam; no geometry/material change proposed there.

## Narrow correction

`createFlandersNorthCoarseOwner()` validates original source grid, 3 native measured parent vertices, matching fine boundary and measured slope. It returns unchanged physical `baseMeshH` only in exact half-open cell col557,row489, bounds x9326.0869565–9391.3043478,z4891.3043478–4956.5217391. It is not a terrain replacement and must not enter the coarse-hole occupancy mask. No positions, indices, materials, road alignment, terrain height or placement planner modified. Existing source height ownership precedes this optional local fallback. Spatially fixed, not switched according to current camera, because any moving detail patch that could reach this cell must overlap the adjoining source fine terrain and is suppressed.

Focused CPU tests: 2/2 (121 actual Three triangle rays including the unobserved fourth-corner fixture, 3 exact native witness heights, half-open boundary and fail-closed wrong source). No accepted previous plan items are within the cell plus 20m, but native full accepted records and decisions must still be compared. No release claim pending actual forward/reverse contact and plan evidence. This change does not improve the visible dark shape by itself; it restores authoritative contact for this exact source cell before considering any physical slope adjustment.

Evidence private local: `flanders-distant-seam-native19-F-3048/proof.json` and `0-128345.0-high.png`.
