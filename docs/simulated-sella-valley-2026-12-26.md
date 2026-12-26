# Sella protected village and vegetation preparation — 26 Dec 2026

Integrated into the shared SIM ride engine in review version 1.20261226.13
on top of France .12 (788e973). No route geometry, ride profile, production
release, source road-support gate, selector, Strava or analysis changes.

## Proven source and locations

The existing public visual-only Sellaronda packages are held source previews:
`assets/beta-route-packages/sellaronda/bz-east-detail.json` (502 source buildings,
2,537 source-class plants); `bz-west-detail.json` (83 buildings, 4,284 plants).
The exact package hashes, LandUse and building source hashes, and the OSM offer
hash are embedded in `assets/simulated-sella-valley-source.mjs`. Attribution:

- Provincia Autonoma di Bolzano, [INSPIRE Buildings](https://data.civis.bz.it/dataset/inspire-edifici-buildings), CC0. Authored wall and roof geometry follows official source footprints, not a current facade/roof survey.
- Provincia Autonoma di Bolzano, [Carta dell'uso del suolo 1:10,000](https://data.civis.bz.it/dataset/carta-delluso-del-suolo-1-10-000), CC0. Source classes constrain representative vegetation placement; no individual surveyed tree/height claim.
- [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, exact named public offer node IDs/lat-lon. Coordinates projected to EPSG:25832 with pyproj 3.7.2 (always_xy), rounded to mm; see `assets/beta-route-packages/sellaronda/ATTRIBUTION.md`.

| Anchor | OSM node | East / north | Runtime full F / R km | Axis clearance F/R m |
|---|---:|---|---|---|
| Gardena | 1623822124 | 715291.547 / 5158971.074 | 9.101 / 42.365 | .51 / .55 |
| Sella | 272338771 | 712306.525 / 5154220.926 | 20.199 / 31.267 | .06 / .05 |
| Pordoi | 3564946399 | 715829.759 / 5152062.946 | 32.197 / 19.268 | .10 / .27 |
| Campolongo | 245803472 | 720341.393 / 5155152.268 | 45.483 / 6.039 | .62 / .91 |
| Colfosco | 287629655 | 718834.358 / 5159606.211 | 1.947 / 49.518 | 145.62 / 145.70 |
| Corvara | 525843348 | 720324.640 / 5159125.190 | 51.208 / .314 | 40.02 / 40.01 |
| Arabba | 304300272 | 720541.056 / 5153303.418 | 41.363 / 10.104 | 7.03 / 7.07 |

Sella/Campolongo/Arabba do not have safe village building context from these
specific BZ windows. Pordoi already has its separately proven source station.
Canazei and Selva town centres lie 1.4 and 2.2 km from this route: do not claim
these town centres are ridden. The BZ visual source covers 20.24 km only;
additional source terrain is not automatically a road. Snow on SIM already uses
2350–2750 m terrain-weighted shader; these four pass road peaks are mostly below
its snowline. BZ terrain background and distant mountain-shape improvements
remain follow-up work; no direct raw source height blending is performed here.

## Preparation and gate

`node tools/build-simulated-sella-valley.mjs --check` deterministically rebuilds
and compares the compact generated source. It validates packet SHA256, exact
visual-only flags and held source origin, then groups wall+roof triangles by
shared centimetre-quantized original horizontal vertices (295 east and 74 west
paired groups, not a count of individual footprint records). Centroid/geometry
screening leaves a bounded first set selected in the three 600 m anchor windows:
30 groups, 10 each, 28 residential + 1 industrial + 1 agricultural; 361
representative source-class vegetation points (Gardena 180, Colfosco 140,
Corvara 41). Size ~288 kB. Original wall/roof x/z retained exactly, absolute
source altitude stripped; only relative geometry, source indices/class,
architecture use and attributed public origin retained. No raw LiDAR downloaded.

The runtime planner `planSimulatedSellaValley({origin, nearest, ground,
clearance, detail})` re-evaluates for the actual virtual course. For each
building's whole AABB sampled on <=1.5m grid, minimum distance guaranteed
>=35m (36.1m sample requirement), protects the maximum existing embankment
reach 32.65m. Terrain spread <=3.5m, height <=25m, foundation <=3.5m. Original
relative geometry rises from actual virtual rendered ground; no artificial flat terrain pad or AABB slab is created; the bottom source wall
edges are subdivided <=.8m with grounded stone skirts; no road-level change.
Plants are screened >=35m from nearest axis and <=300m, finite slope <=.68,
rooted on rendered terrain, clearance checks at centre/perimeter, then exclude
building rectangles. Source dedupe and selected building boxes do not overlap.

`mountSimulatedSellaValley(THREE, scene, plan, {document,nearTreeLOD})` uses
existing engine's pooled near-tree layer through `addEntry`/`removeOwner` for
all conifers. Mid-distance geometry is actual 3D irregular conifer volume (no
flat cards), plus trunk, dwarf pines and scree, with chunk visibility at 800 or
1100m depending detail. Existing shared near-LOD policy may not select many
source trees below detail100 because protective tree roots are >=35m off axis;
this is intentional, do not move source plants nearer to force a LOD. Generic-scene exclusions use 32m spatial buckets and exact footprint/circle predicates, verified against the brute-force result in the sixth test. Texture
facade and roof appearance is representative authored Alpine plaster/shutters,
wood/stone, not individual surveyed façades. Each source position unchanged.

## Integrated runtime and verification

- Exact Sellaronda terrain origin gates source planning; unrelated routes do
  not mount these assets. `ride.html` uses the real terrain mesh height, nearest
  road index, road-cut clearance and graphics detail. Generic landscape
  candidates exclude the selected footprint and plant roots. Scene update and
  pagehide disposal use the existing lifecycle; the QA hook is test-trainer only.
- `assets/simulated-sella-conifer.mjs` provides an irregular colored 3D spruce:
  rooted trunk, sloping boughs, different geometry at detail35 and detail75.
  The optional replacement in generic scenery is explicitly limited to Sella;
  all other regions retain their previous geometry. The source group registers
  349 conifers with the shared near-tree pool rather than adding a second pool.
  Six representative facade variants (plaster/shutters, wood, stone) and three
  roof palettes are selected deterministically; source horizontal shape stays
  unchanged. Foundations follow actual wall edges and use masonry finish.
- Source generated deterministically, NOTICE attribution appended, source
  modules and generic scenery import cached in SW cache334. The guarded
  Netlify build checks the generated compact subset before packaging.
- Pure tests cover both directions and all details 35/75/100, all 30 groups
  and 361 plant points; no route-array modification, non-overlapping footprint
  boxes, valid ground contacts, spatial index matches brute-force exclusions,
  partials mount naturally nearby source windows, genuine Three.js roof rays,
  existing pooled-LOD cleanup and geometry budgets. `node tools/build-simulated-sella-valley.mjs --check`.
- Browser harness: `python tools/simulated-sella-valley-browser.py --out <QA folder> --detail 75`.
  Compare exact camera via `--baseline --source-commit 788e973 --stations <QA folder>/stations.json`.
  At details35 and 75 actual Chrome saddle views for three zones x two directions give
  738 road rays, 1,264 foundation rays, 342 plant rays and 60 roof rays per detail, zero
  missing meshes/hits and no JS/WebGL errors. Closest sample foundation to
  road: 37.067 m; closest planted root: 35.262 m; worst skirt: 3.468 m at detail35, 3.434 m at detail75. Actual
  grounds/roots agree within 0.0001 m. All geometry unchanged: F 51.550 km /
  1764.4 hm, R 51.466 km / 1762.4 hm. At these exact viewpoints the existing
  near-tree policy did not activate entries (roots are outside protected road).
  Six final visible building-centre counts: F 3/5/4, R 3/6/5.
- Actual same-station baseline .12 and final .13 screenshots at detail75 show
  formerly sparse slopes with the new villages and irregular live foliage.
  Final submitted triangle range 106,565-340,692 at detail35 and 145,591-644,807 at detail75 vs baseline 89,440-258,051;
  software-render QA is not a hardware performance or frame-rate certification.
  Perf and silhouette need further refinement if actual ride reports stutter.
  Broad road cut/berm polygon edges, coarse mountain DEM still limits photorealism; not a 9/10 graphical sign-off. The BZ source only
  covers these northern windows. Arabba and the southern passes retain previous
  scenery instead of invented source structures. No trainer or survey certification.
  Follow-up .13 normal animation/composer at detail75 Colfosco F/R showed
  mat-grey snow, not clipped white: the earlier direct-render screenshot was
  a diagnostic artefact. Existing compositor glow/stippling on pavement was
  identical in .12 and .13, separate from source scenery. Detail35 genuinely
  uses direct rendering; France-only .14 fog repair does not alter Sella.
