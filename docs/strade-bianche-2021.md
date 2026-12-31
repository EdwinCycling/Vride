# Strade Bianche 2021 · laatste 100 km

## Status

**HOLD · nog geen openbare rijroute.** De kandidaat bevat broncontrole, een LiDAR-import,
een bewerkbare Siena-studie en gedeelde koersobjecten. Een geverifieerde GPX van de
mannenwedstrijd van 2021 of een gecontroleerde gemapte bronlijn en de benodigde
rasterbestanden ontbreken. De kandidaat
is nog niet aangesloten op de openbare wereldgraaf, routekiezer en terreinweergave.
Een afgeschermde proef gebruikt de bestaande Vride-rijlogica voor het profiel en
de gecontroleerde wegdeksecties. De proef bouwt een lokale graaf in meters en
blijft HOLD. De Siena-steen gebruikt in de controleweergave de gedeelde
`sienaSetts`-geometrie boven op het wegdek. Controleer het materiaal op de echte lijn.
De lokale controleweergave koppelt de wegmesh, het terrein, bos, naamtekens,
stof, weer en gecontroleerde hondenpassages. Voor de openbare rijcamera,
trainer en routekiezer bestaat nog geen koppeling. De browsertest gebruikte
uitsluitend synthetische testgegevens. Een visuele beoordeling van het echte
traject en publicatie zijn nog niet uitgevoerd.

