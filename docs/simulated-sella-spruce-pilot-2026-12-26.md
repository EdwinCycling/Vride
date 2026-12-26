# Colfosco spruce patch, representative visual-only pilot

Official Provincia Autonoma di Bolzano [real land-use map 1:10,000](https://data.civis.bz.it/dataset/carta-delluso-del-suolo-1-10-000), [forest types](https://data.civis.bz.it/dataset/foreste-tipi-forestali-tipologie-forestali) and [bare-ground DTM 2.5m](https://data.civis.bz.it/it/dataset/modello-digitale-del-terreno-dtm-25m), CC0. Source forest polygons only; the rendered trees are original representative 3D meshes, no surveyed individual tree or source elevation claim. No source road, elevation, graph, trainer or collision changes.

Source-fit area centred E719550/N5159000, EPSG:25832. Land-use Bosco 31500 intersected with BZ forest types Fi5 (ID85877, montane spruce with Alpine clematis) and Fi6 (ID34594, montane carbonate spruce with blue moor grass) within the local 400m-square pilot. The intersection measured 77,842m²; minus both simulated route axes 65m buffers, mapped official footprints +12m and 3m type-edge buffer measured 73,155m². No existing source plant in eligible intersection. Building source SHA256 `d8c27e66b734d7a405e2402d55e76ffc7ca3e3b43090d14c950db224858987c3`; land-use SHA256 `ef16aef4725a82c81b30e3ed67f7776245d823d17560d8dfa074f3387889fc8a`; forest crop `76fcb3dbc987b9769d4a3fde032a5007ec35a231c0ee3bc1ad90f3c64622b971`. Generated asset also records input-fit SHA256. Cached DTM raw is not distributed.

807 deterministic jittered candidate roots (8m nominal lattice, original fit seed20261226, min6.5m separation) satisfied source coverage, >7m existing plant clearance, and actual simulated mesh root slope <=.68. Select 475 using edge-tapered, spatially correlated weighted sampling (seed2465); root placement deliberately sparse/irregular at the crop boundary. Height and radial silhouette, 3 variants, are authored and not surveyed. Runtime rechecks exact origin, route proximity, actual interpolated mesh ground/slope, road/footprint clearance, existing source roots, and sampled canopy perimeter. No source height transferred: official bare DTM is incompatible with current simulated route crown near Colfosco (median forward axis offset -6.06m). Existing source package unchanged; 30 buildings and 361 source plants remain separate. Pooled instances receive the existing engine needles/bark material with existing nearest-tree renderer; far crown bounded at <=300 non-planar triangles/tree and no extra shadow-casting pass.

The pilot is intentionally one bounded south-facing mapped woodland block visible on the Colfosco descent, not a reconstruction of every Dolomite forest. Unit tests require 300–500 accepted roots F/R at 35/75/100, planted y equal actual mesh, min road 65m, source footprint and root separation, exact old source counts, pooled LOD registration/disposal, and bounded geometry.

## Actual browser evidence (candidate runtime)

Normal compositor F/R detail 75 and direct renderer F/R detail 35, 1360x900 browser, 3 consecutive frames per page, golden weather, trainer offline same station/camera as prior architecture pilot. All four pages passed, no page/GL/context error; sampled 120 local lane points each, zero missing/buried and maximum error <3e-13m. Sampled 37 pilot roots per page, zero missing terrain ray, maximum mesh-ray error 4.37e-5m (all four). Existing source foundations, roofs and plants unchanged. All 475 pilot roots project in R Colfosco camera viewport; F camera points away (zero visible; retains baseline composition). R75 crop changed 2,263 pixels with max RGB difference >10 relative to baseline; R35 changed 1,996. No adjacent crop pixels >30 in either detail across all two consecutive frame comparisons. This is stationary evidence, not motion/near-LOD or routewide proof.

Actual full-size screenshots and crops in `vride-colfosco-spruce-pilot-20261226` local proof directory; `reverse75-forest-before-after-crop.png` and `reverse35-forest-before-after-crop.png` compare exact baseline and candidate. Forest makes previously bare far slope visibly more credible, though still visibly bounded, low-contrast with existing haze. More varied natural edge and full terrain/rock/grass materials are still needed; existing direct renderer distant mountain blows white and road berm looks too angular. No claim of professional 9/10 or production readiness.

## Integrated review .26

Exact sealed runtime/scenery package `7ef4fc3` applied on `.25` and coastal HOLD
docs `ddad09e`, preserving all prior Sella architecture and source placements,
Pienza route revision, French tunnel/rim/water/lighting, and Codex main
`93a7fcf`. The sole merge conflict was NOTICE; retained the complete previous
French/water attribution and appended the new CC0 Bolzano notice. Runtime
imports valley v4 and both new spruce modules v1; shell 347, product `.26`.
No terrain, roads, geometry revisions, trainer, Strava or analysis changed.

24/24 targeted tests on integrated tree PASS including the six F/R detail
35/75/100 source-fit calculations: all 475 added roots per context, actual
road minimum98.668m, source footprint/separation, same old 30 buildings/361
source plants, pooled disposal and bounded detail geometry. Existing facade,
cut normals, French sky, water and Pienza itinerary tests pass. TypeScript
noEmit and public build passed, including exact source regeneration of old
30 buildings/361 plants and 5/5 build weather checks. Built seven modified
public files/attribution hash match source. The previously sealed candidate
actual F/R35/75 normal frames and independent visual PASS above remain the
actual visual evidence for this exact scoped runtime. No duplicate browser
run on integrated tree, to leave GPU to priority French white artifact
investigation. No moving near-LOD or whole-landscape quality certification.
