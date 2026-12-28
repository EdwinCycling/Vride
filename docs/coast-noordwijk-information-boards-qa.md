# Noordwijk source-located visitor information panels (QA only)

Public PDOK BGT OGC `bord` collection, CC0, queried 2026-12-28: https://api.pdok.nl/lv/bgt/ogc/v1/collections/bord/items. Source municipality G0575, all four identities active `status=bestaand`, `plus_type=informatiebord`, relative level 0, creation 2026-08-24, publication 2026-08-25. EPSG:4326 source points converted to EPSG:28992 using PROJ. Existing BGT habitat raster, coast city/furniture exclusions and independently grounded rendered terrain enforce support and clearance. No source artwork, orientation or dimensions asserted and no actual official wording copied. Model representative 1.38 x 0.24 x 1.85 m, original neutral dune/sea colour motifs on both faces, two embedded posts, one vertex-colour instanced visual-only batch.

| BGT ID | RD E,N | Result |
| --- | --- | --- |
| e06d2a30-5736-5a7d-b126-fd9533ab0689 | 89611.900058,473275.349451 | eligible |
| 17b42d8e-ade1-5c0e-9be9-4dbc3dd880db | 89674.473058,473347.621451 | blocked: BGT class 10 building in entire footprint; not moved |
| bf22971c-d2aa-5441-bbef-02c109439d47 | 89688.850058,473340.638451 | eligible |
| 7944dbcd-0ed4-59d1-b3e7-51b4c673ac5b | 89695.625058,473345.014451 | eligible |

Four exact Hoek–Noordwijk / Scheveningen–Noordwijk variants (both directions); CPU test 12 placements and 84 supports: minimum centre road distance 5.445m; maximum virtual footprint relief 0.021864m; all support points >5m centreline with existing cut guard and additional 0.55m margin. No road or terrain mutation. Existing source points and geometry untouched. The fourth remains held; no speculative building-mounted sign. Native actual rider view and timing pending. No production activation until native root review.

The Shore/Aloha pavilion candidate has no exact BGT active building footprint found; JM Snacks source footprint matched 3DBAG but virtual ground envelope excess 1.85m vs real AHN surrounding grade (no high artificial plinth source). Three Katwijk pavilions from active BGT exact beach structures lie on virtual sea level far from route and are held. No terrain correction or fake placement made.

Native QA 2026-12-28 on exact 52d7307 (.53): 16 matched F/R D100/D30 saddle frames (F41.173/41.272 km, R0.620/0.719 km), 336 terrain and 144 road ray checks, zero misses, maximum terrain support error 0.000006275m and road error <2e-15m. Actual ANGLE NVIDIA Quadro T1000 D3D11 renderer, no context loss/page/shader error. 1 instanced batch/1188 triangles. Matched warmed stationary p95 F off/on 17.4/17.3ms; reverse 17.3/17.1ms (2,400 measured frames); no observed regression. Root reviewed full F/R montage and approved bounded normal gate. Representative only; broad missing urban ground remains separate.
