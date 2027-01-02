# Limburg source licensing and public package

Source review 2027-01-02, Europe/Amsterdam.

The original fetcher in the preserved limburgs-mooiste-20261231 worktree,
tools/limburgs-mooiste/fetch-terrain.py, requests GetCoverage from
https://www.wcs.nrw.de/geobasis/wcs_nw_dgm with coverage nw_dgm.
The service GetCapabilities (WCS 2.0.1) returned HTTP 200 on review.
Title: WCS NW DGM. CoverageId: nw_dgm. AccessConstraints: NONE.
The Fees field specifies Datenlizenz Deutschland – Zero 2.0 and excludes
liability for the supplied data and services.
Capabilities URL
https://www.wcs.nrw.de/geobasis/wcs_nw_dgm?SERVICE=WCS&REQUEST=GetCapabilities&VERSION=2.0.1
License
https://www.govdata.de/dl-de/zero-2-0

The public NOTICE.html links the transformed route and scene data in
machine-readable form and identifies OSM contributors and ODbL 1.0.
The OSM-derived database is offered under ODbL. Elevation source terms
remain identified separately. The public build strips alignment reviews,
source hashes and original source station values from the route matrix.
No original GPX, user history, raw source cache or QA harness is included
in the Limburg package. Public geometry is the transformed virtual route.

Source guidance
https://osmfoundation.org/wiki/Licence/Attribution_Guidelines
https://osmfoundation.org/wiki/Licence/Licence_and_Legal_FAQ
https://www.ahn.nl/dataroom
https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM

## Exact public files
The authoritative allowlist is tools/limburg-matrix/public-assets.cjs.
All paths below are relative to the public site root.
The shared Vride assets outside these two folders continue to use the
existing public build rules. No tools or tests are shipped by this list.

- assets/limburg-matrix/NOTICE.html
- assets/limburg-matrix/catalogue.mjs
- assets/limburg-matrix/descents.json
- assets/limburg-matrix/designed-bridges.mjs
- assets/limburg-matrix/itineraries.mjs
- assets/limburg-matrix/matrix.json
- assets/limburg-matrix/model-adapter.mjs
- assets/limburg-matrix/ride-route.mjs
- assets/limburg-matrix/scene/buildings.json
- assets/limburg-matrix/scene/cafes.json
- assets/limburg-matrix/scene/fences.json
- assets/limburg-matrix/scene/manifest.json
- assets/limburg-matrix/scene/side-roads.json
- assets/limburg-matrix/scene/terrain.bin.gz
- assets/limburg-matrix/scene/vineyards.json
- assets/limburg-matrix/shared-roads.json
- assets/limburg-matrix/world.mjs
- assets/limburg-ride/landscape-world.mjs
- assets/limburg-ride/limburg-kit.mjs
- assets/limburg-ride/model.mjs
- assets/limburg-ride/monument-placements.mjs
- assets/limburg-ride/preview-cafes.mjs
- assets/limburg-ride/preview-geometry.mjs
- assets/limburg-ride/preview-masonry.mjs
- assets/limburg-ride/preview-model.mjs
- assets/limburg-ride/preview-monuments.mjs
- assets/limburg-ride/preview-placement.mjs
- assets/limburg-ride/preview-sky.mjs
- assets/limburg-ride/preview-tree-assets.mjs
- assets/limburg-ride/preview-vine-assets.mjs
- assets/limburg-ride/preview-vineyard.mjs
- assets/limburg-ride/road-surfaces.mjs
- assets/limburg-ride/shadow-cadence.mjs
- assets/limburg-ride/terrain-refinement.mjs
