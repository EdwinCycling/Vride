# D902 bridge4 (2309859): partial actual deck and separate channel observations — HOLD

Source-only diagnostic extension to the [five-bridge LiDAR audit](TELEGRAPHE-LIDAR-BRIDGE-GATES.md) and [original north climb](TELEGRAPHE-NORTH-IGN.md). No source or terrain changes, no full deck reconstructed, no public activation. Actual data: independent IGN classified LiDAR-HD COPC crop, exact independently sampled 1m LiDAR-HD MNT, official BDTOPO bridge/hydro feature and 2022 BD ORTHO image (all public Licence Ouverte v2.0; original attribution in earlier documents and exact snapshot hashes in JSON). No OSM-derived geometry used in this bridge audit.

## Bridge extent and partial observation

D902 2309859, original station 5567.471–5580.526m, actual separate mapped `construction_lineaire.153576` nature Pont coincides original IGN road and crosses natural water `troncon_hydrographique.1616746` at source station 5574.554m. Original road is level 1126.9m across this mapped bridge; actual independent classified deck differs.

All 1,146 class17 crop points project to original-source stations 5566.220–5574.297m; median lateral offset 2.018m from original axis, 776 within declared 2.75m half-width. **No class17 point projects past original mapped water crossing**, despite mapped bridge continuing approximately 6m beyond it. Actual 2022 ortho gamma-only view with classified deck mask shows bright visible pavement/rail on first half; rest is shadow-obscured. Point footprint is a partial observed area, not proof of actual complete bridge boundaries.

At ≤1m step, radius 1.5m, seven consecutive measured stations 5568.403–5573.998m each contain at least 61 class17 points, p10–p90 spread ≤0.22m, independent median deck top +1.45 to +1.80m over original road. At 5574.931m only six class17 points; after that zero, despite plentiful class2 near top. Keep only the seven dense class17 measurements as **local visual marker evidence**, no extrapolation/bridge fill and no class2 treated as deck. Original road elevation and terrain stay separate.

Actual independently sampled 1m bare-earth MNT drops under first observed deck interval (at 5571.20m road-to-MNT difference about 2.98m, deck-top-to-MNT 4.61m). At latter half fine MNT is above original source by up to 2.43m. This explains part of the native 8m terrain conflict but does not permit flattening or using the raster as asphalt. MNT terrain difference is not structural clearance.

## Lower crossing and approach evidence remain separate

At original water-axis crossing, source road1126.9m, hydro axis1123.548m (1.5m original source precision; source-only difference 3.35m). Real independent classified observations in the 1.5m radius: class17 24 points median1128.72m, class2 156 points median1128.84m, no lower return certified under deck and no class9 water. At offset +8m along mapped hydro axis, 49 class2 points median1122.66m, about 6.06m below deck-top at crossing but **horizontally displaced**. Never treat this subtraction as clearance; underside, actual under-span ground/water and physical free height remain unverified. Separate station-by-station approach and hydro axis observations with point counts, p10/50/90 and 1m MNT are recorded; no inferred transition ramp, no unsupported volume.

## Next gate

Native source adapter should display this partial measured deck as independent markers only. Need physically verify structure extent, class17 gaps, continuous pavement through shaded second half (and later at-grade 5594m), road-source/XY certainty at approaches, actual free under-deck clearance and source-supported ground. Do not repair by blindly merging road to terrain or raising all class2. No trainer or public route until native F/R actual source contact and deck support gates approved. Bridge5 is a separate unresolved feature, not included in this report.

Replay exact pinned independent public sources locally:

```text
python tools/analyse-telegraphe-bridge4-partial-deck.py <source-folder> docs/route-candidates/telegraphe-north-ign.json docs/route-candidates/telegraphe-north-lidar-bridge-gates.json docs/route-candidates/telegraphe-2309859-partial-deck-review.json
node --test tools/telegraphe-bridge4-partial-deck.test.mjs
```

Raw point, raster and ortho files are intentionally outside Git/Netlify. This compact marker report is not a ride or source replacement.
