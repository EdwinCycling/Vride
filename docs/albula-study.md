# Albulapas

De fietsrit loopt van Surava via Filisur, Bergün en Preda over de Albulapas naar La Punt-Chamues-ch. De terugweg gebruikt dezelfde gemapte weg in omgekeerde richting. Alle varianten staan in de collecties Albulapas en Specials, onder Zwitserland. De volledige rondes zijn ook via de wereldkaart bereikbaar.

## Routevarianten

| Variant | Richting | Afstand |
| --- | --- | --- |
| Volledige retourrit | Surava – La Punt – Surava, of andersom | 80,8 km |
| Lange kant | Surava – pas – Surava | 62,1 km |
| Korte kant | La Punt – pas – La Punt | 18,7 km |
| Over de pas | Surava – La Punt, of andersom | 40,4 km |
| Beklimming of afdaling lange kant | Surava – pas, of andersom | 31,1 km |
| Beklimming of afdaling korte kant | La Punt – pas, of andersom | 9,3 km |
| Lange kant deel 1 | Surava – Filisur, of andersom | 8,8 km |
| Lange kant deel 2 | Filisur – Bergün, of andersom | 8,6 km |
| Lange kant deel 3 | Bergün – pas, via Preda, of andersom | 13,7 km |
| Treincabine | Surava – La Punt, of andersom | 44,1 km |

De retourritten beginnen met één volledige ronde als rondedoel. Het doel is aanpasbaar tot 99 rondes. De enkele ritten eindigen bij de bestemming.

In de treincabine rijdt de virtuele fietser over de gemapte spoorlijn. De snelheid komt uit de fietsberekening en de helling uit het spoorprofiel. De camera kijkt over de rails vooruit en toont de cabine. Bij tunnels loopt de rit door de gemodelleerde tunnel. Het is een virtuele fietservaring zonder dienstregeling.

## Gegevens en landschap

| Onderdeel | Uitwerking |
| --- | --- |
| Afstand | Circa 40,4 km enkele reis en 80,8 km heen en terug |
| Hoogte | Circa 907 m bij het gekozen startpunt, 2.311 m op de pas en 1.687 m bij La Punt |
| Weg en spoor | OpenStreetMap, gericht gerouteerd over de gemapte wegen en het RhB-spoor |
| Hoogte | swissALTI3D, 2 m bronraster in LV95/LN02. Het terrein gebruikt 5 m rasterstappen en een gedeelde tegelrand |
| Beeld | SWISSIMAGE, 2 m, gebruikte tegels uit 2019. Bron en jaar staan per tegel in het bronmanifest |
| Natuur | Gemapte bossen, weiden, rots, puin, water en gebouwen. Boomsoorten en kleinere begroeiing zijn op basis van hoogte en habitat geplaatst |
| Water | Onder meer Lai da Palpuogna en gemapte waterlopen |
| Spoor | Circa 44 km gemapt spoor van Surava naar La Punt. De trein rijdt doorlopend over de lijn en verdwijnt in gemapte tunnels |
| Blender | Eigen modellen voor een rode locomotief, rijtuigen, een Engadiner huis en een kerk. De gebouwmodellen volgen geselecteerde OSM-voetafdrukken. De bewerkbare objecten staan in `tools/landscape-objects/albula-assets.blend` en zijn geregistreerd in de gedeelde objectbibliotheek |
| Verre horizon | Mapzen/SRTM op 100 en 200 m. Alleen voor achtergrond en horizon |

De opgegeven klim- en daalmeters volgen het afgevlakte profiel. De heenweg bevat ongeveer 1.552 stijgmeters en 772 daalmeters. Het totale retourprofiel komt op circa 2.324 stijgmeters. De bronwaarden en afgevlakte profielen staan apart in `compiled/compiled.json`.

## Trein en herkenningspunten

De trein volgt de gemapte spoorlijn met een vaste gesimuleerde snelheid van 11 m/s en keert aan de uiteinden om. De voertuigen behouden hun volgorde. Bij het terugrijden rijdt de samenstelling achteruit. De opstelling volgt de spoortangenten en helling. Tunnels verbergen de voertuigen. Op gemapte viaducten staan stenen bogen en pijlers. Dienstregeling, brugconstructies, bovenleiding en voertuigdetails zijn interpretaties.

De rode trein kan meerdere keren in beeld komen wanneer weg en spoor elkaar in de dalen en bij de spoorlussen naderen. De spoorlijn en de weg liggen op verschillende plaatsen ver uiteen. De zichtbaarheid hangt daardoor af van de rijrichting, het terrein en de positie van de trein.

De weg naar de wereldkaart bij de Stelvio is ontworpen. De afstand en het profiel van die verbinding horen niet bij de geografische rit.

## Grenzen van de weergave

