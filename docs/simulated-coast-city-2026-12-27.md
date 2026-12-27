# Shared Scheveningen skyline from source city models

Baseline current .43 (`06929bb`), city independent of dune candidate. Existing
held source `scheveningen-broad-source-mesh.json` contains 115 actual BAG
BuildingParts from PDOK 3D Basisvoorziening 2025 and 3DBAG CityJSON, reference
2026-11-17. Earlier `KURHAUS-CITY-SOURCE.md` documented screening and provenance.
Source asset SHA-256 and exact retained public source IDs are in the compact
packet; no old source route, ground, Y NAP or private QA metadata is included.

All 34 open/nonmanifold parts rejected. Remaining 81 filtered simultaneously
against actual six coast variant road lines and simulated terrain. 29 fail the
conservative road buffer. Retain the same 52 topology-valid source shapes (2,576
wall/roof triangles, 148 KB compact relative packet). Source model relative Z
retained to 1 cm precision. Re-evaluate footprint, cut/water safety and ground
support in actual runtime; shift relative building base to top of its existing
virtual terrain and ground foundation sides using exact terrain sampler. All
six CPU route fixtures retained exactly 52 IDs, min runtime CPU road clearance
26.36 m, max foundation 3.122 m. No terrain, virtual road, ride physics, history,
other region, or profile changes. Authored wall brick/stucco, window and roof
finishes; not surveyed facade photography. Generic scenery excluded only within
actual retained building rectangles + conservative 7 m margin. No collision.

Kurhaus excluded from this pass: its held source mesh is invalid-solid, actual
virtual perimeter varies 6.59 m. Do not mount that model without separately
reviewed visual support/terrace contact. Pier actual deck support not certified.

Attribution: Kadaster / PDOK 3D Basisvoorziening 2025, CC BY 4.0, and 3DBAG by
TU Delft 3D Geoinformation Research Group and 3DGI, CC BY 4.0.
https://3d.kadaster.nl/productbeschrijving/ ; https://docs.3dbag.nl/en/copyright/

CPU: `node --test tools/simulated-coast-city.test.mjs` (all six actual variant
fixtures, same 52 IDs, support samples and no source/virtual route mutations).
Browser view and actual rendered support verification required before release.

## Actual browser F/R verification (27 Dec)

Chrome/SwiftShader, offline account, graphics 75, noon. Both actual full
virtual directions mounted all 52 shared source buildings in five batches.
F station 20,266 / 20,291 / 20,316m; R station 20,989 / 21,039 / 21,114m.
Each: 741 rendered terrain support rays, zero missing, max deviation from
sampler 0.00000169m. Each 99 physical road/pavement rays, zero missing, max
floating error <0.00000001m. Actual F/R min clearance 28.132/26.715m;
max foundation 2.479m both directions. Zero JavaScript / shader errors.
Distance/ascent retained F 41,930.03m/111.1m and R 41,789.70m/107.8m.
Same-scene visual comparison switches only source skyline group; the existing
scenery exclusion remains in both frames (not the deployed baseline). Actual
normal rider view shows the new apartment-block silhouette in both directions;
no visible floating/road intersection. Whole frame pixels differ >15 RGB by
1.62–2.38% F and 2.11% R in selected comparisons. It is an incremental
recognizable urban layer, not a fully modeled Scheveningen. Existing flat grass
around the city, angular road turns, repetitive windows, absent prominent
Kurhaus/pier and incomplete boulevard remain visibly weak. No quality-9 claim.

Independent review of both F/R contact sheets: meaningful bounded city skyline
and credible scale; no visible foundation gap or overlap. Repeated blue identical
windows, flat apartment cubes, absent balcony/roof depth, no promenade or landmark
contrast: reviewer estimates these views 5.5–6/10, not recognizable full Scheveningen.
Recommended incremental layer only, preserve as groundwork for boulevard/landmarks.