De editie van 6 maart 2021 werd gewonnen door Mathieu van der Poel. Het
[wedstrijdboek](https://www.strade-bianche.it/wp-content/uploads/2021/03/SB_2021_sito.pdf)
geeft 184 km en 11 grindsectoren. De selectie is de laatste 100 km, ruwweg
wedstrijdkm 84–184. De importer knipt op 100 km gemeten bronafstand vanaf de
finish. Een eventueel verschil met de wegboekafstand blijft zichtbaar.
De officiële rijrichting eindigt op Piazza del Campo. Een omgekeerde rit
wordt niet als de wedstrijdeditie aangeboden.

## Bron en volgorde

De grenzen hieronder komen uit de tijdtabel van het wedstrijdboek en zijn
wedstrijdafstanden. Met de bronlijn moeten ze op het fysieke wegdek
worden gecontroleerd. De beginsector wordt slechts gedeeltelijk gereden.

| Sector | Wedstrijdkm | Plaats in de laatste 100 km |
|---|---:|---|
| 5 · Lucignano d’Asso | 75,8–87,7 | 0–3,7 km, bij benadering |
| 6 · Pieve a Salti | 88,7–96,7 | 4,7–12,7 km |
| 7 · San Martino in Grania | 111,7–121,2 | 27,7–37,2 km |
| 8 · Monte Sante Marie | 130,0–141,5 | 46,0–57,5 km |
| 9 · Monteaperti | 160,0–160,8 | 76,0–76,8 km |
| 10 · Colle Pinzuto | 164,6–167,0 | 80,6–83,0 km |
| 11 · Le Tolfe | 171,0–172,1 | 87,0–88,1 km |

Gebruik de echte bronlijn door Buonconvento, Ponte d’Arbia, Monteroni d’Arbia,
San Martino in Grania, Asciano, Castelnuovo Berardenga, Monteaperti,
Colle Pinzuto en Le Tolfe. De namen uit het boek zijn controlemomenten.
Ze vormen geen vervangende wegmiddellijn. Het aantal kilometers, hoogteverschil en
de exacte aanloop van iedere klim worden uit het rijprofiel bepaald.

### Siena

Volgens pagina 21 van het wedstrijdboek begint de finale op Via Esterna di
Fontebranda rond 2 km van de finish. De Porta di Fontebranda ligt rond
900 m voor de streep. Daarna volgen de stenen bestrating en de steile
Via Santa Caterina, met pieken tot 16% rond 500 m voor de finish. Daarna
rechts Via delle Terme, Via Banchi di Sotto en bij circa 150 m rechts
Via Rinaldini. De route betreedt Piazza del Campo ongeveer 70 m voor de
finish. Controleer het laatste dalende stuk en de vlakke finish op de bronlijn.

`siena-campo-kit.mjs` bevat een schaalstudie van Palazzo Pubblico,
Torre del Mangia, de schelpvormige bestrating, omliggende gevels en Fonte Gaia.
De toren gebruikt circa 7 m schachtbreedte en 87 m tot het dak, 102 m tot de
bliksemafleider volgens de [gemeente Siena](https://www.comune.siena.it/luogo/torre-del-mangia).
De straat- en pleinindeling zijn nog geïnterpreteerd. Koppel de gebouwen aan
geverifieerde voetafdrukken en hoogtes voordat ze in de stad worden geplaatst.
Zie de [UNESCO-beschrijving van Siena](https://whc.unesco.org/en/list/717/).
Een lokale modelstudie is te openen via `tools/strade-astra.html`
met een lokale HTTP-server vanuit de repository.

## LiDAR en overige bronnen

Begin bij [Regione Toscana GEOscopio](https://www.regione.toscana.it/-/geoscopio)
en de [regionale open data](https://dati.toscana.it/). Controleer per dataset
de feitelijke dekking, datum, resolutie, CRS, verticale referentie en licentie.
Gebruik een DTM voor maaiveld en een DSM voor de bovenkant van het oppervlak.
De huidige studie heeft nog geen van beide rasters voor het volledige traject
verworven of gecontroleerd. Een landelijke rivierdataset dekt de heuvels niet
automatisch. Leg ook ontbrekende dekking vast.

De [Toscaanse LiDAR-aankondiging](https://geoblog.regione.toscana.it/home/-/asset_publisher/J7hIGaWflbtd/content/scaricabili-i-rilievi-lidar-del-ministero-dell-ambiente-) noemt oudere ministeriële DTM- en DSM-tegels onder CC BY-SA 3.0 Italië. Controleer of ze het traject daadwerkelijk dekken. De [morfologiecatalogus](https://www502.regione.toscana.it/geoscopio/servizi/wms/MORFOLOGIA.htm) vermeldt voor het DTM van 1 m uit 2019–2021 CC BY-NC-SA en beschrijft het DSM van 2021 als afgeleid van luchtfoto's. Beoordeel de voorwaarden per laag voordat gegevens in een openbare of commerciële build komen. Een WMS-weergave is geen bewijs van downloadrecht of volledige dekking.

De organisator bevestigt [de finish van 2021](https://www.strade-bianche.it/archivio-men-2021/). De [Ride with GPS-opname van 184,2 km](https://ridewithgps.com/trips/63409161) draagt de naam 2021, maar toont een vertrekdatum in 2017. Gebruik deze hoogstens als zoekspoor. Herkomst, wedstrijdlijn en gebruiksrechten zijn nog niet geverifieerd. De [Strade di Siena-route](https://www.stradedisiena.it/en/the-route-of-strade-bianche/itinerary/) is een recreatieve variant en geldt niet als bewijs voor de mannenwedstrijd van 2021.

LiDAR meet hoogte en vorm. Gebruik voor wegen, wegdeksoorten, gebouwcontouren,
landgebruik en water aanvullende bronnen met passende rechten, bijvoorbeeld
[OpenStreetMap](https://www.openstreetmap.org/copyright) met de vereiste
naamsvermelding en toepasselijke ODbL-verplichtingen. Gevels, kleuren,
plantensoorten en aanwezigheid van dieren vragen apart beeld- of kaartbewijs.
Maak interpretaties herkenbaar. DSM minus DTM geeft een hoogteaanwijzing,
geen boomsoort. Een brug of tunnel vraagt een apart gecontroleerd rijoppervlak.

## Lokale bronverwerking

Werk buiten de publieke build, bijvoorbeeld in `.vride-local/strade-2021`.
De scripts downloaden niets. Gebruik uitsluitend bestanden die voor dit doel
mogen worden verwerkt en gepubliceerd. De bronmetadata bevatten per bron
`url`, `license`, `attribution` en voor de rasters `verticalDatum`,
`acquired` (opnamedatum of periode) en `resolutionM` (broncel in meters).
De bronmetadata bevatten daarnaast `edition` met waarde 2021. Gebruik `scope`
met waarde `last-100` als de bron bij het begin van de laatste 100 km start.
Zonder `scope` verwacht de importer de volledige wedstrijdlijn.
Een GPX is één mogelijkheid. Een aaneengesloten, gecontroleerde kaartlijn uit
OSM of een andere gelicentieerde wegenbron is ook bruikbaar. Controleer de
bronlijn tegen het wegboek voordat je deze als 2021 aanmerkt.
Vul geen onbekende licentie of hoogtereferentie in als bevestigde waarde.

```powershell
python tools/read-strade-bianche-gpx.py --gpx .vride-local/strade-2021/race.gpx --source .vride-local/strade-2021/track-source.json --output .vride-local/strade-2021/full.json
node tools/prepare-strade-bianche-2021.mjs .vride-local/strade-2021/full.json .vride-local/strade-2021/last100.json
python tools/strade-bianche-lidar.py --route .vride-local/strade-2021/last100.json --metadata .vride-local/strade-2021/lidar-source.json --dtm .vride-local/strade-2021/dtm.tif --dsm .vride-local/strade-2021/dsm.tif --audit-only
python tools/strade-bianche-lidar.py --route .vride-local/strade-2021/last100.json --metadata .vride-local/strade-2021/lidar-source.json --dtm .vride-local/strade-2021/dtm.tif --dsm .vride-local/strade-2021/dsm.tif --output .vride-local/strade-2021/tiles-new
node tools/assemble-strade-bianche-2021.mjs .vride-local/strade-2021/last100.json .vride-local/strade-2021/tiles-new .vride-local/strade-2021/review.json
```

Voor een gemapte lijn vervangt de volgende opdracht de GPX-import. Gebruik een
GeoJSON `FeatureCollection` met geordende WGS84-`LineString`-objecten. Elke
feature heeft een unieke `properties.sourceId` en een aaneengesloten `order`
vanaf 0. De bronmetadata bevatten `review.roadbook` met de bovenstaande
wedstrijdboek-URL en `review.sectorChecks` met de gecontroleerde `number`,
`lat` en `lon` van de sectorbeginpunten 5 tot en met 11. Bij `last-100`
gebruik je voor sector 5 het eindpunt met `at: "end"`. De importer toetst
volgorde, afstand en nabijheid. De precieze wegkeuze blijft een kaartcontrole.

```powershell
node tools/read-strade-bianche-mapped.mjs .vride-local/strade-2021/roads.geojson .vride-local/strade-2021/track-source.json .vride-local/strade-2021/full.json
```

`createStradeReviewRuntime(review, surfaceIntervals)` in
`assets/strade-bianche-review-runtime.mjs` gebruikt het uitvoerbestand van de
assembler. Geef de wegdeksecties in gemeten meters vanaf de start mee als
`{from, to, kind}`. Ondersteund zijn `limestone-gravel`, `asphalt` en `cobbles`.
De secties moeten aansluiten en samen de hele route afdekken. Gebruik voor
een proef de methoden `sampleAt`, `sampleSurfaceAt`, `advance` en `getState`.
Er is nog geen koppeling met de openbare rijcamera, de wegmesh of de trainer.
De runtime gebruikt voorlopig rechte interpolatie tussen bronpunten. Controleer
en rond de echte bochten af voordat de route kan worden vrijgegeven.

Voor meerdere rasterbestanden herhaal je `--dtm` en `--dsm`. Python vereist
numpy, rasterio en pyproj. De standaardcel is 2 m en de gecontroleerde
corridor is 400 m aan weerszijden. De importer projecteert naar EPSG:32632,
controleert nodata en een DSM onder het DTM, bewaart bronhashes en schrijft
pas na een geslaagde controle tegels. Het manifest bindt het profiel aan de
exacte route. De gemeten hoogtes en het afzonderlijke, gefilterde voorstel
voor het rijprofiel blijven beide beschikbaar. De filter en alle
brugpassages vereisen beoordeling. Een ontbrekende tegel blijft ontbreken.
De uitvoerpaden moeten nieuw zijn. De bestanden horen niet in de publieke build.

## Toepassing van de blauwdruk

| Onderdeel | Eigenaar en aanpak | Nog te controleren |
|---|---|---|
| Terrein | `strade-bianche-lidar.mjs` leest gecontroleerde DTM/DSM-tegels | Werkelijke dekking, zichtsectoren, tegels en overgang naar achtergrond |
| Weg | Bestaande `ride-surface.js` en `world-road-materials.js` | Koppel echte rijlijn, breedte, verkanting en sectoren. Witte kalksteenslag waar bevestigd, asfalt ertussen, stenen stadspavé in Siena |
| Landgebruik | `strade-bianche-landscape.mjs` leest gemapte polygonen en gebruikt de gedeelde habitat- en boom-LOD | Controleer echte dekking. Een LiDAR-kroonpiek in gemapt bos krijgt een geïnterpreteerde eik. Cypressen, olijfgaarden en wijngaardrijen vragen aanvullende locaties |
| Gebouwen | `landscape-homestead.js`, `landmark-models.mjs`, `village-kit.mjs` | Gebruik fysieke footprints, toegangen, dorpspleinen en gevels. Bronnen voor Siena ontbreken nog |
| Koers | `race-kit.mjs`, `race-placement-planner.mjs`, gedeelde plaatsingsengine | Hekken en publiek op geschikte plekken, finish alleen bij de juiste passage. Vier optionele naamtekens hebben gedeelde reserveringen |
| Routeleven | `route-life.mjs`, `wildlife-studio.mjs`, `placement-wildlife.mjs` | Regionale dieren, erven en zichtlijnen. Bewaar lange rustige stukken |
| Droog gravel | `strade-bianche-effects.mjs` | Stof bij het achterwiel op droog kalksteengrind. Regen en resterend vocht onderdrukken het effect |
| Honden | `strade-bianche-dogs.mjs` hergebruikt de gearticuleerde Herriot-collie | Alleen na echte bodem-, water-, pad- en zichtcontrole. Plan maximaal twee losse passages en controleer ze op de rijcamera |
| Siena | `siena-campo-kit.mjs` | Koppel opgemeten stadscontouren en controleer zicht op de toren vanaf de echte route |

De hond en de steunbetuigingen zijn ontworpen aankleding. De teksten
`FORZA MATHIEU`, `VAN DER POEL` en `M. VAN DER POEL` zijn geen claims over
historische borden uit 2021. Hergebruik het bestaande publiek, de hekwerken,
het koersmateriaal en de flora. Een model dat in de bibliotheek staat is pas
zichtbaar als de gedeelde plaatsingsengine het op de echte scène goedkeurt.

De landgebruikslaag accepteert een GeoJSON FeatureCollection met stabiele
kaart-ID's en bronvermelding. Zij bewaart gaten in polygonen en sluit gemapte
gebouwen en water uit bij het plannen van bos. Een kroonpiek kan ook onjuiste
objecten bevatten. De soort blijft een interpretatie. De gedeelde habitatlaag
en boom-LOD zorgen voor de weergave en het opruimen van geladen tegels.
Een onbekend landgebruikspunt levert geen verzonnen terreinmateriaal op.

## Lokale controleweergave

Start vanuit de repository:

```powershell
python tools/serve-strade-review.py
```

Open het getoonde localhost-adres en kies de lokale bronmap. De server biedt
alleen de controlepagina en repository-assets aan. De gekozen bestanden blijven
in de browser en worden niet geüpload. De map bevat precies één `last100.json`,
één Strade-tegelmap met `manifest.json`, `profile.json` en de bijbehorende
`.f32`-tegels, plus `surface-intervals.json`. Dat laatste bestand is een lijst
van aansluitende intervallen met `from`, `to` en `kind`. Voeg waar gemeten
`widthM` toe. Zonder breedte gebruikt de proef 7 m en toont ze een waarschuwing.

Optioneel voegen `land.geojson` en `land-source.json` gemapt landgebruik toe.
Zonder deze bestanden blijven onbekende gebieden neutraal en worden geen
naamtekens, bosbomen of honden gepland. Kies afspelen, een afstand of een
sector. Sectorsprongen zijn wegboekschattingen. De regenschakelaar onderdrukt
stof direct, terwijl resterend vocht langzaam afneemt.

Optioneel leest de weergave `model-sites.json` met lokaal geselecteerde GLB's.
De afspraken voor Astra staan in [de modelopdrachten](strade-bianche-2021-astra.md).
Een modelplaats wordt alleen geladen na controle van het terrein, de contour,
de weg en bestaande reserveringen. Afwijzingen en modelfouten verschijnen in
de status. Een geaccepteerde plaats bewijst geen historische juistheid van het
model of de gehele route. De gebruiker beoordeelt dat op beeld.

Voor boomgaarden en wijngaarden kan de bronmap ook planting-parcels.json
bevatten. De gedeelde Strade-kit plant de gecontroleerde vakken uit met vaste
zaden en gebundelde nabije en verre modellen. Zonder gemapt landgebruik
worden deze vakken niet geplant.

De native Siena-bestrating volgt bij `cobbles` de gedeelde wegmesh. De lokale
weergave gebruikt hiervoor `sienaSetts` zodra de gedeelde Strade-kit aanwezig is.
Een ontbrekende kit wordt in de status vermeld wanneer er bestrating zichtbaar is.
Voor Piazza del Campo kan een gecontroleerd modelplaats-item `spec.kind: "campo"`
gebruiken. Voeg gemeten `parts` toe en zet `verified` en `date` in `modelSource`.
Elk deel heeft `x`, `z`, `widthM`, `depthM` en eventueel een lokale `yaw` in radialen.
De plaatsing controleert de delen op terrein en wegafstand. De schaalstudie blijft
een interpretatie totdat gevels en plein op de bronlijn zijn nagelopen.

## Vrijgave

1. Verifieer de bronlijn tegen het wedstrijdboek, de rechten en de echte weg. Noteer
   de start, alle sectorgrenzen, doorgangen en de finish op de bronlijn.
2. Controleer volledige DTM/DSM-dekking en de bronkwaliteit op wegen, bruggen en
   stadspavé. Voeg bronnen voor verre zichtsectoren toe. Meet en vergelijk
   rijhoogte, helling, breedte, wegcontact en helling per sector.
3. Koppel het resultaat aan de gedeelde weg- en terreinengine en de fysieke
   scène-eigenaars. Plaats geen object bij ontbrekende meting of conflict.
   Koppel de effecten aan de actuele weers- en oppervlaktelaag en ruim ze op
   bij pauze, wisselen van route en afsluiten.
4. Voeg pas na die controles collectie Italië, stabiele route-ID, wereldverbinding
   en routekiezer toe. Label ontworpen verbindingen afzonderlijk.
5. Test de echte rij-engine, lage en hoge detailstand, tegels, herhaalde rondes,
   bochten, stop/start en trainer. Leg rijbeelden vast bij gravel, een dorp,
   Monte Sante Marie, Le Tolfe en de volledige finale in Siena. Meet
   laadtijd, frametijd en zichtbare objecten. Een synthetische test bewijst
   geen rijbare route of visuele score.
6. Volg `AGENTS.md` voor versie, publieke build, cache en controle van de
   actuele main en Netlify. Houd bronbestanden en lokale tests buiten publicatie.
   Geef deze HOLD-kandidaat pas vrij als alle controles zijn geslaagd.
