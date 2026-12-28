# Vride simulated routes

These are virtual training courses. Their axes follow the simplified public beta
maps with short joins and rounded corners. Road elevations are smoothed,
grade-limited simulations based on the Copernicus surface model. Bridges,
buildings, planting and road furniture are illustrative. No actual bridge deck,
road access, traffic conditions or navigation safety has been verified.

## Elevation attribution

produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence
and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and
ESA; all rights reserved.

The organisations in charge of the Copernicus programme by law or by delegation
do not incur any liability for any use of the Copernicus WorldDEM-30.

Source and licence

- https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM
- https://dataspace.copernicus.eu/sites/default/files/media/files/2025-06/copernicus_contributing_mission_data_access_v2_cop_dem_licenses.pdf
- https://github.com/awslabs/open-data-registry/blob/main/datasets/copernicus-dem.yaml

## Route map attribution and source offer

Coast and Sellaronda map lines contain information from OpenStreetMap
contributors, available under ODbL 1.0. See https://www.openstreetmap.org/copyright.
France lines contain © IGN, BD TOPO, Licence Ouverte 2.0. See
https://geoservices.ign.fr/bdtopo and
https://www.etalab.gouv.fr/licence-ouverte-open-licence/.

The original simplified source lines and their source offers are in
`assets/beta-route-packages/{coast,sellaronda,france}/manifest.json` and the
referenced source-offer files. The corresponding simulated axes, profiles and
terrain are in the adjacent region JSON files, with identifiers in `index.json`.
The generated axes and profiles are modified from those source lines. The
derived map database is available from these files under ODbL 1.0 where it
derives from OpenStreetMap. Copernicus elevation data remains subject to its
own licence above.

The generation procedure is `tools/build-simulated-routes.py` in the Vride
source repository. Original beta source files and their release gates remain
unchanged.

## Huez landmark in the virtual ride

The Saint-Ferréol church footprint and tower location at the Dutch bend are
copied from the existing public, held `france/huez417.json` visual-source packet
(© IGN, BD TOPO, Open Licence 2.0). The compact subset is
`assets/simulated-huez-source.mjs` and records its original packet SHA-256.
Only the mapped footprint/location is transferred; foundation and authored roof
and tower geometry adapt to the visible simulated terrain. The spectators and
flags are fictional visual scenery, not surveyed or historical people. Existing
source-authored crowd anchor candidates are individually screened for simulated
terrain, cut-slope and road clearance; rejected locations are not moved or filled
with invented people. Near-detail Rocketbox avatars retain the source licence
notice in `assets/roadside-models/MICROSOFT-ROCKETBOX-LICENSE.md`.
No source road/terrain, actual measured height, source release gate, bridge,
collision, rider physics or navigation certification is changed by this scene.

## Scheveningen harbour virtual context

`assets/simulated-coast-harbour-source.mjs` contains only the building geometry
of the existing public, held `coast-northbound-17157.json` visual window (the
source offer identifies PDOK Kadaster 3D Basisvoorziening 2025, CC BY 4.0, for
the urban adaptation and also credits 3DBAG TU Delft and 3DGI). Its approximate RD New translation is reproduced
from the public source-offer route axis (OpenStreetMap contributors, ODbL 1.0)
and the window camera-path correspondence, with maximum local residual <0.60 m.
The original packet and source-offer SHA-256 values are retained. The geometry
is placed on the simulated terrain with authored ground skirts and screened
against the virtual road/cut clearances. Brick/window textures on the source
building faces are representative artwork, not surveyed façade details. The SCHEVENINGEN HAVEN board is an
authored place-identification sign, not an actual surveyed sign or official
cycleway marker. No Kurhaus, pier, specific harbour basin or bridge accuracy
is implied. The held source window's water geometry lies substantially below
the coarse generated terrain; integrating that water requires independent
terrain-cut and bridge/support verification, so it is intentionally omitted.


## Sass Pordoi station in the virtual Sellaronda

