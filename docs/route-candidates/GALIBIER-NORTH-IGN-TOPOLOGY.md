# Galibier north via Télégraphe and Valloire — independent directed source corridor (HOLD)

**Source topology review only, not a ride or race-certified route.** Actual public IGN BD TOPO 3.5 road WFS in EPSG:2154, two new complete bboxes (922 and 261 features), exact overlapping previous independent public Télégraphe WFS (603 and 2,797 features), official summit and Valloire names, independent actual 16m requested LiDAR-HD MNT terrain. Overlapping feature snapshots agreed exactly, source URLs, dates and raw SHA-256 in JSON. Attribution: IGN — BD TOPO and LiDAR HD, retrieved 25 December 2026 UTC, derived directed source subset. [Road source catalogue](https://www.data.gouv.fr/datasets/bd-topo-r), [MNT LiDAR-HD catalogue](https://www.data.gouv.fr/datasets/mnt-lidar-hd), [Licence Ouverte v2.0](https://github.com/etalab/Licence-Ouverte/blob/master/LO.md). Independent public source only: no private QA, Strava, user GPX, or OSM route input. No original source coordinate or Z altered.

## Real topology, both directions kept distinct

Start exact previously identified highest original D902 point on Télégraphe (1567.7m), continue via genuine D902 into Valloire and climb north onto genuine D902 Galibier surface pass. D902B is explicitly separate tunnel bypass and **excluded**. End is first highest original mapped road vertex 2640.8m, 5.982m from official IGN valid named Col du Galibier point `toponymie.2163176` (no physical pass/timing sign verified). Official Valloire named point `toponymie.949929` is nearest to source path around station 4532.57m at a lateral 218.59m; it is a village reference, not a route timing start. Valley minimum 1400.7m at forward station 4872.110m; Galibier northern ascent from this source minimum ~18.10km, net 1240.1m. No independently surveyed exact climb-category or finish line claim.

| Orientation | Length | Original edge count | Raw within-edge ascent/descent (excludes unresolved seam jumps) | Raised features | One-way edges |
|---|---:|---:|---:|---:|---:|
| Forward | 22,968.760m | 139 | 1285.4 / 217.0m | 16 | 17 |
| Reverse candidate | 23,028.879m | 138 | 217.4 / 1286.2m | 16 | 17 |

Every ordered connection is exact XY with no fabricated gap. Both orientations retain each source edge independently, including original source road Z and independently sampled ground Z at each vertex. **D902-only reverse directed graph is unreachable** due to genuine one-way segments around Valloire. Separate directed reverse candidate uses nine real in-service public one-way local road edges (557.240m, penalty-weighted search) on Avenue de la Vallée d’Or and Rue de la Sétaz, with declared access `Libre` and transport road nature, not arbitrary synthetic connectors or reversing one-way D902. This is a credible source topology candidate; real cycling/current restrictions and actual alternate-direction pavement remain to be verified before enabling reverse.

## Source conflicts remain explicit

Forward original XY-matched edge seams disagree in Z at 5379.325m (+0.4m), 5444.514m (−2.5m), 5979.060m (+2.4m), 7132.618m (+4.4m). Reverse candidate has three conflicts −4.4, −2.4, +2.5m at different source stations. Each original per-edge endpoint is retained independently, no averaging/interpolation permitted through a zero-horizontal-distance vertical seam. All source edges declare finite road-Z with 1.5 or 2.5m precision, but these conflicts are larger than simple rendering tolerance. No trainer grade until independently validated road heights/continuity.

Independent actual requested 16m terrain grid (160×990, 158,400 finite pixels, Lambert-93) covers every road source vertex, with no missing sampled terrain. Ground context is not deck/road height; original road minus coarse ground spans −14.35 to +6.92m in both orientations. Worst near forward station 5447.789m on `troncon_de_route.2310254` adjacent to source Z conflict. This is a priority actual terrain/road source gate, not permission to force road height or cut terrain. Sixteen mapped raised features need class17/independent structure measurements and real clearance proof in both directions. No native road contact, no scene finishing, no deployment.

## Scenic and release gate

Galibier snow is an intended clearly simulated visual weather choice near real summit, not an assumption about current/past actual conditions or a change to source topography/grade. Official named Galibier pass, refuge and Henri Desgranges monument source candidates are present in summit toponym query; landmarks must be correctly placed and native visual tests done later. The source corridor stays HOLD for Valloire reverse access/geometry, exact height-seam resolution, actual terrain/support and bridge clearance, real landmark/scenery placement and native F/R verification in the common vRide renderer. No entire Marmotte claim; this continues from Télégraphe to Galibier north surface pass, not descent to Lautaret or complete event route.

## Reproduction

Independent public raw WFS and MNT snapshots stay outside Git/Netlify. This compact derived source artifact and builder are docs/tools only and excluded from normal product build. Pinned exact snapshots; changed upstream data requires a new review. Python standard-library builder accepts prior independently downloaded Télégraphe public source folder and new Galibier public source folder, not private branch data.

```text
python tools/build-galibier-north-ign-topology.py <telegraphe-public-sources> <galibier-public-sources> docs/route-candidates/galibier-north-ign-topology.json
node --test tools/galibier-north-ign-topology.test.mjs
```
