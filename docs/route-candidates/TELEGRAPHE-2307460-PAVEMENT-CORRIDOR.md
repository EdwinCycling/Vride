# Bridge 2307460 — orthophoto-corroborated pavement observations (HOLD)

Independent public-source review only. The previous [source route](TELEGRAPHE-NORTH-IGN.md), [classified bridge audit](TELEGRAPHE-LIDAR-BRIDGE-GATES.md) and [deck-only comparison](TELEGRAPHE-2307460-OBSERVED-DECK-CANDIDATE.md) remain unchanged. No road edits, corrected ride mesh, runtime grade, smoothing, public activation or deployment. This expands the measured comparison from the 21m mapped bridge to a contiguous observed 100m pavement corridor (station 340–440m).

**Actual source:** IGN [BD ORTHO](https://www.data.gouv.fr/datasets/bd-ortho-r) 20cm product, requested 0.2m WMS `ORTHOIMAGERY.ORTHOPHOTOS` image in EPSG:2154. Official catalogue states MNT rectification and Open Licence 2.0; this WMS request does not separately identify original acquisition date. Independently fetched small extended, original-coordinate public LiDAR-HD COPC crop (classified deck and ground; 198,301 points) from the official [IGN point-cloud product](https://www.data.gouv.fr/datasets/nuages-de-points-lidar-hd), Lambert-93/IGN69. Exact retrieval URLs, bounds and raw fingerprints in `telegraphe-2307460-pavement-corridor.json`. Attribution: IGN — BD ORTHO and LiDAR HD, retrieved 25 December 2026 UTC, derived mask/surface observations, [Licence Ouverte v2.0](https://github.com/etalab/Licence-Ouverte/blob/master/LO.md). No OSM, private QA or Strava input.

Actual orthophoto with georegistered original D902 axis was inspected. The bridge and both approach pavements are visibly contiguous. A conservative interior polygon, approximately three metres wide, was manually digitised on the 2x ortho display, retaining exact EPSG:2154 mask coordinates in the JSON. It is not a surveyed footprint or inferred full road width. Source path passes within pavement, with some vehicles/shadow; only class2/class17 points inside this mask are used and independently corroborated in XY, not proof of exact asphalt height. No class11 road surface points exist in this crop. At worst at-grade station 5594m the ortho pavement is hidden by shade/vegetation; there is **no** independent pavement corroboration and it remains on hold, without proposed Z.

## Measured profile result

* 51 stations, 2m apart, all ≥40 relevant classified points within 1.5m of original-road centre and inside reviewed pavement polygon. Maximum p10–p90 spread 0.144m; chosen class17 if ≥20 (deck), otherwise class2 if ≥20 (ortho-corroborated ground in pavement). Both classes each have ≥20 points at 2 transition stations, their medians agree within 0.05m. No points are invented or class2 used outside the reviewed mask.
* Three small lateral samples at −0.75/0/+0.75m (radius 0.55m), 46/51 stations with ≥5 observations in all three; maximum median range on sufficiently supported lateral samples 0.055m. The missing lateral counts remain explicit, no fill. This supports a locally consistent surface, with orthophoto XY uncertainty and different aerial capture dates still relevant.
* Adjacent observed profile slope 2.5–6.0%; 10m observed grade range 2.8–4.2%, with no fabricated ramp, no interpolation, no abrupt ~2m spike between deck and approaches. This is measured-surface diagnostic grade, not physical trainer input or a route-wide 100m slope certification.
* Observed −0.330m and −0.405m relative to original road at 340 and 440m. The extended measurement reduces the original 2m seam to residual endpoint differences within original 1.5m vertical source precision. These are still nonzero: a direct stitch is not accepted. The explicit `joinGate` remains HOLD. No candidate correction outside this observed span, no class2 terrain-to-asphalt substitution and no synthetic transition blend.

Next: visually validate real road-surface and XY alignment across source endpoints, obtain a compatible continuous road profile with elevation uncertainty and no artificial steep transition, then native supported bridge geometry/contact and lower clearance in both directions. Keep original elevation source immutable; only separate reviewed derived profile may later be used. Do not claim physical grade or full Télégraphe rideable.

## Reproduction

The raw images and point crop stay local, not in Git or Netlify; the compact derived data and pinned snapshot URLs/hashes are in the JSON. Offline Python uses existing NumPy/Shapely research tooling only, not a production dependency. A changed snapshot requires deliberate review.

```text
python tools/analyse-telegraphe-pavement-corridor.py <source-folder> docs/route-candidates/telegraphe-north-ign.json docs/route-candidates/telegraphe-2307460-pavement-corridor.json
node --test tools/telegraphe-pavement-corridor.test.mjs
```
