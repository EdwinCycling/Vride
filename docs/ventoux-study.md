# Mont Ventoux voor Vride

De route gebruikt drie beklimmingen met dalwegen en gesloten lussen. De
vrijgave volgt de beeldcontrole met grens 7. Zie de actuele beoordeling
onderaan voor de resterende verschillen met het Panoroad-streefbeeld.

## Gebied en routes

De drie beklimmingen volgen het wegennet van Bédoin, Malaucène en Sault. De routes verbinden de top met de dorpen en gebruiken de dalwegen voor gesloten lussen. De rijrichting volgt de beschikbare OSM-toegangsgegevens. De virtuele wereldverbinding loopt vanaf het bestaande knooppunt bij Pienza en sluit aan op Bédoin. De lengte en ligging van die verbinding zijn voor Vride ontworpen.

| Route | Afstand | Netto stijging | Vride-categorie |
| --- | ---: | ---: | --- |
| Bédoin omhoog | 21,5 km | 1.585 m | HC |
| Malaucène omhoog | 21,0 km | 1.560 m | HC |
| Sault omhoog | 25,5 km | 1.131 m | HC |
| Bédoin – Malaucène | 54,1 km | gesloten lus | — |
| Bédoin – Sault | 77,2 km | gesloten lus | — |
| Sault – Malaucène | 88,3 km | gesloten lus | — |
| Drie beklimmingen | 186,2 km | gesloten lus | — |

De afstanden hangen af van de gekozen toegangswegen en verschillen licht per rijrichting. De categorie volgt de bestaande Vride-formule voor virtuele klimmen. Het is geen officiële wedstrijdindeling. De cumulatieve stijging van de drievoudige ronde is circa 5.658 m volgens het afgevlakte rijprofiel. Controleer seizoensafsluitingen voor gebruik op de openbare weg.

## Hoogte en beelden

Voor de verre horizon is aanvullend een echt SRTM-grid van 200 m verwerkt tot circa 95 km rond de routes. Het raster heeft 96,28% dekking binnen zijn rechthoek. Ontbrekende waarden blijven leeg. De EGM96-hoogtes worden uitsluitend voor de achtergrond gebruikt. De renderer past voorbij de lokale context een benadering voor aardkromming toe.

De officiële IGN LiDAR HD MNT-download is voltooid voor alle 169 tegels van 1 km² binnen de geplande corridor van 500 m. De bronrasters hebben een resolutie van 0,5 m in Lambert-93. Voor de terugvalweergave zijn ze naar een raster van 5 m afgeleid. Het fijne raster gebruikt 2 m. De hoogtemonsters langs de weg komen uit de bronrasters. Het gemeten en afgevlakte profiel zijn afzonderlijk opgeslagen.

Voor dezelfde 169 tegels zijn IGN BD ORTHO-beelden opgehaald en gecontroleerd. De beeldtegels worden met fijn materiaal dichtbij de rijder gemengd. De bron is Licence Ouverte 2.0. De verre achtergrond gebruikt een volledig dekkend Mapzen Terrain Tiles-contextgrid van 100 m via AWS. Deze achtergrond heeft EGM96 als verticale referentie. Er is geen geodetische omzetting toegepast. Hij bepaalt geen rijhoogte of klimcategorie.

Het manifest van `assets/ventoux-runtime` bevat controlesommen van de afgeleide bestanden. De ruwe rasters blijven buiten de openbare build. De bronvermelding en het ODbL-bronaanbod staan in `assets/ventoux-runtime/NOTICE.md` en `source.json`.

## Omgeving en herkenningspunten