The existing public visual-only `sellaronda/pordoi1330-scenery.json` and
`pordoi1330.json` supply the source footprint and representative architectural
model. Source: Provincia Autonoma di Trento, [Carta Tecnica Provinciale CTP
2025](https://siatservices.provincia.tn.it/geonetwork/srv/api/records/p_TN:4c97af5d-d4c7-4cca-8b33-5851ea84955f),
CC BY 4.0, mapped feature 112220. The representative roof derives from
historical PAT class-6 LiDAR context (2014/2018, CC BY 4.0), not a current
roof survey. Architectural observations refer to Adert, 17 August 2017,
[Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Sass_Pordoi_-_funivia.jpg),
CC BY-SA 4.0; no original photograph pixels are reused. The footprint EN is
retained in the virtual EPSG:25832 frame. The authored roof is shifted
vertically as required by the coarse, independently generated simulated ground;
wall bases are sampled on that ground, not the held source terrain. The road
and trainer grade are never changed. The `PASSO PORDOI / FUNIVIA SASS PORDOI`
board is an authored identification prop, not an actual surveyed road sign.
Representative exposed-rock points derive from PAT's [Uso del suolo
silvo-pastorale 2017](https://siatservices.provincia.tn.it/geonetwork/srv/api/records/p_TN:d8c44e17-5ef3-4e2c-8a7e-430669d0bfc1),
CC BY 4.0, exposed-rock class. Individual rock size, position, appearance and
ground embedding are representative, not surveyed. Only road/cut-clear,
terrain-fitting candidates are mounted. `tools/build-simulated-pordoi.mjs`
extracts this compact subset and retains the original SHA-256 values. No source
road, ground, bridge deck, current source ride eligibility, or surveyed roof
height is inferred or released. See the full public package `ATTRIBUTION.md`.

The region JSON files store axes as base64 encoded little-endian signed 32-bit
XY coordinates in decimetres relative to the region centre. Profiles use signed
16-bit decimetres. Terrain uses signed 16-bit metres in row-major order with the
grid spacing specified by `step`. The index maps each virtual course to its source.

## Derived virtual climb catalogue

`climbs.json` contains only the virtual ride loader's public named timing gates,
not private rider data or surveyed climb certificates. Rebuild whenever the
simulated route geometry, course joins, or climb algorithm changes:
`node tools/build-simulated-route-climbs.mjs`. CI can verify exact reproducibility
with `node tools/build-simulated-route-climbs.mjs --check` and the catalogue tests.

## Scheveningen harbour water (bounded visual subset)

The `simulated-coast-water-source.mjs` data is the XY-only visual footprint from
our hash-verified, held public Scheveningen preview (`coast-northbound-17157`).
The source offer credits Kadaster / BGT via PDOK (CC0 1.0); original preview
water levels are illustrative. No source road, source terrain, actual bridge,
measured water level or raw BGT dataset is released. The simulation clips two
safe pockets out of the existing virtual ground, retains the complete road
corridor, places water at the existing representative sea level, and uses
independently authored retaining walls, submerged floors, two small
representative moored boats, bollards and modest paving. These are not surveyed
water infrastructure, real boat positions or the complete Scheveningen harbour.
Reproduce with `node tools/build-simulated-coast-water.mjs --check`.

## Northern coastal dune visual context

`simulated-dune-source.mjs` adapts the verified public, held `Noordelijk duingebied`
preview (`coast-northbound-36894`): only horizontal representative plant anchors
and normalized user-project vegetation shapes (Edwin/vRide MIT), plus Kadaster /
BGT via PDOK CC0 1.0 scene context. Source stems, foliage and plant positions are
illustrative, not surveyed species. Additional deterministic tufts are authored
representative infill. Local dry-ground sand coloration and rooted slope grass
follow the existing simulated DEM/cut mesh; no source elevations, source road,
water levels or measured dune survey are imported. Reproduce the compact source
with `node tools/build-simulated-dune-context.mjs --check`.

## Croix de Fer summit cross in the virtual ride

The location of the historic wayside cross is OpenStreetMap node 2321104224,
version 4 (2026-02-10), 45.2277116 N, 6.2030793 E, verified from the official
public node API https://api.openstreetmap.org/api/0.6/node/2321104224.
OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright.
Heritage reference PA73000006: https://pop.culture.gouv.fr/notice/merimee/PA73000006.
The existing independent vRide 3D model is reused unchanged, with the original
shape reference Florian Pépellin, “Croix et socle du col de la Croix de Fer.JPG”,
CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Croix_et_socle_du_col_de_la_Croix_de_Fer.JPG,
https://creativecommons.org/licenses/by-sa/3.0/. No photograph is redistributed.
Only the mapped horizontal point is transferred; terrain-fitting plinth and
original representative model are visual only, not a measured survey of the
monument dimensions/orientation. No source road, elevation, collision,
trainer behavior or native source release gates change.

## Télégraphe virtual rain scenario

The authored local rain preset is centred at OpenStreetMap pass node 60726578
(version 9, 2017-09-25, WGS84 45.2026999 N / 6.4446143 E), source
https://api.openstreetmap.org/api/0.6/node/60726578, OpenStreetMap contributors,
ODbL 1.0, https://www.openstreetmap.org/copyright. This is a geographically
anchored virtual scenario, not observed, historic or forecast weather. No
external weather service, GPS activity, ride data or source road is used.
The user can turn off the scenario in the existing virtual-weather controls;
explicitly choosing their own virtual weather overrides it. Wind and trainer
behavior remain unchanged.

## Sellaronda source-aligned village and alpine forest context

The existing held public `sellaronda/bz-east-detail.json` and
`bz-west-detail.json` supply representative architecture on actual mapped
footprints and representative vegetation constrained by official land-cover.
Source: Provincia Autonoma di Bolzano, [INSPIRE Buildings](https://data.civis.bz.it/dataset/inspire-edifici-buildings), CC0;
[Real Land Use Map 1:10,000](https://data.civis.bz.it/dataset/carta-delluso-del-suolo-1-10-000), CC0.
The original public OSM source offer (OpenStreetMap contributors, ODbL 1.0)
provides the Gardena/Colfosco/Corvara node identities and horizontal anchors.
`assets/simulated-sella-valley-source.mjs` stores exact packet/source/offer
hashes and a bounded subset. Source wall/roof x/z retained; absolute source
height removed and representative geometry vertically grounded on actual
virtual terrain with bounded foundation edges. Facades, roof material and
plant sizes are representative authored models, not individual surveyed
buildings, tree locations or current heights. The source previews remain held;
no source road Z, terrain, bridge, ride access, trainer or collision proof is
transferred. No actual terrain/road/profile or world graph is altered.

## Source-confirmed French representative tunnel cover guard

`assets/simulated-france-tunnel-source.mjs` is a compact horizontal XY source
subset of IGN BD TOPO underground road lines (`position_par_rapport_au_sol=-1`)
under Licence Ouverte 2.0 and matching active OpenStreetMap highway tunnel lines
under ODbL 1.0, queried 2026-12-26. See the packet for exact feature, way, version,
source query, projected positions, source attribution and source-offer data;
see `docs/simulated-france-tunnels-2026-12-26.md` for matched and rejected source
scope. IGN source elevations and any held physical road geometry are omitted.
Only the existing visual deep-cut cover where both mapped road sources overlap
and virtual pavement clearance is verified is preserved, with representative
visual side support. This does not reconstruct measured tunnel portals,
physical support, grade, road access or navigation safety. Unsupported depth-only
floating covers are omitted in the French SIM scope. Closed ancient Chambon
source candidate is excluded; no claim that the virtual route corresponds to
an actual legally or safely navigable road.

## Virtual Marmotte Saint-Étienne-de-Cuines correction

`marmotte-glandon-cuines-spur-v2` excludes only the exact unintended reversed
source spur (`mapParts` 295 and 296, ~146.197 m each). Held IGN beta route and
its release gates remain byte-unchanged. Source path fingerprint and both
junction endpoints are checked before correction; no heuristic deletion.
The current Oisans Tourisme [published itinerary](https://www.oisans.com/equipement/la-marmotte/)
and its linked public GPX (downloaded for comparison, not copied into the
application) pass within 0.149 m of the junction and 146.310 m from the spur
endpoint. [Savoie route authority](https://www.savoie.fr/upload/docs/application/pdf/2026-06/marmotte_granfondo_alpes_28juin206.pdf)
confirms the D927/D74/D1006 itinerary. Only the virtual simulation, not the
source road or official event course, is corrected. Regenerated from identical
Copernicus 30 m DEM and verified against original complete axis and profile
before writing; no public-source GPX coordinates used. See
`docs/simulated-marmotte-cuines-source-repair-2026-12-26.md`.

## Grand-Maison source-aligned virtual reservoir

IGN BD TOPO public hydrographic surface `SURF_EAU0000002202744238`
(`surface_hydrographique.937048`, modified 2025-12-04), horizontal XY only.
IGN, Licence Ouverte 2.0, https://www.etalab.gouv.fr/licence-ouverte-open-licence/.
Exact mapped footprint clipped against current virtual DEM to avoid false,
floating or road-overlapping water. Representative virtual lake height is not
an actual measured water altitude. Source preview, route/terrain elevation,
road support, trainer/collision, water depth and native access remain unchanged.
Official IGN ORTHO reference reviewed only; no photograph is redistributed.

Colfosco visual-only spruce pilot: additional bounded representative roots from
Provincia Autonoma di Bolzano land-use Bosco 31500 / ForestTypes Fi5 (85877)
and Fi6 (34594), [ForestTypes dataset](https://data.civis.bz.it/dataset/foreste-tipi-forestali-tipologie-forestali), CC0.
See `docs/simulated-sella-spruce-pilot-2026-12-26.md` for source fit, source SHA256,
exclusion criteria and limitations. The existing actual mesh determines root
height. No source road or terrain displacement, individual-tree survey claim,
new physics, private data, or copyrighted textures are included.

## Glandon N source-relative forest terrain detail

IGN LiDAR HD 1m bare-earth and BD TOPO public hydro/structure snapshots
(Lambert-93 949250/6466000/950500/6467400), Licence Ouverte 2.0,
https://www.etalab.gouv.fr/licence-ouverte-open-licence/. Source URL, SHA and
93 feature mask identities recorded in compact source packet. Relative 5m
shape samples only, unrecorded altitude reference removed; bounded visual
fine residual against actual parent terrain cell corners, zero edge delta.
No absolute source elevation/road/support/native source activation, no
source water or structures moved, current physical route untouched. IGN ortho
reference inspected locally only; no photograph is redistributed.

## Glandon N wider source-relative corridor detail

IGN LiDAR HD / BD TOPO, Licence Ouverte 2.0. Thirty official contiguous
1km² Lambert-93 bare-earth tiles and complete mapped protected-feature
classes, URL/SHA metadata embedded in compact relative-only packet.
No raw raster or original absolute elevation distributed. Contiguous 10m
relative source shape with bounded terrain-only residual, exact shared
seams and road/cut/water/protected-feature guards; no source-road activation,
route Z, grade, bridge or terrain-water change. See proof docs.

## Huez far-context source-relative connected terrain detail

IGN LiDAR HD 8m bare-earth WMS derivative / BD TOPO public hydrography and
mapped structure classes, Lambert-93 936200/6442660/944200/6450660,
Licence Ouverte 2.0, https://www.etalab.gouv.fr/licence-ouverte-open-licence/.
Source URL and SHA, 20 complete mapped-feature protection reads and raster
provenance embedded in compact 16m relative-only source packet.
Relative altitude reference removed, no raw raster/context photograph
redistributed. Bounded static connected visual residual preserves external
seams, road/cut and water/protected-feature masks. No source road/absolute
height activation or change to current route distance, grade or support.
See docs/simulated-huez-far-relative-source-2026-12-26.md and connected-terrain
proof for scope and limitations.

## France representative forest canopy (review candidate)

IGN BD TOPO V3 zone_de_vegetation, Licence Ouverte 2.0:
https://www.etalab.gouv.fr/licence-ouverte-open-licence/.
Nine complete official Geoplateforme WFS source reads over previously
reviewed Glandon/Huez source extents, exact URLs, hashes and class counts
in compact forest source packet. Source classes distinguish closed conifer,
closed deciduous, closed mixed, wood and open forest; hedges and scrub are
not mislabeled as forest. Representative authored anchors inside class
interiors and mapped hydrography/structure protection, not surveyed
individual specimens or source absolute altitude. No raw polygon/raster
or orthophoto redistributed. Existing measured road, terrain and water
support unchanged. See docs/simulated-france-forest-2026-12-26.md.

Bounded SS243 open-road visual roof guard: Provincia Autonoma di Bolzano
TransportNetwork `LinksSequences-Rendering` feature731501 (CC0), official
WFS https://geoservices1.civis.bz.it/geoserver/p_bz-TransportNetwork/ows,
EPSG:25832. The compact 15 XY source points identify the existing ordinary
road link only, not a road surface elevation. A depth-triggered virtual tunnel
roof is suppressed only on strictly matched full Sellaronda F/R local spans;
this is not a real bridge/tunnel or road crown survey. See
`docs/simulated-sella-open-road-roof-2026-12-26.md` for source hashes and proof.

## Shared Scheveningen visual city skyline (review candidate)

Kadaster/PDOK 3D Basisvoorziening 2025 (CC BY 4.0), 3DBAG by TU Delft 3D
Geoinformation Research Group and 3DGI (CC BY 4.0). 52 topology-valid BAG
BuildingParts from the earlier held visual source, relative local building
shapes only, common safe footprint across six virtual coast directions.
Measured building XY/relative shape, virtual support foundations and authored
window/brick/stucco/roof finishes. No raw absolute source elevation/road or
collision geometry. Kurhaus and pier not included (support/topology held).
https://3d.kadaster.nl/productbeschrijving/
https://docs.3dbag.nl/en/copyright/
https://creativecommons.org/licenses/by/4.0/

## Sella high-ridge terrain fidelity
The optional high-detail full forward/reverse Sellaronda renderer derives a bounded relative terrain detail packet from the same **Copernicus WorldDEM-30** dataset and projected source grid used for the base simulation, under the attribution and Copernicus DEM licence at the beginning of this notice. Original tile `Copernicus_DSM_COG_10_N46_00_E011_00_DEM`, accessed 27 December 2026 via the public AWS Open Data source. It contains signed decimetre differences on a 30m grid from the existing public 60m DEM, not raw source imagery, and is only applied to off-road high ridge cells with exact shared borders. Original road geometry, route elevations, grades, bridges, cut/support and lower-detail terrain remain unchanged. The source dataset is a DSM, not a road-surface survey or proof of surrounding structures.

### Sella mapped terrain cover (27 December 2026)
Derived 30 m land-cover classification raster: Provincia Autonoma di Bolzano — [Real Land Use map 1:10,000](https://data.civis.bz.it/dataset/carta-delluso-del-suolo-1-10-000), CC0; Provincia Autonoma di Trento — [2017 silvo-pastoral land-use map](https://siatservices.provincia.tn.it/geonetwork/srv/api/records/p_TN:d8c44e17-5ef3-4e2c-8a7e-430669d0bfc1), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Raster adapted by vRide: selected bare rock, scree and vegetation classes projected onto exact EPSG:25832 local grid, source classes softened, excluded roads/buildings/unknown coverage and road-axis buffers. No source raw imagery or source elevation distributed. Original datasets are not claimed as endorsing vRide. Source checksums and derivative footprint in `assets/simulated-sella-landuse-source.mjs` and `docs/simulated-sella-source-cover-20261227.md`.

## Galibier and Télégraphe representative forest corridor (review candidate)

**IGN BD TOPO V3** — `zone_de_vegetation`, `batiment`, `surface_hydrographique`, `troncon_hydrographique`, `troncon_de_route`, `construction_lineaire`; [official data catalogue](https://geoservices.ign.fr/bdtopo), [Licence Ouverte v2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/). Twenty-four complete official WFS reads accessed 27 December 2026 over four bounded EPSG:2154 boxes; exact source URL, bounding box, retrieval UTC, feature count and SHA-256 recorded inside `assets/simulated-galibier-forest-source.mjs`. Modified/derived forest class anchors and full known-area tree ownership mask from public source polygons, with source hydro/building/road/linear buffers. No individual tree positions, heights or species obtained from IGN; local representative species/age/size are authored, with actual existing source terrain and treeline protections. No original polygons or absolute elevation included. Existing Glandon/Huez source packet preserved unchanged. Source details and checks in `docs/simulated-galibier-forest-20261227.md`.

### Representative Sella mapped woodland (27 December 2026)
Adapted source forest classes from Provincia Autonoma di Bolzano [real land-use map 1:10,000](https://data.civis.bz.it/dataset/carta-delluso-del-suolo-1-10-000) CC0 and Provincia Autonoma di Trento [2017 silvo-pastoral land use](https://siatservices.provincia.tn.it/geonetwork/srv/api/records/p_TN:d8c44e17-5ef3-4e2c-8a7e-430669d0bfc1), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); mapped BZ INSPIRE building footprint exclusions CC0. Source forest polygons adapted into deterministic representative visual tree anchors (no individual tree/species or absolute elevation claim), buffered roads, buildings and previous source scenery; attribution to the two autonomous provinces; no claimed endorsement. Source hashes in `assets/simulated-sella-woodland-source.mjs` and method in accompanying docs.

### Sella source-relative roadside DTM (27 December 2026)
Derived route-near relative terrain from Provincia Autonoma di Bolzano [bare-ground DTM 2.5m](https://data.civis.bz.it/it/dataset/modello-digitale-del-terreno-dtm-25m), [land use 1:10,000](https://data.civis.bz.it/dataset/carta-delluso-del-suolo-1-10-000) and INSPIRE buildings (CC0). 36 source DTM files actually supply derivative (2.5m resolution; no 0.5m source samples used). Relative contour only, global source datum removed, quantised to 0.1m and sampled 10m, source footprint/coverage exclusions; no source absolute altitudes fed to ride, no original road/profile data changed. Source input hashes in `assets/simulated-sella-roadside-source.mjs`; method and evidence in `docs/simulated-sella-roadside-dtm-prototype-20261227.md`. No endorsement claimed.

## Galibier / Télégraphe mapped village massing (review candidate)

**IGN BD TOPO V3 `batiment`**, [official catalogue](https://geoservices.ign.fr/bdtopo), [Licence Ouverte v2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/). Four complete public WFS EPSG:2154 reads obtained 27 December 2026, source URLs/hashes/retrieval timestamps in `assets/simulated-galibier-village-source.mjs`. Modified/derived 1,177 mapped source building identifiers, relative footprint coordinates and measured relative building height, source usage/nature/floor and material codes, measured roof height range when valid. No original polygons or absolute elevations/roof XYZ distributed; alpine facade styles and simple roof shape are representative, not measured architectural reconstruction. Strict virtual road/cut and modest terrain foundation protections. No claimed source endorsement. See `docs/simulated-galibier-villages-20261227.md`.

### Representative Sella village footprint expansion (27 December 2026)
Provincia Autonoma di Bolzano INSPIRE building footprints (CC0), exact measured 2D horizontal source geometry and official generic current-use class, cached route-near ring tiles. Derived selected disjoint footprints into original representative regional wall/roof heights, gable/flat forms and generic residential/farm/commerce/industrial facades; no surveyed building height, surveyed roof, landmark identity or external texture claimed. Source file checksums and authority IDs in `assets/simulated-sella-village-expansion-source.mjs`; method and evidence in `docs/simulated-sella-source-village-expansion-20261227.md`. Existing known source buildings unchanged; no endorsement claimed.

## France representative source material class map (review candidate)

© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. Adapted from [Zanaga et al., ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Official access and validation](https://esa-worldcover.org/en/data-access); 4 bounded public COG windows accessed 27 December 2026, transformed categorical nearest to EPSG:2154, 30m then feathered/quantized. IGN BD TOPO V3 woody heath/forest polygon overrides and source hydro/building/road exclusions, Licence Ouverte v2.0, complete bounded official WFS source previously identified. Source links, derived-grid SHA256 and transformation in `assets/simulated-france-worldcover-source.mjs` and tools. Ground material only, no source height or geology/lithology, no source vegetation species/individual stems, no photo imagery, no current 2026 land-cover accuracy claim. No source endorsement.
Derived source-specific 12 m terrain albedo for Sellaronda, adapted from Provincia Autonoma di Bolzano - Alto Adige, [Ortofoto 2023](https://data.civis.bz.it/it/dataset/ortofoto-2023), georeferenced WMS `p_bz-Orthoimagery:Aerial-2023-RGB`. The dataset description specifies [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/), retained as the stricter stated attribution despite portal CC0 header. vRide averages, masks, exposure-normalizes and de-shadows terrain color; original aerial photographs are not distributed. Known open ground/forest-ground/mineral classes from official CC0 land-use and official CC0 INSPIRE building exclusions; exact route/near-road and mapped built/road/water areas excluded. No physical terrain or route changed. Source request/asset metadata and derivative hashes documented in `simulated-sella-ortho-albedo-source.mjs`.

### Sella source-relative open SS243 cut terrain (review candidate, 27 December 2026)
Provincia Autonoma di Bolzano [bare-ground DTM 2.5m](https://data.civis.bz.it/it/dataset/modello-digitale-del-terreno-dtm-25m), [transport network query elements](https://data.civis.bz.it/dataset/elementi-della-rete-di-trasporto-per-linterrogazione), [road bridges](https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz%3ATransportNetwork%3AInfrastructures-RoadBridges), [land use 1:10,000](https://data.civis.bz.it/dataset/carta-delluso-del-suolo-1-10-000) and INSPIRE buildings (CC0). Adapted selected source-relative cross-slope datum for two exact official open SS243 links 734966/723686; derived 5m local DTM samples, reduced datum, conservative source object/structure/other-road exclusions. Virtual route elevation/station/grade and cut polygons remain authoritative unchanged; no measured exact finished road/retaining-wall geometry claimed. Source hashes in `assets/simulated-sella-near-cut-datum-source.mjs`; evidence in `docs/simulated-sella-near-cut-datum-20261227.md`. No endorsement.

### Rond-point des Arves — shared source roundabout

IGN [BD TOPO V3](https://geoservices.ign.fr/bdtopo), [Licence Ouverte v2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/). Adapted selected five public mapped at-grade road arc centreline geometries and two approaches (33/33 WFS results, source manifest and SHA in `assets/simulated-croix-roundabout-source.mjs`). Measured source carriageway width 5.5m; representative smooth visual carrier/fit plane within the local source precision, not a survey of exact finished road heights. The existing logical simulation route elevations, distances, direction-dependent ascent and trainer grade remain unchanged. Two itinerary visits render one source-based physical roundabout. No private route or Strava data.

## D1091 / Infernet corridor (eight Marmotte routes)

The shared modeled corridor through the Infernet tunnel uses public IGN BD TOPO
road-axis control vertices (Lambert-93 / EPSG:2154), bounded IGN LiDAR HD MNT
terrain and independently compared surface windows. The source axis is cross-checked
against OpenStreetMap contributors (ODbL, existing mapped tunnel way 24385206).
The virtual road elevation between control vertices, tunnel aperture, lining, bridge
supports, railings and representative woodland are modeled. They are not a
measured tunnel-interior survey or a representation of real navigation safety.
The original route distance and all named climb boundaries remain unchanged;
total climb reflects the corrected modeled course profile.

- IGN BD TOPO and LiDAR HD, Licence Ouverte 2.0: https://geoservices.ign.fr/bdtopo
  and https://geoservices.ign.fr/lidarhd
- OpenStreetMap contributors: https://www.openstreetmap.org/copyright
- Public source packets and exact hashes: `../d1091-public-manifest.json`.

### Lower Passo Pordoi modeled source terrain and virtual profile (28 December 2026)

Provincia Autonoma di Trento / Servizio Geologico, historical PAT LiDAR bare-ground DTM at 0.5 m, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Four public ground-raster tile identifiers and SHA-256 digests in `assets/simulated-sella-lower-pordoi-source.mjs`; reprojected EPSG:32632 to the virtual EPSG:25832-aligned local origin, bilinearly sampled and quantized to a 2 m derived source grid. The bounded 590 m virtual road model uses historical at-grade ground/pavement-control hypotheses and independent PAT ground, not a certified current road-deck survey. Source shape, modeled path and shoulder support restricted to the verified corridor; manual sky-gallery ambiguity outside it remains unchanged. The 21 exact related virtual routes retain their distance and horizontal alignment; corrected climb profiles and categories are virtual. No original point cloud, raster files, private user data, current road-condition or source endorsement claims. Full methodology: `docs/lower-pordoi-model-source-20261228.md`.
