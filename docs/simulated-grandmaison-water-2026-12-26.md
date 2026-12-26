# Grand-Maison reservoir, virtual Marmotte scenery (2026-12-26)

## Reference and scope

The public IGN BD TOPO mapped **Lac de Grand-Maison**, feature
`surface_hydrographique.937048`, stable ID `SURF_EAU0000002202744238`,
modified 2025-12-04, is a permanent mapped reservoir. Source:
[IGN BD TOPO WFS Lambert-93 public feature collection](https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3%3Asurface_hydrographique&BBOX=938000%2C6452500%2C950000%2C6466000%2CEPSG%3A2154&OUTPUTFORMAT=application%2Fjson&SRSNAME=EPSG%3A2154&COUNT=1000),
IGN, Licence Ouverte 2.0 (https://www.etalab.gouv.fr/licence-ouverte-open-licence/).
The 1,223 exterior vertices define 1,866,201.369 m², source acquisition
photogrammetry, horizontal accuracy 2.5 m. No source Z is used or retained.
The captured official IGN ORTHO EXPRESS2024 WMS 2 m reference (EPSG2154,
944450/6460000/947450/6463600, SHA-256
`e9a6e31f5477085aaca5883bca4838c8ccf6a4dec3a8d5348400efdc6b51b0f7`)
was reviewed for landscape character: dark blue-green reservoir, exposed narrow
shoreline, road along the western hillside. It is not redistributed.
[Public tourism route description](https://www.auvergnerhonealpes-tourisme.com/fiches/circuit-glandon-croix-de-fer/)
corroborates Grand-Maison on the Glandon/Croix-de-Fer circuit.

The native/source previews remain held; no route, terrain elevation, measured
grade, road contact, access, physical trainer setting or world graph is altered.
The public source WFS XY is clipped against the existing **virtual** France terrain
plateau at 1688.02 (engine units, not an actual altitude or measured water level).
Below that value, the original coarse DEM is flat enough to use as an intact floor.
The representative opaque lake water is at *virtual* y=1688.045, only 0.025–0.050 m above
original terrain, with a matching grounded skirt and depth offset; no new
water depth or hydrology claim. Higher source-covered terrain is retained dry
rather than creating unrealistic vertical banks or floating water. Result:
1,495,674.177 m² (~80.15% source extent), 1,258 triangles after removing three
zero-area mm-rounded triangles. The full source polygon is preserved as XY-only
reference; the derived data stores virtual shore ground only.

`Lac du Verney` intentionally remains held. Source polygon intersects ~581.6 m of
actual virtual route axis and ~7,156 m² road-cut area; a verified bridge/dam and
separate terrain treatment would be necessary. No overlay across existing road.

## Runtime and source reproducibility

- `tools/build-simulated-grandmaison-water-source.py` reconstructs compact
  geometry (Shapely 2.2 + NumPy) from the authorized public normalized WFS
  snapshot and `assets/simulated-routes/france.json`. The source and decoded
  terrain SHA256 are embedded in `assets/simulated-grandmaison-water-source.mjs`.
- `planSimulatedGrandMaisonWater` checks exact local Lambert origin and regular
  grid; requires actual ride axis within 150m of derived shoreline; checks actual
  virtual floor at vertices + centroids; checks grounded shoreline ties;
  rejects every candidate water triangle within 5m of any indexed road cut.
  The module never mutates terrain, source route, cut index, elevations or profile.
- Every source-derived polygon is inside the public mapped area apart from sub-mm
  rounding. The derived shoreline is ~89.54m from the nearest actual route axis
  in four complete Marmotte variants (the full source polygon is 23.8m away,
  but the higher source bank was rejected). All nearby actual cut candidates
  in the runtime test are over 95.31m away; this is a measured checked-candidate
  value, not a claim of whole-route clearance. Exhaustive spatial grid guard
  guarantees minimum 5m and no water/cut overlap.
- New source module plus renderer module use existing shared visual water shader
  (no ocean motion, water offset or ocean surf), no new runtime API or dependencies.
  Existing scenery clearance excludes rendered lake within bounded margin.
  The source packet is about 125KB before compression and mounted only when guard succeeds.
- Native routes and other SIM regions remain unchanged. `sim-glandon-north-forward`
  is not close enough to lake and correctly rejects mounting.

## Integration handoff (isolated module, subsequently integrated in .21)

After `simulatedCutIndex` and `harbourWaterGrid` definitions (before terrain or
scenery mount), create the guarded visual plan using exact existing baseMeshH:

```js
const grandMaisonWaterModule=SIM_ROUTE&&real.terrainOriginEPSG2154
 ? await import('./assets/simulated-grandmaison-water.mjs?v=1') : null;
const grandMaisonWaterPlan=grandMaisonWaterModule?.planSimulatedGrandMaisonWater({
 origin:real.terrainOriginEPSG2154,nearest:simulatedRoadIndex.nearest,
 ground:baseMeshH,grid:harbourWaterGrid,cut:simulatedCutIndex});
```

In existing SIM `outsideCut`, add `if(grandMaisonWaterPlan?.excludes(x,z,
Math.min(8,Math.max(3.5,padding))))return false;`.
At existing harbour visual-water creation after `uTime`, mount:

```js
const grandMaisonWater=grandMaisonWaterPlan
 ? grandMaisonWaterModule.mountSimulatedGrandMaisonWater(THREE,scene,grandMaisonWaterPlan,
 {patchWater:shader=>patchCoastalWater(shader,{time:uTime,sky:{value:hazeCol},
 sunDir:{value:sunDir},sunAmount:uSunAmt,detail:uSeaDetail})}) : null;
```

Cache both queried modules, bump version once, preserve all concurrent route fixes;
append source credit to existing ride attribution. Source and renderer do not
require shared ride component changes until this serial integration.

## Verification

Nine focused pure tests pass across both directions of both full Marmotte variants,
wrong origin/wrong terrain/missing route/overlapping road cut rejected, source
route/terrain/cut index byte-for-byte unchanged. Additional actual runtime grid fixture tests pass at 619, 553 and 495 cells (bilinear source resampling followed by exact rendered triangle interpolation). The detailed source grid is not synonymous with the resampled graphics grid. For lower detail, the source-clipped footprint is split further per actual graphics-grid triangle and clipped to the safe 1687.995–1688.02 virtual floor band; no new source footprint is introduced. The 553/495 fixtures retain 1.225/1.238 km². Runtime browser proof script
serves instrumented HTML without editing production file and blocks all nonlocal
network/account/API requests. It captures the actual compositor output at chosen
stations with water temporarily hidden and visible, keeping scenery exclusions
constant to isolate water effect. Final visual/ray evidence is recorded separately.

Actual standard-compositor detail 75 proof, all four complete Marmotte variants
(F/R Glandon and Croix), exit 0:

- Actual active graphics mesh 619 x 619 (63.97415185783522m) retains
  1,221,996.742 m² (65.48% of full mapped reservoir) / 6,018 triangles each.
  Terrain source and physical road remain intact.
- 108/108 wheel-contact rays at water frames, 216 including dry-reference
  frames; zero missing or buried, no water on pavement, max contact error
  2.274e-13m. No route length, ascent or grade changed between same-camera frames.
- 1,048/1,048 sampled water surfaces **and** underlying mesh hits (262 per
  route). Actual water/floor gap 25.84–45.04mm, max water elevation error .044mm.
  71 forward / 77 reverse sampled lake centroids are visible from normal camera
  against terrain per full route variant; no JS or shader errors.
- Exact test stations: Glandon F31589.435905m/R142701.666583m;
  Croix F31588.952921m/R145132.394314m. The two variants share the visual region.
- PNG and JSON evidence local `vride-grandmaison-proof-final-20261226`,
  `first-comparison-small.jpg` and `reverse-comparison-small.jpg` non-product
  comparison sheets. Dry-reference hides only the mounted water; scenic exclusion
  remains constant. Documentation distinguishes this from the original pre-change
  product appearance.
- Visual result: source-aligned water clearly occupies the side of the valley
  where old frame showed continuous land, right F and left R. It remains a narrow
  part of the rider view because the conservative coarse terrain retains shoreline
  banks, and standard compositor/shared sky reflection makes water pale gray-blue.
  Darker lake-specific material and finer sourced bank terrain are recommended
  separately; these verified geometry changes do not claim Rouvy-level fidelity.

The preceding screenshots verify the isolated candidate relative to .15.

## Serial integration on review version 1.20261226.21

Exact isolated source and renderer modules from `02ea6415` are integrated on
`.20` (`230d6ed`). The French-only SIM runtime guard, grounded scenery exclusion,
source attribution, pagehide disposal, both versioned module cache URLs and shell
cache `342` are linked. The recent Cuines route correction, rail clearance,
source tunnel guard, cut-rim and normal fixes, Sella, route picker, Strava,
analysis and native beta gates remain untouched. Rebuilding the source packet
offline against the unchanged .20 French terrain produces identical SHA-256
`230390b3d5999b8665ac50c551ee80bdec910186b1a7597025557b6dadd0c2f2`.
The guarded public build ships both exact module hashes. TypeScript, 10 targeted
unit/source/guard tests, and five build weather/atmosphere checks pass.
The actual production-mount browser harness no longer injects the runtime
mount; it only adds normal compositor capture/probes. Glandon R uses the same
physical lake viewpoint with a -288.06m chainage adjustment after .20.

Integrated browser verification completed successfully (exit 0; actual normal
compositor detail75, eight dry-reference/water frames at four full route IDs,
no JavaScript or shader errors). The camera, route length, ascent and grade
remain identical within each dry/water pair. 216/216 wheel-contact rays have
zero miss, burial or lake overlap; maximum contact error 2.274e-13m. 1,048/1,048
sampled water and underlying terrain hits have ground separation 25.84–45.04mm
and elevation error 0.044mm maximum. The actual grid retains 1,221,996.742m²
/ 6,018 triangles for all routes; visible sampled centroids 71/78 Glandon F/R
and 71/77 Croix F/R. Evidence: local `vride-grandmaison21-smoke-20261226`,
`sim-{marmotte-glandon,reverse-marmotte-glandon,marmotte-croix,reverse-marmotte-croix}-{dry-reference,water}.{png,json}`.
The ordinary saddle views remain far below the target quality: pale flat lake
color, low-detail angular mountain slopes, empty roadside, and strong existing
road texture/glints. Lake material improvement is separately held for genuine
normal-frame verification; no claim that the scenery or route is complete.
