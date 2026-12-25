# Bridge 2307460: observed source-compatible joins, local visual review only

Two further actual public IGN ortho and classified LiDAR-HD patches were acquired at each end of the previous [100m corroborated pavement corridor](TELEGRAPHE-2307460-PAVEMENT-CORRIDOR.md). This is an independently measured overlay candidate, not an edit of the [BD TOPO source road](TELEGRAPHE-NORTH-IGN.md), trainer profile or public route. Original source and all five bridge/terrain gates remain intact.

## Evidence and result

* Actual 20cm BD ORTHO approach imagery shows clear paved lanes around the original D902 axis. Two manually digitised conservative interior-mask polygons are recorded in EPSG:2154; parked vehicles, shadows and true physical width remain uncertain. Independent classified LiDAR point cloud crops contain 246,114 (pre) and 179,406 (post) points. Only class2 within visible interior pavement masks and 1.5m of the original axis was used on extensions; central segment retains already screened class17/2 observations. The two independent overlapping crops agree at station 340m (0.000m) and 440m (0.015m). No fill.
* The resulting **190m measured comparison**, 272–462m on original road stationing, contains 96 points spaced 2m. Every sample ≥40 selected classified points; max p10–p90 spread 0.256m. 91/96 have at least five observations in each of three lateral bins, max reliable median lateral span 0.125m. Observed adjacent slope 2.5–11.5%, 10m-window 2.8–10.3%. No artificial ramps or invented grade. At original source post-bridge hairpin station 458m the 4m source grade is 30.8% but independent observed 3.5%; the discrepancy is source evidence, not silently eliminated.

| Join | Measured minus original Z | Original vs measured 4m grade | Original vs measured 8m grade |
|---|---:|---:|---:|
| 272m | −0.101m | 9.13% / 8.88% | 10.97% / 9.81% |
| 462m | +0.008m | 2.64% / 3.00% | 3.95% / 3.25% |

Both endpoints meet explicit review-only tolerance ≤0.15m height and ≤1.5 percentage point local slope difference; original declared source Z precision is 1.5m. This is a material reduction from the bridge-only 2m difference and 100m overlay ~0.35–0.40m boundary residual. **Not exact mathematical or physical contact joins.** The independent measured overlay is eligible for local visual review only. The gate remains HOLD for native bridge support, terrain clearance, exact contact and trainer/route publication; no arbitrary blend of measurements into original heights. No unsupported extension to other bridges or 5594m.

## Source and replay

IGN [BD ORTHO 20cm](https://www.data.gouv.fr/datasets/bd-ortho-r) and [LiDAR HD classified points](https://www.data.gouv.fr/datasets/nuages-de-points-lidar-hd), [Licence Ouverte v2.0](https://github.com/etalab/Licence-Ouverte/blob/master/LO.md), retrieved 25 December 2026 UTC. Source URLs, dates, crop bounds and hashes in the JSON; original raw crops remain outside Git/Netlify. This uses independent public IGN only, no OSM, Strava or private QA geometry. Exact snapshot replay with offline NumPy/Shapely tooling:

```text
python tools/analyse-telegraphe-compatible-join.py <source-folder> docs/route-candidates/telegraphe-north-ign.json docs/route-candidates/telegraphe-2307460-pavement-corridor.json docs/route-candidates/telegraphe-2307460-compatible-joins.json
node --test tools/telegraphe-compatible-join.test.mjs
```
