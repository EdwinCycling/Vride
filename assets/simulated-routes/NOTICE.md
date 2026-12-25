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

The region JSON files store axes as base64 encoded little-endian signed 32-bit
XY coordinates in decimetres relative to the region centre. Profiles use signed
16-bit decimetres. Terrain uses signed 16-bit metres in row-major order with the
grid spacing specified by `step`. The index maps each virtual course to its source.
