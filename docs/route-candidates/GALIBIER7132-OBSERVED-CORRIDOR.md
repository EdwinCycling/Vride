# Galibier northern source seam 7132.618m (HOLD)

Independent actual public IGN source only, retrieved 25 December 2026 UTC: [BD TOPO](https://www.data.gouv.fr/datasets/bd-topo-r), [LiDAR-HD classified points](https://www.data.gouv.fr/datasets/nuages-de-points-lidar-hd), [fine MNT](https://www.data.gouv.fr/datasets/mnt-lidar-hd), [BD ORTHO](https://www.data.gouv.fr/datasets/bd-ortho-r), [Ortho-Express](https://www.data.gouv.fr/datasets/ortho-express), [Licence Ouverte v2.0](https://github.com/etalab/Licence-Ouverte/blob/master/LO.md). Exact snapshot/source links and hashes in JSON; raw imagery and COPC outside Git. Classified tile 0968-6456 (IGN69, Lambert-93) acquisition Aug–Sept 2021, edition 28 Apr 2026. 547,672 cropped returns; 5,722 class17. Fine MNT 105x130 requested 1m raster, all 13,650 finite pixels; not road-deck height.

## Findings

The original exact shared XY at 7132.618m between road edges 2310340 and 15871489 has two source values, 1544.1 and 1548.5m, both photogrammetry. The 4.4m instant upward jump is retained and cannot be interpolated. Independent fine MNT measures 1550.3115m at that XY; independent class2 has 68 points within 0.8m, median 1550.25m and central spread 0.056m. Both original values are too low against that observed top (−6.15 and −1.75m). 2024 true-ortho clearly places that source XY on the paved road just beyond the bridge and pedestrian crossing. No claim class2 alone is asphalt.

50 stations from 7080 to 7178m have observations every 2m. Radius 0.8m; minimum 40 points, central p90–p10 spread <=0.14m. Observed adjacent-station grade 2–6%, increasing throughout. Class17 top-of-bridge at 7112–7124m rises 1549.58 to 1549.99m. Approach class2 7110m=1549.49m and exit class2 7126m=1550.04m. Independent official road bridge `construction_lineaire.118418` exactly matches raised source edge `2310324`, and distinct nearby pedestrian bridge is `895788`. At 7114m just one low class2 return near 1543.21m, insufficient underdeck-return coverage. Fine ground and observed upper deck separate; no asserted structure clearance. The original source is below observed top by several metres even well outside the seam, so cannot simply tie to original endpoints or create ramps.

HOLD for exact measured interval joins, separate structure support/clearance, other original Z seams, other bridges and native route QA. This is measured proposed top-of-road evidence only, not a rider path. No source modifications, trainer eligible, public catalog or deploy. Reproduce (NumPy needed):

```text
python tools/build-galibier7132-observed-corridor.py <galibier-public-sources> docs/route-candidates/galibier-north-ign-topology.json docs/route-candidates/galibier7132-observed-corridor.json
node --test tools/galibier7132-observed-corridor.test.mjs
```
