# Glandon N source-relative forest corridor visual terrain detail (2026-12-26)

## Reference and scope

Public IGN LiDAR-HD bare-earth 1m WMS source, Lambert-93 bounds
949250 / 6466000 / 950500 / 6467400, source SHA256
`30a498e73422c05bde1cd56811f571c81b5150bbe5f04f0f6a7c5e65f7230f14`,
retrieved 2026-12-25. [Source WMS request](https://data.geopf.fr/wms-r/wms?service=WMS&version=1.3.0&request=GetMap&layers=IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93&styles=&crs=EPSG%3A2154&format=image%2Fx-bil%3Bbits%3D32&bbox=949250%2C6466000%2C950500%2C6467400&width=1250&height=1400).
IGN LiDAR HD / BD TOPO, Licence Ouverte 2.0,
https://www.etalab.gouv.fr/licence-ouverte-open-licence/.
Mapped source road/terrain release remains held in original native route
pipeline. This improvement is only visual high-frequency **relative** shape
inside selected existing virtual terrain cells, not source-height import,
verified source road support, terrain survey equivalence, or native access.

Official 0.5m IGN ORTHO EXPRESS2024 of the same region reviewed (SHA256
`0a19a2b47059e58ccd34136df91808c2b3eebf5494df3ece874d11ca40c9ba4e`):
characteristic gullies, forested hillsides and exposed rock. A read-only local
analytical overlay of accepted cells and actual virtual route axis
`vride-glandon-forest-source-fit-20261226.png` confirms source horizontal fit;
raw aerial reference is not redistributed or used as texture. We deliberately
exclude mapped hydro/structures and active road rather than fabricate measured
support in those regions. Source reference does not justify a claim of exact
current vegetation, entire visible terrain or photographic quality.

The original 1m source raster is sampled on a 5m regular grid (251Ã—281 values)
relative to an **unrecorded** median reference; only decimetre differences
are packed (decoded median exactly 0m), no absolute source altitude or datum. Runtime computes the local
fine residual against the *current* parent cell's source-relative corner
triangle, so no absolute source height is transferred into vRide. New source
packet 203,094 bytes uncompressed. Source URL and source SHA retained.
Offline generator regenerated exact packet SHA256
`04b08495ff36bb592f9f5dac4341ef2d0166befdd077c20577652729b6a85887`.

Source exclusion mask conservatively marks all 14,344 5m tiles intersecting
93 mapped hydrographic surfaces/tronÃ§ons, buildings and construction line/point
features buffered 8m. Source geometry/height is not activated for any of these
objects. A whole actual runtime parent cell is rejected if it intersects any
blocked mask tile or existing road cut index cell or is not wholly within
source bounds. Exact whole-cell to actual P segment distance must be at least
40m and at most 350m. Stronger than checking distant points alone; protects
existing road support, grade and contact. Full route Glandon variants and the
standalone North route are eligible; Croix and other regions absent nearby
active route reject rather than load fictitious scenery.

## Runtime design

- `simulated-glandon-relative-terrain-source.mjs` stores relative shape and
  packed protection bitmask only (public source SHA/URLs/feature counts).
  `tools/build-simulated-glandon-relative-terrain-source.py` reconstructs it
  from existing public authorized snapshots without network calls.
- `planSimulatedGlandonRelativeTerrain` checks exact France local Lambert
  origin/current regular graphics grid and current **actual** rendered road
  P plus cut index. It does not write route points, H, grade, cut, or source
  arrays. Every accepted whole cell uses bounded signed residual Â±4m, smooth
  edge taper to exact delta0 and signed neighbor-gradient cap0.60 m/m (only
  source detail delta, not measured climb grade). Source relative detail is
  locally faded with road distance and at outer visibility range, no broad
  beautification of source data or unmatched terrain.
- Budget by graphics detail: low (0â€“44) 10m target/18 cells/1,800 fine verts;
  mid (45â€“74) 7m/38/6,000; high (75â€“100) 5m/64/16,000. The actual grid
  division is integer, preserving parent cell diagonal and edge interpolation.
  Exact same parent triangle underlying geometry, fine delta at vertices,
  identical fine interpolation offered via `heightAt` for scenery roots.
- Remove the selected parent coarse triangles from base terrain index; no
  overlays or duplicate terrain surfaces. Fine mesh uses matching inherited
  shader attributes and exact parent edge normals, blends toward fine normals
  within 8m, preserves existing material/shadows, and mounts as one merged
  mesh. Parent cell boundaries have zero height delta by construction.
- Generic SIM landscape already calls shared `meshH` for trees/rocks/house
  roots and slope checks; pass fine `heightAt` through that same sampler so
  scenery does not float or sink. Unmodified road support callers use base
  height near road; selected cells are separated by â‰¥40m and cut exclusion.

## Serial integration handoff (isolated module, not yet published)

Use existing single engine. No native/source routes or selector/analysis/Strava
changes. In `ride.html`, declare `let simulatedGlandonRelief=null;` before `meshH`;
add at top of shared sampler:

```js
if(simulatedGlandonRelief){const y=simulatedGlandonRelief.heightAt(x,z);if(y!==null)return y;}
```

After `simulatedCutIndex` and `harbourWaterGrid` definitions, before building
terrain tiles, create plan against actual P:

```js
const glandonTerrainModule=SIM_ROUTE&&real.terrainOriginEPSG2154
 ? await import('./assets/simulated-glandon-relative-terrain.mjs?v=1') : null;
if(glandonTerrainModule)simulatedGlandonRelief=glandonTerrainModule.planSimulatedGlandonRelativeTerrain({
 origin:real.terrainOriginEPSG2154,points:P,ground:baseMeshH,grid:harbourWaterGrid,
 cut:simulatedCutIndex,detail:settings.graphicsDetail});
```

Existing per-cell terrain tile index omission condition must include
`simulatedGlandonRelief?.contains(x,z)`. After base tiles (same place as
coastal/dune fine mount), mount once:

```js
const glandonTerrainMount=simulatedGlandonRelief
 ? glandonTerrainModule.mountSimulatedGlandonRelativeTerrain(THREE,terrain,terrainMat,tGeo,simulatedGlandonRelief):null;
```

Use source credit if plan mounted; cache both queried modules, one synchronized
release bump per AGENTS. Preserve every concurrent update, especially C1 geometry
and other source relief; guard uses actual current P/cut dynamically.

## Pure verification

Eleven focused tests PASS. Actual d75 bilinearâ†’triangle resampled 619-grid
Glandon N F/R and full Marmotte Glandon F/R: 51 eligible/selected whole cells,
9,996 vertices/17,238 triangles, 7,338 changed fine samples, min exact whole-cell
road clearance 42.54m standalone/42.52m full, max signed relative delta Â±4m,
max delta grade .5093. Low d35/d0 budget 18/1,458 vertices/2,304 triangles,
min clearance 57.64/70.51m; d100 capped64/10,816 vertices/18,432 triangles.
Wrong origin/no cut guard and distant Croix/coast routes reject. Source route,
source/base active H and cut cells unchanged. All edge delta0, inherited seam
normals, actual Three visual terrain ray matches exact shared fine sampler <3mm
in representative cell interiors. No browser proof claimed from pure tests.

Offline browser harness captures actual standard compositor A/B contexts, not
separate product versions: Glandon N F15994.84m / R2914.75m source-selected
viewpoints, original/candidate scenery grounded separately, road contact,
fine/no-coarse-overlap, seam Â±.05m and actual InstancedMesh flora root sampler.
Final actual evidence recorded separately after coordinated GPU slot.

## Final actual standard-compositor verification: PASS, isolated .22

Four actual local normal-render pages (Glandon North F/R baseline and
candidate, graphics75) exit0. Separate browser contexts ensure baseline flora
roots on original ground and candidate flora roots on the shared refined
sampler. All external connections, account/API/trainer/ride writes blocked.
Current .22 ordinary `rideRenderGuard.render` pipeline used, not direct-screen
bypass. Exact same camera position/quaternion per A/B. Route F length19934.37m
ascent1480.3m grade+2.90339%, R length19934.37m ascent39.2m grade−1.524999%,
identical between respective baseline/candidate frames.

- 51 whole source-eligible cells in each direction, 9,996 verts /17,238
  triangles one merged mesh, 7,338 changed fine samples, exact same
  ±4m signed range and max delta slope .50928, minimum whole-cell distance
  to actual road42.54177m. All accepted source mask/cut/road guards unchanged.
- 108/108 actual wheel contact rays (27 per each of four frames), zero
  missing or buried, max error2.274e-13m. No road or source profile changes.
- 52/52 actual interior fine and terrain ray hits (26 each direction), zero
  underlying duplicate coarse terrain hit; max actual shared sampler height
  discrepancy .1026mm. 312/312 actual seam rays (156 each direction; exact
  source cell edges and both sides ±.05m), zero missing, max discrepancy
  .1945mm. No terrain overlay, road penetration or visible new seam.
- 10 actual existing representative scenic InstancedMesh roots inside mounted
  source cells (one F, nine R), all match shared refined `meshH` with existing
  .10m root embed. Max actual root discrepancy .0446mm, actual fine terrain ray
  discrepancy .0581mm, no missing root ground. This validates sampler alignment,
  not measured individual vegetation accuracy or overall forest density.
- Zero JS/WebGL errors. Direct test PNG/JSON retained at
  `vride-glandon-relative-terrain-proof-20261226`, A/B comparison sheets
  `forward-terrain-comparison-small.jpg` and `reverse-terrain-comparison-small.jpg`.
  Actual source horizontal alignment analytical overlay
  `vride-glandon-forest-source-fit-20261226.png` (local only).

Independent visual review: actual cockpit visual change is extremely modest,
plausible softer source-relative variations in hillsides with no visible new
seams, not a reconstruction of actual rocky gullies/forest. Major angular
hill silhouettes, coarse cut banks, sparse toy-like conifers and repetitive
road texture remain. Both original baseline and candidate exhibit a very
conspicuous white square/bloom hotspot near lane center ahead; it is a
pre-existing renderer/scene issue, not this source relief, and deserves
separate P0 diagnosis. Independent approval limited to bounded source-backed
relative relief stability given objective tests, explicitly no photoreal,
whole-route 9 or measured canonical crown/trainer-grade claim. The native
Glandon source crown and road support release remain HOLD.

This isolated candidate contains source packet, relative terrain module, pure
and actual offline QA, doc and attribution only. No `ride.html`, version,
cache, main, shared checkout or deploy update. Serial integration must retain
other builder changes and re-check actual current P/cut after C1 modifications.

## Integrated review .28

Exact sealed source/module `2db3798` applied on `.27` `3f9f777`. The one merge
conflict was NOTICE: retained prior Bolzano spruce and all French/water source
credits and appended the IGN relative-landform attribution. Runtime follows
the tested serial handoff above: a French SIM-only plan using actual P,
current cut index/grid and base triangle sampler; shared `meshH` returns the
same bounded fine shape, selected original cells are omitted, and one merged
refined mesh is mounted. Source credit shown only when mounted; new geometry
released on non-persisted page hide. Exact source/origin, cut, road, mask and
budget guards remain inside the untouched sealed module. No source absolute
elevation, terrain profile, grade, road/support/cut geometry, tracker or
native ride activation. The `.27` hemisphere-safe normal guard, `.26` spruce,
Pienza revision and all other source/analysis/Strava work are retained.
Product .28/cache349, both new module URLs v1.

36/36 integrated targeted checks PASS including 12 source-relative terrain
checks (actual detailed F/R standalone and Marmotte; low/high budget,
wrong-origin/route rejection; exact mesh/root sampler and new integrated
mount/credit/cleanup/cache guard). TypeScript noEmit and public build passed,
including exact old source regeneration, route gates and 5/5 build weather
checks. All six modified output public module/NOTICE/HTML/cache/version files
hash match source. Current main readback `93a7fcf`. Actual A/B harness updated
so integrated candidate uses production mount once and baseline only disables
its exact module; both generated script syntax checks pass. Previous isolated
four-page normal-compositor visual and ray proof remains the actual evidence
for these exact bounded source changes. No duplicate browser test on
integrated tree, to preserve GPU slot for other active work. Physical route
source crown correction remains HOLD; no claim that this relative detail
reconstructs actual elevation, full terrain, every corner or quality 9/10.
