# Mont Ventoux bronvermelding

De index `canopy.json` verwijst naar afzonderlijke gecontroleerde
vijfbyte-tegels in `canopy/`. De foto van
[Anthospace uit 2023](https://commons.wikimedia.org/wiki/File:Mont_Ventoux_84-_La_terrasse_du_Chalet_Reynard-_nouvelle_couleur-_PSQCO.jpg)
is als vormreferentie voor de luifel en het parkeerterrein gebruikt. De foto
is beschikbaar onder [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
en is niet in de runtime opgenomen. De modellen en parkeerposities zijn
geïnterpreteerd.

De D974-mijlpaal is zelfstandig gemodelleerd met [de foto van Marianne Casamance](https://commons.wikimedia.org/wiki/File:Borne_kilom%C3%A9trique_D974_-_10_km_Sommet.jpg) als vormreferentie, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). De foto zelf is niet opgenomen. De positie langs de weg is benaderd op basis van het gemeten hoogteprofiel.

Het verre horizonraster is afgeleid van Mapzen Terrain Tiles via AWS. De bronbestanden en controlesommen staan in `horizon/terrain.json`. Het raster gebruikt EGM96 en dient uitsluitend voor de achtergrond.

© OpenStreetMap contributors. De afgeleide database met wegen, gebouwen en landgebruik in `source.json` is beschikbaar onder de Open Database License 1.0. Zie https://www.openstreetmap.org/copyright . De bron is de Geofabrik-extractie Provence-Alpes-Côte d'Azur van 28 december 2026. De extractie- en bouwscripts staan in `tools/ventoux` in de Vride-repository. De openbare bron wordt aangeboden via dit bestand naast de afgeleide runtimegegevens.

IGN LiDAR HD MNT en IGN BD ORTHO worden verspreid onder Licence Ouverte 2.0. Zie https://www.data.gouv.fr/datasets/mnt-lidar-hd en https://www.data.gouv.fr/datasets/bd-ortho-r . Bronverwijzingen en controlesommen staan in `compiled/compiled.json`. De oorspronkelijke rasters blijven buiten de openbare build. Het Blender-model van de zendmast is een eigen interpretatie op basis van de OSM-contour en openbare TDF-informatie. De achtergrondhoogte is afkomstig van Mapzen Terrain Tiles via AWS, met de aanvullende bronvermelding in `context/terrain.json`.

IGN BD TOPO V3 gebouwhoogtes zijn onder Licence Ouverte 2.0 beschikbaar via https://www.data.gouv.fr/datasets/bd-topo-r . De koppeling, IGN-identificaties en overlapscore staan in `building-survey.json`. Gevels en dakvormen zijn deels geïnterpreteerd.

De materiaalkaarten zijn van Poly Haven onder CC0 1.0. De afzonderlijke bronnen, download-URL's en controlesommen staan in `textures/manifest.json`.

De Vride-bladsprays en naaldsprays zijn afgeleid van CC0-materiaal van ambientCG. Zie de bijbehorende `near-tree-*-spray.LICENSE.md` bestanden in de Vride-assets. De bestaande verge-plantafbeeldingen zijn in Blender gerenderd uit CC0-modellen van Poly Haven. De brongegevens staan in `docs/verge-materials.md` in de repository.

De bovenste gevel van Chalet Reynard bevat een uitgesneden en rechtgetrokken deel van [2018-05-25 Chalet Reynard](https://commons.wikimedia.org/wiki/File:2018-05-25_Chalet_Reynard.jpg) door sdo216. De auteur staat gebruik, wijziging en herdistributie toe onder de op Commons vermelde voorwaarden voor Copyrighted free use. De uitsnede en controlesom staan in `facades.json`. De overige gevels en de plaatsing van fietsen en terrasmeubilair zijn interpretaties.

De soortkeuze voor de bosweergave is geïnformeerd door [ONF over de bossen van de Mont Ventoux](https://www.onf.fr/onf/+/bad%3A%3Ale-mont-ventoux-une-epopee-forestiere.html?lang=fr). De individuele bomen zijn niet ingemeten. De kerkvormen in Sault en Malaucène zijn gebaseerd op openbare beschrijvingen en gemapte contouren. Zie de landschapsblauwdruk voor de gebruikte bronnen en onzekerheden.

De [IGN LiDAR HD MNH](https://www.data.gouv.fr/datasets/mnh-lidar-hd) is gebruikt voor kandidaatposities en hoogtes van boomkronen. Het hoogtebeeld bevat ook gebouwen en andere objecten. De renderer beperkt de kandidaten met kaartgegevens van habitats, gebouwen en wegen. De bronverzoeken en controlesommen staan in `canopy.json`. Geschatte kroonbreedtes staan in de vijfbyte-records onder `canopy/`. Soorten en vormen zijn geïnterpreteerd.

De grastextuur en normaalkaart zijn bestaande Vride-bestanden van [Poly Haven](https://polyhaven.com/a/leafy_grass), CC0. Zij voegen oppervlaktedetail toe aan de gemeten hoogtekaart.

## Referenties voor monument en bebording

Het eigen Tom Simpson-model gebruikt de positie van
[OSM-node 1334315594](https://www.openstreetmap.org/node/1334315594)
(OpenStreetMap contributors, ODbL 1.0). Vormreferenties zijn
[Bruce from Sydney](https://commons.wikimedia.org/wiki/File:Tom_Simpson_memorial,_Mont_Ventoux,_20_September_2011.jpg)
(CC BY 2.0) and
[BlueBreezeWiki](https://commons.wikimedia.org/wiki/File:160922-Mont-Ventoux-01.jpg)
(CC BY-SA 3.0) en [JoMiek](https://commons.wikimedia.org/wiki/File:Memorial_Tom_Simpson.jpg)
(CC BY-SA 4.0). Het topbord gebruikt
[Sdo216](https://commons.wikimedia.org/wiki/File:Sommet_du_Ventoux.jpg)
(CC BY-SA 4.0). De modellen zijn zelfstandig gebouwde 3D-interpretaties. De
referentiefoto's worden niet meegeleverd. Aanvullende kilometerstenen zijn
virtueel geplaatst en berekend uit het rijprofiel.