De [foto na de restauratie door JoMiek](https://commons.wikimedia.org/wiki/File:Memorial_Tom_Simpson.jpg) is gebruikt voor de vorm van de gepolijste steen en sokkel.

Het Tom Simpsonmonument staat bij de gemapte [OSM-node 1334315594](https://www.openstreetmap.org/node/1334315594). De WGS84-positie is naar Lambert-93 omgerekend. De stele kijkt naar de D974. De trap en fundering volgen het weergegeven terrein. Vorm en afmetingen zijn geïnterpreteerd uit [de foto van Bruce uit Sydney](https://commons.wikimedia.org/wiki/File:Tom_Simpson_memorial,_Mont_Ventoux,_20_September_2011.jpg) en [de overzichtsfoto van BlueBreezeWiki](https://commons.wikimedia.org/wiki/File:160922-Mont-Ventoux-01.jpg). De positie van de trap en de gravure zijn benaderingen. Het model bevat geen fototextuur van het monument.

De donkere topbebording met “Sommet du Ventoux 1909 m” gebruikt [de foto van Sdo216](https://commons.wikimedia.org/wiki/File:Sommet_du_Ventoux.jpg) als referentie. De exacte plaats bij het einde van de rijweg is geschat. De weergegeven 1909 m is het opschrift op het bord. Het rijprofiel blijft de gemeten hoogte van de weg volgen.

Naast de afzonderlijk gedocumenteerde D974-kilometersteen staan aanvullende **virtuele klimbordjes** op de drie beklimmingen. Ze tonen de afstand tot de top, de gemiddelde helling van de volgende kilometer en de lokale rijhoogte. Gedeelde stukken krijgen één bord per locatie. Deze aanvullende locaties en opschriften zijn afgeleid van het Vride-rijprofiel. Ze zijn geen inventarisatie van alle fysieke borden langs de weg. De herbruikbare modellen staan in `assets/landscape-road-landmarks.mjs` en zijn opgenomen in `assets/landmark-models.mjs`.

De [foto van Chalet Reynard uit 2018](https://commons.wikimedia.org/wiki/File:2018-05-25_Chalet_Reynard.jpg) van sdo216 is gebruikt als vormreferentie voor de eigen glazen voorgevel, luifel en terras. Een uitsnede van de bovenste gevel is opgenomen met bronvermelding. De vorm en de terrasplaatsing blijven deels geïnterpreteerd.

Een eigen 3D-model van de D974-mijlpaal met opschrift 26 en 1.077 m gebruikt [de foto van Marianne Casamance](https://commons.wikimedia.org/wiki/File:Borne_kilom%C3%A9trique_D974_-_10_km_Sommet.jpg) als vormreferentie. De foto is CC BY-SA 4.0 en wordt niet meegeleverd. De precieze positie en zijde van de weg zijn benaderd.

De 4.277 gebouwcontouren en de bos-, wijngaard-, akker-, struik- en kalksteengebieden komen uit de OSM-extractie van Provence-Alpes-Côte d'Azur. De IGN BD TOPO-koppeling leverde 3.310 overeenkomsten en 3.278 gemeten goothoogtes. De dakstijging is waar mogelijk uit IGN-hoogtes afgeleid. Overige hoogtes komen uit tags of schattingen. Dakvormen, gevels, luiken, terrassen en straatmeubilair zijn deels geïnterpreteerd. Genoemde hotels en restaurants gebruiken hun gemapte contour en naam. De afwerking vraagt controle met rechtmatig beschikbare referentiebeelden.

Het zendmastmodel is in Blender gemaakt voor de gemapte locatie. De opgegeven totale hoogte is 69 m. De architectuur en instrumenten zijn benaderingen op basis van openbare TDF- en Infoclimat-informatie. De historische observatiepost is een afzonderlijk gemapt gebouw. Actuele meetinstrumenten bevinden zich op de communicatietoren.

De toerismecoördinaat van [Chalet Reynard](https://www.provenceguide.com/restaurants/mont-ventoux/restaurant-le-chalet-reynard/provence-4603538-1.html) valt binnen OSM-voetafdruk 83906092. Het model toont de naam bij deze contour. Voor [Saint-Pierre in Bédoin](https://www.bedoin-mont-ventoux.fr/vie-locale/bedoin/sites-et-monuments/leglise-paroissiale-saint-pierre.html) zijn de pilasters, kroonlijst en het ijzeren campanile geïnterpreteerd. Sainte-Croix gebruikt de afzonderlijke gemapte contour. De gevels, aanzichten en details blijven benaderingen.

De scène gebruikt bestaande Vride-boom- en diermodellen. Plaatsing volgt gemapte habitats, hoogte en afstand tot de weg. Dieren en ongemeten details zijn illustratief. De OSM-wegwanden volgen de gemapte lijnen. Niet-gemeten wandhoogtes zijn geschat. CC0-materiaalkaarten van Poly Haven geven kalksteenslag, bosgrond, muren en asfalt lokaal detail. De herkomst staat in `assets/ventoux-runtime/textures/manifest.json`.

## Reproduceerbaarheid

Gebruik Python met numpy, rasterio, pyproj en shapely. Kies voor elke uitvoer een nieuwe map buiten de openbare build.

```powershell
python tools/ventoux/download_context.py --source assets/ventoux-study/source.json --destination C:\Data\Ventoux\horizon-src --buffer 95000
$inputs = @(Get-ChildItem C:\Data\Ventoux\horizon-src -Filter '*.hgt.gz' | ForEach-Object { '--input'; $_.FullName })
python tools/ventoux/compile_context.py --source assets/ventoux-study/source.json @inputs --output C:\Data\Ventoux\horizon --buffer 95000 --step 200
python tools/ventoux/download_lidar.py --plan assets/ventoux-study/tile-plan.json --destination C:\Data\Ventoux\IGN --batch-size 5 --pause 15 --delay 1 --retries 3
python tools/ventoux/audit_lidar.py --source assets/ventoux-study/source.json --tiles C:\Data\Ventoux\IGN --output C:\Data\Ventoux\audit.json
python tools/ventoux/import_lidar.py --source assets/ventoux-study/source.json --plan C:\Data\Ventoux\tile-plan.json --tiles C:\Data\Ventoux\IGN --output C:\Data\Ventoux\compiled --step 5
python tools/ventoux/download_ortho.py --plan assets/ventoux-study/tile-plan.json --destination C:\Data\Ventoux\ortho
python tools/ventoux/refine_lidar.py --compiled C:\Data\Ventoux\compiled\compiled.json --local C:\Data\Ventoux\IGN --output C:\Data\Ventoux\refined
python tools/ventoux/download_ortho_hd.py --compiled C:\Data\Ventoux\compiled\compiled.json --plan assets/ventoux-study/ortho-hd-plan.json --output C:\Data\Ventoux\ortho-hd
python tools/ventoux/download_context.py --source assets/ventoux-study/source.json --destination C:\Data\Ventoux\context
python tools/ventoux/compile_context.py --source assets/ventoux-study/source.json --input C:\Data\Ventoux\context\N43E004.hgt.gz --input C:\Data\Ventoux\context\N43E005.hgt.gz --input C:\Data\Ventoux\context\N44E004.hgt.gz --input C:\Data\Ventoux\context\N44E005.hgt.gz --output C:\Data\Ventoux\context-compiled --require-full
python tools/ventoux/enrich_bdtopo.py --source assets/ventoux-study/source.json --output C:\Data\Ventoux\building-survey.json --workers 3 --pause 0.3
python tools/ventoux/download_materials.py --output C:\Data\Ventoux\materials
python tools/ventoux/package_runtime.py --horizon C:\Data\Ventoux\horizon --study assets/ventoux-study --compiled C:\Data\Ventoux\compiled --context C:\Data\Ventoux\context-compiled --ortho C:\Data\Ventoux\ortho --materials C:\Data\Ventoux\materials --refined C:\Data\Ventoux\refined --ortho-hd C:\Data\Ventoux\ortho-hd --canopy C:\Data\Ventoux\canopy.json --output C:\Data\Ventoux\runtime-review
```

Controleer de actuele argumenten met `--help`. De downloader hervat gecontroleerde tegels na een onderbreking. Controleer het gebouwrapport en neem het beoordeelde bestand over als `assets/ventoux-study/building-survey.json` voordat de runtime wordt verpakt. De uiteindelijke uitvoer wordt pas na review in de runtime opgenomen.

```powershell
node --test assets/ventoux-study/architecture.test.mjs assets/ventoux-study/road-curve.test.mjs assets/ventoux-study/road-markers.test.mjs assets/ventoux-study/study.test.mjs assets/ventoux-study/context.test.mjs assets/ventoux-study/terrain-style.test.mjs
python -m unittest discover -s tools/ventoux -p 'test_*.py'
node tools/ventoux/verify_runtime.mjs
node tools/build-netlify.cjs
```

## Controlepunten

Beoordeel de top en het uitzicht, het bos, Chalet Reynard en de drie dorpen in beide richtingen. Controleer de echte rijhoogte, afdalingsrichting, bochtremmen, routekeuze, klimaat, trainer en hervatten in de gedeelde Vride-rit. Leg screenshots en prestaties vast. Controleer zichtbare verschillen met echte gevels, bebording, rotsen en de horizon. De visuele vrijgavegrens is 7, met 10 als streefbeeld. Volledige brondekking levert op zichzelf geen beeldscore op.

Voor volgende routes geldt de [algemene landschapsblauwdruk](route-landscape-blueprint.md).

## Eerdere beoordeling van 28 december 2026

De technische kandidaat heeft versie `1.20261228.63` en is gebaseerd op main
`edb2045`. De kandidaat staat op
[`feature/ventoux-lidar-candidate-20261228`](https://github.com/EdwinCycling/Vride/tree/feature/ventoux-lidar-candidate-20261228).
De visuele beoordeling is voorlopig **6/10**. De afgesproken vrijgavegrens is 7.
De routecode blijft daarom buiten main. De technische controles en het beeld
vragen afzonderlijke beoordeling.

- Alle 169 LiDAR- en orthofototegels zijn gecontroleerd. Van de ruwe 0,5 m
  MNT-rasters zijn er 39 lokaal bewaard. De overige 130 zijn in een tijdelijke
  GitHub Actions-taak verwerkt. Bronverwijzingen en hashes staan in de
  afgeleide gegevens. De runtime gebruikt het terrein en rijprofiel op 5 m.
- De geautomatiseerde JavaScript- en Python-tests, de runtimecontrole en de
  openbare Netlify-build zijn geslaagd. In Chrome startte de gebouwde rit met
  een testtrainer en verscheen de Ventoux-scène. De lokale browsertest gebruikte
  een uitgeschakelde cloudverbinding. Een fysieke trainer en alle
  volledige rondes zijn nog niet in een echte sessie gecontroleerd.
- De foto van Chalet Reynard toont een glazen gevel en een terras. Het
  aangrenzende vlak 83907060 is als open terras geïnterpreteerd. De maatvoering
  van de gevel en het terras is deels geschat. Het kleinere bovenlokaal met
  schuin dak en de terrasoverkapping volgen de fotoreferentie. Het grindplein
  voor het terras heeft een geschatte grens en is vrijgehouden van planten.
  De laatste beelden tonen een
  te regelmatige gevel en beperkte diepte in het kale terrein.
- Kleine 3D-kalksteenfragmenten vullen het materiaal op de hoge hellingen aan.
  Hun ligging is deterministisch en illustratief. De hoogte en het wegprofiel
  blijven gebaseerd op de LiDAR-bron.
- Het bos heeft zichtbare herhaling van boomvormen. Gebouwgevels en muren
  missen plaatselijke variatie. Verbeter deze punten en vergelijk de beelden
  opnieuw vanaf vaste standpunten. Controleer ook dat begroeiing en gebouwen
  nergens zweven en dat de top in beide richtingen herkenbaar blijft.
- De wereldverbinding is ontworpen voor Vride. De aansluitingen zijn met
  synthetische gegevens getest. De verbinding heeft geen gemeten geografische
  route of een echt hoogteprofiel.


## Uitwerking van het landschap

De rijscène gebruikt een afgeleid raster van 2 m voor alle 169 corridor-tegels.
De oorspronkelijke IGN MNT-bron heeft 0,5 m resolutie. Bij grotere afstand
gebruikt de renderer grovere niveaus. Het rijprofiel en de klimcategorieën
blijven gebaseerd op de afzonderlijke gemeten rijhoogtes. De 5 m-tegels
blijven beschikbaar als terugval bij het laden. De gecontroleerde 0,5 m
luchtbeelden voor 23 geselecteerde tegels vullen de 2 m-beelden aan.
De indexen in `refined` en `ortho-hd` bewaren de bronhashes en afgeleide hashes.
Bij een onderbreking kunnen onafhankelijke hoogtebatches opnieuw worden opgebouwd
en met `assemble_refined.py` worden gevalideerd.

De gevels volgen de gemapte voetafdrukken en beschikbare IGN-goothoogtes.
De kerken, radarkoepel en het terras hebben eigen modellen. Voor de bovenste
gevel van Chalet Reynard is een rechtgetrokken uitsnede van de foto van sdo216
gebruikt. Zie `assets/ventoux-runtime/NOTICE.md` en `facades.json`.
De plaatsing van fietsen, banken, luiken en straatmeubilair is geïnterpreteerd.
De soorten en bosopbouw volgen een hoogte- en habitatmodel met informatie van
ONF. Individuele bomen en dieren zijn niet ingemeten.

Controleer bij een nieuwe uitvoering de drie beklimmingen en afdalingen,
de aansluitingen van de gesloten rondes en de wereldroute. Bekijk bos, kale
kalksteen, dorpen, Chalet en top in beide richtingen. Leg vast welke tegels
werkelijk geladen zijn en controleer consolefouten en beeldfrequentie.
Een hoge beeldscore vereist beoordeling tijdens het rijden op meer locaties
dan de vaste controlebeelden.

## Vegetatiehoogtes uit LiDAR

De open IGN MNH-tegels leveren hoogte boven het maaiveld op een afgeleid
raster van 2 m. De 169 tegels bevatten samen 844.525 lokale hoogtepieken.
Het bestand `canopy.json` bevat bronverzoeken, controlesommen en aantallen.
De vijfbyte-records in `canopy/*.u40` bevatten celpositie, hoogte in
decimeters en geschatte kroonbreedte. De rijscène haalt de tegels rond de
rijder afzonderlijk op. Ook gebouwen en
andere objecten kunnen hoogtepieken veroorzaken. De renderer gebruikt de
habitatkaarten en sluit weg- en gebouwgebieden uit. De hoogte van een
kandidaat komt uit het raster. De soort, individuele kroonvorm en de exacte
stampositie blijven benaderingen. Bij onvoldoende brondekking gebruikt de
renderer de bestaande habitatverdeling.

Met Python, numpy, rasterio, pyproj en shapely kunnen de batches worden
herhaald. Gebruik een nieuwe uitvoermap buiten de openbare build.

```powershell
foreach ($start in (0..12 | ForEach-Object { $_ * 13 })) {
  python tools/ventoux/import_canopy.py --compiled C:\Data\Ventoux\compiled\compiled.json --output "C:\Data\Ventoux\canopy-parts\batch-$start" --start $start --limit 13
  if ($LASTEXITCODE -ne 0) { throw "Vegetatiebatch mislukt" }
}
python tools/ventoux/import_canopy.py --compiled C:\Data\Ventoux\compiled\compiled.json --parts C:\Data\Ventoux\canopy-parts --output C:\Data\Ventoux\canopy.json
```

Geef bij het verpakken `--canopy C:\Data\Ventoux\canopy.json` mee.
De uitvoer bevat afgeleide kandidaten en herkomstgegevens. De oorspronkelijke
GeoTIFFs blijven buiten de openbare build.

## Releasecontrole 1.20261228.67

De drie beklimmingen en afdalingen, gesloten rondes en de aansluiting op de wereldroute zijn getest met synthetische rijdersgegevens. De hoogteprofielen gebruiken IGN LiDAR en de rijscène laadt de vegetatietegels afzonderlijk. De wereldverbinding buiten het ingemeten gebied is een ontworpen verbinding.

Controlebeelden zijn gemaakt in bos, bij het kale topgebied en bij Chalet Reynard. De visuele beoordeling ligt rond 7/10. De vorm van het terrein en de route zijn herkenbaar. Gevels buiten de gedocumenteerde uitsnede, boomsoorten, losse rotsen en inrichting zijn deels geïnterpreteerd. Een score 9/10 is nog niet aangetoond. Een volgende kwaliteitsronde vraagt vooral meer plaatselijke gevelreferenties en een rijkere weergave van de kalksteen en begroeiing. Controleer ook tijdens het rijden op echte hardware.

De laatste materiaalronde gebruikt de bestaande Vride-rotsfoto voor steile, kale kalksteen, voegt gegroepeerde ondergroei bij boskronen toe en verbetert glas en contactschaduw bij voertuigen. De losse stenen, ondergroei en parkeerplaatsen blijven geïnterpreteerd.

### Schaduw onder de boomkronen

De runtime rasteriseert de gemeten LiDAR-kronen op vier hoogtes. De actuele zonrichting projecteert deze gegevens op het terrein, met afstandsvervaging en een zachte tegelrand. De schaduw is een benadering en volgt de gemeten boomkronen. De werkelijke soort en kroonvorm blijven deels geschat.

Bij herkenningspunten krijgen kerkzijgevels waar zichtbaar rondboogvensters. Plaatsing en maatvoering buiten de ingemeten voetafdruk zijn geïnterpreteerd. Korte voorgevels krijgen eveneens een deur met panelen en beslag.

## Begroeiing en terreinovergangen

De rijscène gebruikt begrensde kubische interpolatie voor het middengebied en de verre horizon. De hoogte van de rijder en de klimcategorieën blijven gebaseerd op het gemeten rijprofiel. Buiten de gedetailleerde corridor verschijnen gegroepeerde, vereenvoudigde bosvormen als interpretatie van het achtergrondlandschap.

De bestaande boomcollectie is uitgebreid met afgeronde kronen, vertakte naaldbomen, variatie in ondergroei en lage gras- en kruidenvormen. Begroeiing volgt landgebruik, hoogte, helling en de beschikbare LiDAR-kandidaten. Op de kale top blijven alleen verspreide lage planten en kleinschalige, met de helling uitgelijnde stenen over. Vogels en hazen volgen habitatgebonden, illustratieve ankers. Individuele soorten en dieren zijn niet door LiDAR vastgesteld.

Bij een ontbrekende buur wordt een 90 m brede overgang naar het achtergrondoppervlak opgebouwd. Het achtergrondmateriaal laat ruimte voor deze strook. Zodra de buur binnen is, verdwijnt de strook. Dit beperkt zichtbare verticale tegelwanden tijdens het laden. Controleer bij een volgende uitvoering ook op kleine scheurtjes tussen twee verschillende detailniveaus.

De beeldcontrole omvat bos, splitsing, Chalet Reynard, maanlandschap en finish. De beelden zijn uit de WebGL-scène gemaakt. Gebouwen en individuele vegetatie blijven deels geïnterpreteerd. De 9/10-doelstelling vraagt beoordeling tijdens het rijden en op de hardware van de gebruiker.

Voer de controles uit met `node --test tools/ventoux/landscape-ecology.test.mjs assets/ventoux-study/provence-trees.test.mjs`, `node tools/ventoux/verify_runtime.mjs` en `node tools/build-netlify.cjs`. De runtimecontrole verifieert het manifest en de bronbestanden voor de publieke build.

### Selectie van de losse Ventoux-trajecten

De drie beklimmingen en drie afdalingen zijn afzonderlijk te vinden met de zoekterm Mont Ventoux of het land Frankrijk. Kies Klimmen of Afdalingen voor de gewone rit. Tijdmeting kan apart worden aangezet. De categorie in de klimdetails volgt de Vride-berekening op basis van afstand en hoogteverschil uit het IGN-profiel. Dit is geen officiële wedstrijdcategorie. In combinatieroutes krijgt elk volledig klimtraject een eigen segment met begin- en eindafstand.

### Landschap in de routebibliotheek

De landschapsindex gebruikt OSM-vlakken en herkenningspunten binnen 120 m van de weg. Elke sectie van maximaal 200 m krijgt kenmerken voor bos, reliëf, rots, open land, bebouwing en erfgoed. Het lokale IGN-profiel levert de hellingsindicatie. De index schat het zichtbare landschap en is geen veldmeting of score voor beeldkwaliteit. Ontbrekende dekking blijft leeg.

Genereer de index met node tools/ventoux/build_landscape_catalogue.mjs en controleer wijzigingen met dezelfde opdracht plus --check. De route-informatie vermeldt de bronnen en de ontworpen wereldverbinding.

## Aanvullende beeldcontrole van bos, splitsingen en kalksteen

De Ventoux gebruikt de bestaande Vride-bibliotheek met 16 bomen, 9 struiken en 5 grassoorten. De lokale selectie gebruikt onder meer eik, beuk, ceders, dennen, sparren, zilverspar, meidoorn, jeneverbes, hazelaar, brem, kornoelje en sleedoorn. De werkelijke soort per boom is niet gemeten. De selectie volgt hoogte, habitat en samenhangende variatie.

De plaatsing bewaart de draaiing en diepte van de bestaande LiDAR-kandidaten. Op middellange en verre afstand worden vereenvoudigde versies van de botanische modellen gebruikt. Kruisingen hebben afgeronde, aflopende trottoirbanden. Op kale kalksteen voegt de renderer lage gesteentebanken en fijn reliëf toe. Het gemeten rijprofiel blijft ongewijzigd.

De tests staan in tools/ventoux/natural-surfaces.test.mjs. Controleer de runtime met node tools/ventoux/verify_runtime.mjs en bouw de openbare site met node tools/build-netlify.cjs. Beelden zijn afkomstig uit de WebGL-scène. De doelwaarde 9/10 blijft afhankelijk van beoordeling tijdens een volledige rit op de eigen hardware.

## Vrijgavecontrole Mont Ventoux 2026-12-29

De eigen collectie Mont Ventoux bevat de elf bestaande routes en verbindingen.
De drie volledige beklimmingen en afdalingen zijn te vinden onder Bédoin,
Malaucène en Sault. Daarnaast zijn er achttien afzonderlijke delen, drie
per richting en zijde. De delen zijn op bestaande wegprofielen begrensd.
Bédoin en Sault gebruiken de aansluiting bij Chalet Reynard als tweede grens.
Bij Malaucène zijn de tussenpunten gekozen op de afstand langs de weg.
De delen zijn niet noodzakelijk even lang. De afstand in de naam van een
tussenpunt wordt vanaf de voet van die zijde gemeten.

De volledige beklimmingen hebben de door Vride berekende categorie HC. De
deelklimmen hebben hun eigen categorie op basis van afstand en netto
hoogteverschil. Dit zijn Vride-categorieën. De afdalingen hebben geen
klimcategorie. Een deel gebruikt dezelfde gemeten geometrie, rijhoogte en
helling als het volledige traject. De uitsnede voegt geen nieuwe weg toe
aan het vrijrijdende wereldnetwerk.

De controle gebruikt de routebibliotheek en de gedeelde wereldrij-engine.
Het resultaat per route en per landschapskenmerk staat in
ventoux-ride-audit.json. Genereer dit opnieuw met
node tools/ventoux/ride-audit.mjs --write.
De controle rijdt alle 29 keuzes in stappen van 25 meter, controleert
alle aansluitingen en vergelijkt de positie met de oorspronkelijke weg.
De getekende verbinding met de wereldroute wordt in beide richtingen
doorlopen. Landschapskenmerken kunnen overlappen. Hoogtemeters per
kenmerk zijn berekend uit de eindpunten van de betreffende secties en
kunnen lokale stijgingen binnen zo'n sectie missen.

Het bos gebruikt bestaande soortenmodellen op meerdere afstanden. De
kroonvarianten en ondergroei volgen het habitat. De kalksteen bevat
doorlopende verweerde banken met geleidelijke randen. Daglicht voor deze
scène is deels geneutraliseerd om de lichte kalksteen en het grijze asfalt
leesbaar te houden. De gedeelde terrasobjecten leveren herbruikbare
tafels en stoelen bij de gemapte horeca. Gevels en terrasopstelling blijven
deels geïnterpreteerd. Het landschap op middellange en verre afstand
gebruikt de bestaande hoogtebronnen en detailovergangen.

De automatische controles en WebGL-beelden meten geen fysieke trainer,
beeldfrequentie op de gebruikershardware of onafhankelijke beeldscore.
De score 9/10 blijft een visuele beoordeling tijdens een volledige rit.

De gemapte kruispunten gebruiken een gedeeld oppervlak met afgeronde
aansluitingen en een geleidelijk aflopende berm. Wegbermen en voetpaden
zakken bij de aangrenzende rijbaan weg. Dit verandert het gemeten rijprofiel
en de toegestane rijrichtingen niet. Controleer ook een kruising met wegen
die dicht naast elkaar lopen zonder een knoop te delen.

Leg de vijf beelden opnieuw vast met
`python tools/ventoux/capture-ride-frames.py --output <map>`.
De test gebruikt Chrome, Playwright en een gesimuleerde trainer. De beelden
komen uit de echte Vride WebGL-renderer. Bij Chalet en de finish is de
kijkrichting voor de opname ingesteld. De uitvoer bevat de kijkpunten en
hoogtes. Controleer de routekiezer met
`python tools/ventoux/test-route-picker.py`.

Kleine kalksteenfragmenten verdwijnen geleidelijk met afstand. Een vergelijking
van WebGL-beelden met en zonder fragmenten liet zien dat vooral de kleinste
stenen donkere spikkels veroorzaakten. Doorlopend gesteentereliëf en materiaal
blijven zichtbaar op middellange en verre afstand.
