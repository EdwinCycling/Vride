# Col du Télégraphe north: classified LiDAR and bridge source audit (HOLD)

Review-only evidence, separate from the independently sourced D902 road candidate. No route geometry, road Z, trainer, visual support mesh, route activation or public build was changed. Raw point crops are not shipped. The [source route and attribution](TELEGRAPHE-NORTH-IGN.md) remain unchanged.

## Independent evidence and method

* Official [IGN LiDAR HD classified point clouds](https://www.data.gouv.fr/datasets/nuages-de-points-lidar-hd), Licence Ouverte / Open Licence 2.0. [IGN class definitions](https://geoservices.ign.fr/sites/default/files/2023-10/DC_LiDAR_HD_1-0_PTS.pdf) distinguish bridge deck **class 17** from ground **class 2**. Metadata index `IGNF_LIDAR-HD_METADONNEE:metadata` returned 13 complete tile records. Exact COPC URLs, tile edition/acquisition dates (Lambert-93 / IGN69), bounds and independent source timestamps/hashes are in the JSON. Bounded XY COPC Range reads (HTTP 206, two threads) sampled only small bridge crops at default full detail; entire 300+ MB tiles were not downloaded. Five raw extracted NumPy point snapshots are local-only; all SHA-256 fingerprints are pinned.
* IGN [BD TOPO 3.5](https://www.data.gouv.fr/datasets/bd-topo-r), same Open Licence 2.0, was separately queried for `construction_lineaire`, `troncon_hydrographique`, `toponymie`, `equipement_de_transport`; WFS response URLs, timestamps, hashes and feature counts are recorded. The [Licence Ouverte text](https://github.com/etalab/Licence-Ouverte/blob/master/LO.md) applies. No OSM, Strava, private QA or proprietary route trace used. Attribution: IGN — BD TOPO and classified LiDAR HD; acquired 25 Dec 2026 UTC, point acquisitions retained per tile; derived source diagnostics only.
* At every ≤2m original-road station, compute class 17 and class 2 point counts and independent p10/median/p90 altitude within 1.5m horizontal radius of original center. Report original road-Z separately. For approaches, sample original centerline at 2m spacing for 8m outside the mapped bridge. Missing class remains null; point statistics are not a finished deck surface or clearance certification. Source planimetry is declared 2.5m precision, road Z 1.5m; slopes, adjacent terrain and source capture date may differ. No class 11 road-surface points are present in these five crops. Class 2 at grade may represent roadway or terrain, not proof of exact asphalt.

## Five actual mapped bridge structures and independent LiDAR gate

All five D902 `position_par_rapport_au_sol=1` features have a separate BDTOPO `construction_lineaire` nature Pont whose XYZ matches original routed edge exactly; because both are IGN photogrammetry this corroborates identity/topology, **not an independent vertical measurement**. All five cross a separate mapped natural hydrographic axis. Hydrographic source Z and road Z are independently interpolated at the 2D crossing point; road-minus-water-axis is _not_ structural clearance or the height of any real span above flood water.

| Road feature | Pont feature | Hydro feature | D902 station, m | Class17 centres, ≥5 pts | Deck median minus road, m | Road minus water axis, m |
|---|---|---|---:|---:|---:|---:|
| 2307579 | 153729 | 2738959 | 50–159 | 55/56 | −1.05…+0.22 | 7.39 |
| 2307460 | 77484 | 2852923 | 380–401 | 12/12 | −2.07…−1.98 | 8.80 |
| 2309837 | 153581 | 1616746 | 3062–3078 | 8/9 | −1.58…+1.82 | 1.45 |
| 2309859 | 153576 | 1616746 | 5567–5581 | 5/8 | +1.40…+1.84 | 3.35 |
| 2309936 | 153582 | 2326526 | 10211–10223 | 0/7 | unobserved (no class17 in crop) | 4.62 |

Bridge 2307460 has consistent independent class17 around 2m below original Z, including continuous measured deck observations beyond both mapped endpoints. That is a strong source discrepancy, not permission to push the entire source profile down. Original approach Z still disagrees (approximately −1.25m class2 difference at 8m before, −1.21m beyond). Bridge 2307579 has 55/56 class17 coverage; its missing first station has only class2 in the queried radius. Most deck residuals are within stated source Z precision. Bridge 2309837 has mixed 17/2 and changing residuals, bridge 2309859 has partial deck coverage and a positive mismatch, bridge 2309936 is a real mapped Pont with no class17; it may be a small structure or classification omission. Do not silently fill missing deck, flatten original terrain, or claim a verified crossing.

## Severe 5,594m at-grade mismatch is not just an 8m raster artefact

At exact station 5594.323m, original road Z 1127.0m, coarse MNT 1135.9736m (+8.9736m); actual independent class2 within 1.5m consists of 93 points, median 1130.35m (p10/p90 1130.26/1130.488), no class17. In 0.75m lateral cross-section samples at offsets −4 to +4m, all offsets with at least five ground points remain >3m above road Z (range +3.11…+3.925m). The discrepancy is therefore broader than the centre pixel; neither MNT nor class2 alone proves asphalt. Hold exact source road and seek independent road-surface geometry/validation before any grade correction.

## Named pass corroboration, not an actual sign measurement

The official IGN valid toponym `col du télégraphe` is `toponymie.2184955`, linked to transport `equipement_de_transport.4359` (`EQ_RESEA0000000012530550`, Carrefour). It is 6.106m from the chosen highest original D902 point, nearest road station 12113.900m (3.569m later) and lateral 4.954m. Its source declares 20m planar precision, calculated/fictive geometry, no Z. This supports the pass vicinity but cannot certify physical sign, exact summit line, timing finish or a road elevation. Leave the existing endpoint at the original 12110.331m highest vertex pending physical marker verification.

## Review and next gate

No bridge is eligible to start. Independently validate road/deck alignment and approaches, actual bridge lower clearances and required support geometry in native 3D both directions. A proposed derived deck profile, if made later, must be separate, show measured deltas, identify gaps and preserve original source Z; no extrapolation across bridge5 or unknown at-grade asphalt. Keep grade/ETA/trainer and scenery disabled until source acceptance, then test actual native road continuity, no floating roads, no abrupt slope transition, and pass-sign placement against measured evidence. Orthophoto can corroborate XY, but cannot independently certify deck Z or clearance.

## Reproduction

Use the exact original independent road JSON and pinned local point crops/source WFS responses. The report retains each public source URL and SHA, tile metadata and bounded query bounds. The source crops are not copied into Git or Netlify; the offline script only processes pinned inputs, uses NumPy/Shapely research dependencies (not app dependencies), and does not fetch or activate a route.

```text
python tools/analyse-telegraphe-lidar-gates.py <source-folder> docs/route-candidates/telegraphe-north-ign.json docs/route-candidates/telegraphe-north-lidar-bridge-gates.json
node --test tools/telegraphe-lidar-bridge-gates.test.mjs
```

A fresh public retrieval with different timestamps/data must be reviewed before replacing snapshots or evidence. The report and docs remain outside the production asset allowlist.
