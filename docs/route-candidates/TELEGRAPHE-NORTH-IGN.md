# Col du Télégraphe north: independently sourced road candidate (not a ride)

**Status: source review only.** This is a separate, public-geodata-derived candidate; no catalogue entry, trainer, ride activation, browser QA, or deployment is included. The JSON is under `docs/`, not the built `assets/` directory. No previous private Marmotte/Télégraphe fixture, private coordinate file, user route, GPX, or Strava source is used.

## Provenance and licence

* Road: IGN **BD TOPO 3.5**, WFS service `BDTOPO_V3:troncon_de_route`, CRS EPSG:2154 (Lambert-93), retrieved 25 December 2026 UTC. The [official catalogue](https://www.data.gouv.fr/datasets/bd-topo-r) states version 3.5 and **Licence Ouverte / Open Licence 2.0**, with metadata last updated 12 November 2026. The WFS response identifies the V3 service, not a particular quarterly release; exact retrieval timestamps and response SHA-256 fingerprints are recorded in the JSON. Source feature IDs, stable `CLEABS` identifiers, feature revision dates and directions are retained. The candidate is an ordered, cropped subset (no road coordinates or elevations are smoothed, synthesized or altered). Credit: IGN — BD TOPO, retrieved 25 December 2026; derived ordered D902 subset.
* Terrain: [IGN LiDAR HD MNT](https://www.data.gouv.fr/datasets/mnt-lidar-hd), bare-earth product, also Licence Ouverte / Open Licence 2.0. WMS-R `IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93`, requested 8 m grid and five 1 m patches; 0.5 m source product native resolution, not the requested scene sampling. Exact URLs, retrieval timestamps, grid transforms and hashes are recorded. Bilinear pixel-centre ground values are **separate from road Z**. Credit: IGN — MNT LiDAR HD, retrieved 25 December 2026; cropped and sampled terrain context.
* [Licence Ouverte 2.0 text](https://github.com/etalab/Licence-Ouverte/blob/master/LO.md). Attribution and provenance must accompany any released derived work.
* OSM is **not** an input to this candidate. This avoids conflating the independently licensed IGN road with private OSM-derived data. If OSM-derived roads/footprints are added later, keep their derived dataset/source offer separately traceable under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), provide [OpenStreetMap contributor attribution](https://www.openstreetmap.org/copyright) visibly and comply with the applicable [OSMF Attribution Guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines). Do not assume the previous private route material has a public source offer. Do not mix Strava data into this route.

## Independent road topology audit

Two complete WFS responses, 603 and 2,797 features, were deduplicated; overlapping features agreed exactly. Filtering `cpx_numero=D902` produced a connected chain of 88 edges with two degree-one endpoints and 87 degree-two nodes, no branches. Northern end has exact D1006 junction (two D1006 source edges). All 88 are public, in service, double direction and declared original photogrammetric Z with 1.5 m vertical, 2.5 m planimetric precision. The candidate north ascent retains 70 edges (last edge cropped at an original highest road vertex), 864 original 3D vertices, and identical XY/Z at all source joins. Horizontal station length is **12,110.331 m**, net 852.6 m, original vertex ascent 866.7 m/descent 14.1 m. Start: Saint-Michel-de-Maurienne, Rue du Galibier (D902) at D1006, altitude 715.1 m. End: highest linked D902 road vertex, commune Valloire, altitude 1567.7 m. The physical pass sign or timed race line has not been independently located; do not identify this point as the organiser's timing finish. Commune names verified with [INSEE 73261](https://www.insee.fr/fr/metadonnees/geographie/commune/73261-saint-michel-de-maurienne) and [73306](https://www.insee.fr/fr/metadonnees/geographie/commune/73306-valloire).

The 100 m road-profile grade diagnostic is 1.50–13.11% forward (reverse sign under reverse stationing). The minimum raw three-vertex circumradius 5.25 m near station 3,554.37 m and 12 raw vertices with radius below 10 m are **curve review signals**, not surveyed curve radii or permission to change source geometry. Zero proper XY segment crossings were found in this vertex polyline; this is not full road-width collision or corner robustness proof. The 1.5 m source Z precision also means small-scale slope spikes and trainer-resistance accuracy remain unverified. Keep the existing original route profile, any later visual spline and the trainer-safe grade separate.

## Raised-road & terrain gates (all outstanding)

The 8 m raster is complete (125,120 finite samples), but road-minus-coarse-ground at at-grade vertices is −8.97 to +5.71 m. Negative residuals are real discrepancies, not evidence that the route should be forcibly regraded. Road and terrain must be inspected at the worst stations, particularly 5,594 m around the sharp topography next to a raised-road feature. Five 1 m WMS terrain patches around mapped raised-road features are complete; the comparison highlights why source height cannot be blindly treated as a supported road deck.

| IGN feature | Station range (m) | Road minus 1 m MNT (m, rounded) | Gate |
|---|---:|---:|---|
| `2307579` | 50–159 | −0.04 to +1.23 | actual crossing support/deck and terrain distinction |
| `2307460` | 380–401 | +4.09 to +4.92 | actual bridge deck, lower clearance, approaches |
| `2309837` | 3062–3078 | −2.07 to +4.25 | broad discrepancy; ground/road seam and bridge source |
| `2309859` | 5567–5581 | −2.43 to −1.21 | source Z below fine ground: hold; nearby context also negative |
| `2309936` | 10211–10223 | −0.20 to +0.66 | actual structure/deck vs ground |

These are `position_par_rapport_au_sol=1` features, not automatically verified bridge meshes or known lower routes. MNT residuals are **not** clearance. Additional classified LiDAR deck points or independently verified road-deck evidence are needed where geometry disagrees. Refine terrain where road is at grade, then inspect actual road contact, drainage/bridge approaches, native visual orientation, curve and slope transitions. Do not fabricate missing data or silently use MNT as asphalt Z. The weather preset (rain at top), scenery, signs, all native geometry and real trainer behavior remain to be implemented/verified in the common engine, both directions, with the usual public-source gate. No claim is made for the full Marmotte or Col du Galibier.

## Reproduction

`telegraphe-north-ign.json` contains exact public derived coordinates, edge metadata, separately sampled ground, source URLs/hashes and diagnostics. The raw WFS and WMS snapshots do not ship. All eight snapshot checksums are pinned in the independent Python stdlib builder; changing an upstream response (even a response timestamp) requires a source review and deliberate manifest update. Raw source retrieval URLs and hash records are under `source.inputs`, `terrain`, and `diagnostics.bridgeGates[].fineTerrain` in the compact JSON. Save WFS inputs using their `file` names; save the coarse WMS result as `ign-ground-8m.bil32`; fine results as `fine-<numeric road feature ID>.bil32`. Replay the captured snapshots:

```text
python tools/build-telegraphe-north-ign-candidate.py <source-folder> docs/route-candidates/telegraphe-north-ign.json
node --test tools/telegraphe-north-ign-candidate.test.mjs
```

A fresh public retrieval may now contain different features; do not bypass the snapshot guard. The artefact remains outside the public Netlify allowlist until parent review and explicit route activation after native acceptance.
