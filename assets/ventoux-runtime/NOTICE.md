# Mont Ventoux bronvermelding

De D974-mijlpaal is zelfstandig gemodelleerd met [de foto van Marianne Casamance](https://commons.wikimedia.org/wiki/File:Borne_kilom%C3%A9trique_D974_-_10_km_Sommet.jpg) als vormreferentie, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). De foto zelf is niet opgenomen. De positie langs de weg is benaderd op basis van het gemeten hoogteprofiel.

Het verre horizonraster is afgeleid van Mapzen Terrain Tiles via AWS. De bronbestanden en controlesommen staan in `horizon/terrain.json`. Het raster gebruikt EGM96 en dient uitsluitend voor de achtergrond.

© OpenStreetMap contributors. De afgeleide database met wegen, gebouwen en landgebruik in `source.json` is beschikbaar onder de Open Database License 1.0. Zie https://www.openstreetmap.org/copyright . De bron is de Geofabrik-extractie Provence-Alpes-Côte d'Azur van 28 december 2026. De extractie- en bouwscripts staan in `tools/ventoux` in de Vride-repository. De openbare bron wordt aangeboden via dit bestand naast de afgeleide runtimegegevens.

IGN LiDAR HD MNT en IGN BD ORTHO worden verspreid onder Licence Ouverte 2.0. Zie https://www.data.gouv.fr/datasets/mnt-lidar-hd en https://www.data.gouv.fr/datasets/bd-ortho-r . Bronverwijzingen en controlesommen staan in `compiled/compiled.json`. De oorspronkelijke rasters blijven buiten de openbare build. Het Blender-model van de zendmast is een eigen interpretatie op basis van de OSM-contour en openbare TDF-informatie. De achtergrondhoogte is afkomstig van Mapzen Terrain Tiles via AWS, met de aanvullende bronvermelding in `context/terrain.json`.

IGN BD TOPO V3 gebouwhoogtes zijn onder Licence Ouverte 2.0 beschikbaar via https://www.data.gouv.fr/datasets/bd-topo-r . De koppeling, IGN-identificaties en overlapscore staan in `building-survey.json`. Gevels en dakvormen zijn deels geïnterpreteerd.

De materiaalkaarten zijn van Poly Haven onder CC0 1.0. De afzonderlijke bronnen, download-URL's en controlesommen staan in `textures/manifest.json`.

De Vride-bladsprays en naaldsprays zijn afgeleid van CC0-materiaal van ambientCG. Zie de bijbehorende `near-tree-*-spray.LICENSE.md` bestanden in de Vride-assets. De bestaande verge-plantafbeeldingen zijn in Blender gerenderd uit CC0-modellen van Poly Haven. De brongegevens staan in `docs/verge-materials.md` in de repository.