- Brug- en tunnelprofielen zijn tussen de uiteinden geïnterpoleerd. OSM geeft geen ingemeten rijdekhoogte of volledige tunneldoorsnede.
- De cabine, tunnelwanden, bovenleiding en spoorbedding zijn geïnterpreteerde modellen. De ligging van het spoor volgt OSM.
- Gebouwgevels, bomen, trein, spoorbogen en bovenleiding zijn gemodelleerde interpretaties. De huizen en kerken zijn geen opmetingen van de individuele gevels.
- De beeldtegels tonen de beschikbare opname uit 2019. Seizoensveranderingen en recente bouwwerken kunnen afwijken.
- De achtergrond gebruikt een lokale mediane hoogtecorrectie tussen EGM96 en LN02. Deze correctie is geen geodetische conversie en wordt niet voor het rijprofiel gebruikt.
- De weg kan in de winter gesloten zijn. De rit gebruikt de geografische weg als virtuele route.

## Bronnen en gebruik

Zie [de bronvermelding](../assets/albula-runtime/NOTICE.md), [het tegelmanifest](../assets/albula-runtime/compiled/source-manifest.json) en de [OSM-bronexport](../assets/albula-runtime/compiled/osm-source.json.gz). De export bevat de gebruikte netwerk- en landschapsgegevens onder ODbL 1.0. © OpenStreetMap contributors. Hoogte en beeld © swisstopo.

## Reproduceerbaar bouwen

Installeer Python 3 met osmium, pyproj, shapely, rasterio, numpy, scipy en Pillow. Blender is nodig om de originele modellen opnieuw te maken. Download het Zwitserse PBF via [Geofabrik](https://download.geofabrik.de/europe/switzerland.html). Bewaar invoer buiten de repository. De bronhash in het manifest identificeert de gebruikte momentopname.

```bash
python -m tools.albula.extract_network --pbf /data/switzerland.osm.pbf --output /data/network.json
osmium extract -b 9.48,46.49,10.04,46.78 -s smart /data/switzerland.osm.pbf -o /data/albula.osm.pbf
python -m tools.albula.extract_features --pbf /data/albula.osm.pbf --network /data/network.json --output /data/features.json
python -m tools.albula.download_terrain --source /data/network.json --cache /data/tiles
python -m tools.albula.download_terrain --source /data/network.json --cache /data/tiles --rail-only
python -m tools.albula.download_context --output /data/hgt
python -m tools.albula.compile --network /data/network.json --features /data/features.json --cache /data/tiles --output assets/albula-runtime
python -m tools.albula.compile_context --inputs /data/hgt --cache /data/tiles --output assets/albula-runtime
blender -b -P tools/albula/build_models.py -- --output assets/landscape-objects/models
blender -b -P tools/albula/build_asset_library.py -- --models assets/landscape-objects/models --output tools/landscape-objects/albula-assets.blend
node tools/landscape-objects/manifest.mjs
node tools/landscape-objects/verify.mjs
node tools/albula/build_network.mjs
node tools/albula/build_rail_network.mjs
node tools/albula/manifest.mjs
node tools/albula/verify_runtime.mjs
node --test tools/albula/albula.test.mjs
```

De lokale WebGL-controle staat in `tools/albula/preview.html`. Start een lokale HTTP-server vanuit de projectmap en open de pagina. `check_preview.py` maakt vaste camerabeelden met Playwright en Chromium. De beeldscore vraagt beoordeling tijdens een volledige rit op de eigen hardware.

Open `tools/albula/preview.html?trainView=1&distance=8000` voor de heenweg vanuit de cabine. Voeg `reverse=1` toe voor de terugweg. De afstand is gemeten vanaf het vertrekpunt in de gekozen richting.

Voor het bewerken en opnieuw exporteren van bestaande modellen staat de werkwijze in [de gedeelde objectbibliotheek](../tools/landscape-objects/README.md).

## LiDAR en beeldcontrole

Voor de boomkandidaten zijn 124 tegels uit swissSURFACE3D Raster uit 2020 en 2021 verwerkt. Het oppervlak van 0,5 m is vergeleken met swissALTI3D. Lokale hoogtepieken worden op 2 m gesampled en verpakt. De runtime filtert gebouwen en wegen weg. Kroonbreedte, soort en ondergroei zijn geschat. Zie `compiled/canopy.json` voor bron-URL's, jaartallen en hashes.

De vaste browsercontrole gebruikt de standpunten in `tools/albula/sightline-checks.json`. Deze zijn geselecteerd met het hoogteprofiel en de positie van het spoor. De treinstand is bij die controles expliciet ingesteld. In de rit loopt de trein zelfstandig door. Een gesimuleerde fietssnelheid van 25 km/u leverde bij de gekozen vertrekfase meerdere mogelijke ontmoetingen op. De feitelijke zichtbaarheid hangt af van snelheid, begroeiing en kijkrichting.

De eerste WebGL-controle toont herkenbare weg- en spoorlijnen en een zichtbare rode trein op meerdere standpunten. De afstandsweergave en gebouwvariatie vragen verdere verfijning. De beoogde beeldscore 9 is nog niet vastgesteld. Controle tijdens een volledige rit in beide richtingen op de eigen hardware blijft nodig.

Herbouw de vegetatie met scipy naast de eerder genoemde Python-pakketten.

```bash
python -m tools.albula.compile_canopy --compiled assets/albula-runtime/compiled/compiled.json --height-cache /data/tiles --surface-cache /data/surface --output assets/albula-runtime/compiled
```
