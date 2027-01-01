# Vride blauwdruk voor echte routes en landschappen

## Werkwijze voor iedere nieuwe route

Deze startprocedure is leidend voor nieuwe routes. De bestaande hoofdstukken en de Ventoux-studie blijven beschikbaar voor de technische uitwerking. Gebruik de actuele `main` als bron van waarheid voor beschikbare modellen, materialen en tests. De blueprint beschrijft de werkwijze. Een aanwezig model bewijst nog geen veilige, zichtbare plaatsing op een route.

Gecontroleerd tegen `main` op 31 december 2026, commit `760c5bd55da08b29ca99140aa6f676fd37ad4709`. Controleer bij de start opnieuw de actuele commit en inventaris. Zie ook [de gedeelde plaatsingsengine](race-placement-integration.md), [de native controle](race-placement-native-review.md), [routeleven](AI-routeleven.md), [dorpsobjecten](AI-dorpsobjecten.md) en [koersobjecten](AI-koersobjecten.md).

### 1. Begin met een routeplan

Leg vóór het modelleren het gebied, land, route-ID, bronversies, licenties, rijrichtingen, afstand, start, finish, gedeelde wegdelen en gewenste combinaties vast. Geef iedere klim een naam, voet, top, lengte, hoogteverschil en categorie uit het rijprofiel. Leg voor elk los deel de bronafstand en begin- en eindpunten vast. Hergebruik de oorspronkelijke weg en hoogte bij deeltrajecten. Controleer toegangsregels en verbindingen in beide toegestane richtingen.

Kies per sectie de bronstatus **gemeten**, **gemapt**, **afgeleid** of **ontworpen**. Noteer bron-URL, datum, resolutie, projectie, verticale referentie, dekking en onzekerheid. Gebruik een ontworpen verbinding alleen als die als zodanig herkenbaar is. Bij ontbrekende hoogte of een ongeldige aansluiting blijft de sectie buiten de vrijgave.

### 2. Inventariseer de componenten vóór je iets bouwt

| Behoefte | Begin bij deze bestaande onderdelen | Controleer vóór hergebruik |
|---|---|---|
| Bomen, struiken en gras | [flora-library.mjs](../assets/flora-library.mjs), de lokale flora-packs, [landscape-habitats.js](../assets/landscape-habitats.js) en [roadside-detail.mjs](../assets/roadside-detail.mjs) | Standplaats, seizoen, hoogte, leeftijd, dekking, eigendom van bestaande beplanting en detailovergang. Gebruik soortnamen en actuele packinhoud uit de bron. |
| Dieren en publiek | [wildlife-studio.mjs](../assets/wildlife-studio.mjs), [spectator-studio.mjs](../assets/spectator-studio.mjs), [placement-wildlife.mjs](../assets/landscape-objects/placement-wildlife.mjs) | Regionale soortkeuze, veilige ruimte en animatie. Een dier is zonder waarnemingsbron een ontwerpkeuze. |
| Boerderijen, gevels en herkenningspunten | [landscape-homestead.js](../assets/landscape-homestead.js), [landmark-models.mjs](../assets/landmark-models.mjs), [landscape-road-landmarks.mjs](../assets/landscape-road-landmarks.mjs), [Herriot-manifest](../assets/landscape-objects/herriot/manifest.json) | Werkelijke voetafdruk of expliciet ontworpen locatie, functie, schaal, dak, voorgevel en toegang. Historische modellen moeten bij de periode passen. |
| Dorpsplein en terras | [village-kit.mjs](../assets/landscape-objects/village-kit.mjs), [landscape-cafe-furniture.mjs](../assets/landscape-cafe-furniture.mjs) | Bank, bloemen, fontein en schaduw alleen bij passende plekken. Een parasol vereist een bestaande open tafel en vrije loopruimte. |
| Koers, klimborden en routeleven | [race-kit.mjs](../assets/landscape-objects/race-kit.mjs), [race-placement-planner.mjs](../assets/landscape-objects/race-placement-planner.mjs), [route-life.mjs](../assets/landscape-objects/route-life.mjs) | Controleer route, passage, klim- of sprintstation en finishdoel. Voor vaste klimstenen onderscheid je echte gedocumenteerde bebording en virtueel berekende borden. |
| Water, brug en wegmeubilair | [world-cut-banks.js](../assets/world-cut-banks.js), [route-life.mjs](../assets/landscape-objects/route-life.mjs), [ride-surface.js](../assets/ride-surface.js) | Gebruik bestaande water- en brugeigenaren. Een voetbrug vereist twee bewezen oevers en aansluitingen. Een beekmodel bewijst geen bestaande waterloop. |

Noteer per behoefte **bestaand en gebruikt**, **bestaand maar niet passend**, **kandidaat zonder plaatsingsbewijs** of **ontbreekt**. Zoek ook in de routespecifieke eigenaar voordat een generieke laag wordt toegevoegd. Een bestaand model in de bibliotheek kan voor een bepaalde route terecht onzichtbaar blijven.

Bij een echt ontbrekend onderdeel maak je een korte overdracht voor Astra of de modelbouwer met functie, regio en periode, bron en rechten, afmetingen in meters, lokale voorkant, bevestigingspunten, materiaalafwerking, detailstanden en gewenste animatie. Registreer een nieuw herbruikbaar model bij de bestaande eigenaar en test het in een tweede scène. Bouw alleen aanvullingen die de bestaande bibliotheek niet levert.

### 3. Bouw ondergrond en weg als samenhangende lagen

| Laag | Aanpak en controle |
|---|---|
| Hoogte en terrein | Haal LiDAR of ander passend terreinmodel hervatbaar in kleine batches op. Valideer projectie, nodata, randen, dekking en hashes. Bewaar gemeten monsters en afgevlakt rijprofiel apart. Meet hoogte en helling per rijlijn. Gebruik afzonderlijke grovere brondata voor midden- en verre bergen. |
| Weggeometrie | Bepaal breedte, rijlijn, verkanting, boogstraal, kruisingen, niveauverschillen, berm en afwatering uit beschikbare bronnen. Rond knikken af met behoud van gedeelde aansluitpunten. Controleer beide banden op de werkelijk gerenderde wegdriehoeken. |
| Wegafwerking | Onderscheid asfalt, verweerd asfalt, klinkers/kasseien, vast grind of losse steenslag en beton. Kies het materiaal per fysiek wegdeel en leg bron en schaal vast. Gebruik alleen ondersteunde afwerkingen. [Regionale afwerking](regional-road-materials.md) en [world-road-materials.js](../assets/world-road-materials.js) tonen onder meer witte kalksteen en Parijse keien. |
| Berm en bermovergang | Laat gras, aarde, grind en steen aansluiten op de rand van het wegdek. Gebruik gevarieerde fijne materialen dichtbij en doorlopende terreinstructuur verder weg. Behoud terreincontact en controleer kruisingen, op- en afritten, randen en tegelovergangen. Zie [bermmaterialen](verge-materials.md) en gebruik de toepasselijke route-eigenaar. |
| Habitat en landgebruik | Combineer gemapte percelen en hoogte met regionale soorten en uitsluitingsmaskers. Kies boomgroepen, struiken, gras, open plekken en kale rots op standplaats. Controleer voeten, kronen, schaduw en de overgang naar de verre weergave. |

Afwerkingen zijn in de bestaande regionale weglaag een visuele eigenschap. Verander routeafstand, profiel, contact of trainerweerstand alleen via de daarvoor bedoelde rij-engine en onderbouw een eventuele fysieke wijziging afzonderlijk. Houd kleuren, korrelgrootte, ruwheid en materiaalovergangen realistisch. Een smalle weg met kasseien krijgt een eigen breedte- en materiaalcontrole. Losse steentjes langs de berm betekenen geen grindweg.

Voor geïnterpreteerde terreinaanvulling geldt een begrensde overgang naar de bron. [De Vlaamse corridor](../assets/flanders-corridor-terrain.mjs) is een voorbeeld van een synthetische terreinaanvulling. Het model vormt geen ingemeten terrein en verandert de bronrijlijn niet. Houd die herkomst zichtbaar in de overdracht.

### Begroeiing, percelen en afstand

Begin bij de fysieke eigenaar van bestaande bomen en percelen. De [flora-inventaris](world-flora-owner-inventory-20261227.md) laat zien waar een eigen routeplan, gemapte boom of regionaal bos al verantwoordelijk is. Voeg daar geen tweede generieke laag overheen. Kies uit de werkelijk beschikbare soorten, leeftijd en groeivorm die bij bodem, hoogte, seizoen en regio passen. Laat open velden en zicht op de horizon vrij waar de bron dat vraagt.

Gebruik dichtbij de gedeelde 3D-modellen. Controleer op middelgrote afstand kroonvorm, kleur en lichtreactie van de bestaande bron, en op grote afstand het silhouet en de begroeiingsgrens. Een vervangende weergave behoudt dezelfde positie, schaal, rotatie, kleurvariatie en identiteit. Houd de oorspronkelijke weergave beschikbaar als een vervanging niet laadt. Test de overgang al rijdend, in beide richtingen en bij wisselen van grafisch detail. Controleer dat eerdere plaatsingsbesluiten en terreineigenaars gelijk blijven.

Plaats veldmuren, hagen en afrasteringen als samenhangende grenzen met doorgangen voor bestaande erven. Meet over de hele lengte bodemcontact, afstand tot de weg en conflicten met water, bomen en toegang. Plaats grazende dieren pas nadat de omsluiting is goedgekeurd en controleer hun zichtbaarheid en beweging vanuit de echte rijcamera. De [veldgrenzen](herriot-pasture-boundaries-20261231.md) en [Wensleydale-weide](herriot-wensley-enclosure-20261231.md) laten zien hoe een ontworpen landschap met afzonderlijke controles wordt onderbouwd.

Gebruik Blender of de bestaande bak- en exportscripts voor nieuwe modellen en texturen wanneer de bibliotheek tekortschiet. Leg schaal, oorsprong, materiaal, bronrechten en detailstanden vast. Vergelijk bij nieuwe vegetatie de gerenderde kleuren en vormen met de bestaande modellen. De [bermmaterialen](verge-materials.md) en [boomweergaveproef](herriot-tree-mid-lod-20261231.md) beschrijven voorbeelden en beperkingen van deze aanpak.

### 4. Plan objecten in één gedeelde fysieke ruimte

1. Gebruik [placement-runtime.mjs](../assets/landscape-objects/placement-runtime.mjs) en [placement-coordinator.mjs](../assets/landscape-objects/placement-coordinator.mjs) met de echte route-, terrein- en scène-eigenaren. Lever bestaande objecten, weg, water, paden, gebouwen en bevestigde locaties als invoer. [placement-context.mjs](../assets/landscape-objects/placement-context.mjs) vertaalt passende bronnen naar kandidaten.
2. Meet via [placement-engine.mjs](../assets/landscape-objects/placement-engine.mjs) het gedraaide grondvlak, bodemcontact, reliëf, afstand tot de weg en vrije loopruimte. Controleer zichtlijnen vanuit beide richtingen, deuren, uitritten, bochtzicht en bestaande reserveringen. Een ontbrekende meting of conflict leidt tot afwijzing met reden. Verzwak de beveiliging niet om meer objecten te plaatsen.
3. Laat koers, dorp, routeleven en fauna dezelfde fysieke index gebruiken. Geef oudere en routespecifieke eigenaars voorrang. Een terras, bos, markt, boomgaard of passage moet uit de bron of een expliciet ontworpen locatie volgen. Gebruik lange rustige stukken en varieer aantallen en afstanden per habitat.
4. Houd per fysieke plek stabiele ID, station, kant, variant, animatiezaad en materiaalidentiteit bij. Maak het plan vóór het opdelen in tegels. Bij omkeren of volgende rondes blijven objecten op dezelfde plek. Wedstrijdobjecten volgen het juiste doel en de juiste passage. Een open rit heeft geen fictieve finish. De drie teckels komen hoogstens eenmaal per geschikte rit achter het hek.
5. Bouw alleen zichtbare objecten binnen bereik via [placement-stream.mjs](../assets/landscape-objects/placement-stream.mjs). Behoud aantallen, identiteit en `finishId` bij detailwissels en batches. Ruim uitgeladen objecten op. Controleer dat de nabije en verre modellen dezelfde voetafdruk houden.

Houd drie uitkomsten uit elkaar. Een bibliotheekmodel kan beschikbaar zijn, een plaatsing kan worden goedgekeurd en een model kan daadwerkelijk zichtbaar zijn in de rij-engine. Rapporteer per locatie de beslissing en reden. Forceer geen afgewezen object of verplaats geen timinglijn om een decoratie mogelijk te maken.

### 5. Maak de route vindbaar en speelbaar

Selecteer afgeleide tijdritten bewust: maximaal 25 Vlaamse afgeleiden, geen onbegrensde combinaties over alle paden. De gedeelde generatie stopt bij 256 gegenereerde records of 200.000 zoekstappen; de publieke build stopt vóór publicatie bij meer dan 300 trial-records. Een geplande uitbreiding vereist een expliciete review van de catalogus, niet stilzwijgend afkappen. Bestaande opgeslagen combinatie-ID’s blijven apart opvraagbaar.

Koppel de route via stabiele ID's aan de bestaande wereldgraaf, routecollectie, landenfilter en routekiezer. Controleer namen, afstanden, profiel, klimcategorie en deeltrajecten. Markeer gemeten en ontworpen aansluitingen. Test losse klimmen, afdalingen, dalwegen, rondes, combinaties en wereldverbindingen in beide toegestane richtingen.

Controleer de echte rij-engine met een testtrainer. Meet aansluiting in positie, hoogte en raaklijn, contact van beide wielen, bochtgedrag, snelheid en weerstand op stijgen en dalen. Test pauze, hervatten, uitrijden en afsluiten. Een gesimuleerde trainer bewijst geen fysieke Bluetooth-koppeling.

### 6. Verifieer beeld, dekking en prestaties

- Maak beelden vanuit de echte rijcamera op vaste locaties in bos, open terrein, splitsing, dorp, herkenningspunt en finish. Leg rijrichting, station, geladen tegels en camera vast. Controleer zowel normale rijrichting als gerichte detailbeelden op korte, middel- en lange afstand.
- Test met de echte gerenderde bodem en objecteigenaars. Controleer lage en hoge detailstand, omkeren, herhaalde rondes, tegelgrenzen, bewegende onderdelen en zichtbare botsingen. Leg afgewezen locaties en open plekken vast.
- Meet plant- en objectdekking, laadtijd, planningsduur, draw calls en frametijd afzonderlijk. Vergelijk met dezelfde scène en instellingen vóór de wijziging. Een synthetisch testterrein of stilstaand beeld bewijst geen volledige rit of stabiele beeldsnelheid.
- Een score vanaf 7 vraagt een bruikbare complete rit en representatieve visuele beoordeling. Het doel 9 vraagt controle tijdens het rijden op de doelhardware. Noteer beperkingen en openstaande controles. Geen score op basis van aantallen alleen.

### 7. Controleer en draag over

Voer de relevante projecttests uit, waaronder bij plaatsingen `node --test tools/placement-integration.test.mjs tools/placement-geometry.test.mjs tools/placement-routes.test.mjs tools/placement-stream.test.mjs`. Gebruik voor oppervlakte en flora ook de toepasselijke `tools/ride-surface.test.mjs` en `tools/flora-library.test.mjs`. Bouw met `node tools/build-netlify.cjs`. Controleer dat brondata, rechten en alleen toegestane runtimebestanden in de publieke build zitten.

Leg in de overdracht vast welke bron en eigenaar per sectie gebruikt zijn, welke objecten werkelijk zichtbaar waren, welke locaties zijn afgewezen, welke controles geslaagd zijn en wat nog ontbreekt. Controleer vóór integratie opnieuw de actuele `main` en behoud wijzigingen van andere bouwers. Volg `AGENTS.md` voor versie, cache en publicatie wanneer de route zelf verandert. Controleer na publicatie de Netlify-commit en zichtbare versie.

Gebruik per sectie deze overdrachtstabel. De velden zijn een werkafspraak, geen nieuw runtimeformaat.

| Veld | Vastleggen |
|---|---|
| Route en sectie | Route-ID, sectie-ID, richting, begin- en eindstation, aansluitende secties |
| Bron en terrein | Bron, datum, resolutie, referentiestelsel, hoogtereferentie, dekking en onzekerheid |
| Weg en ondergrond | Breedte, boog, materiaal, berm, fysieke eigenaar en profielcontrole |
| Object en habitat | Bestaand modelpad, regio, seizoen, voetafdruk, plaatsingsbesluit en reden |
| Bewijs | Rijcamera en station, beide richtingen, detailstand, metingen, tests en open punten |

### Voorbeeld van toepassing op Vlaanderen

Controleer voor een route met Oude Kwaremont en Paterberg de werkelijke volgorde, afzonderlijke klimstations, helling, breedte en materiaal per wegdeel. Gebruik het bronprofiel en de bestaande route-eigenaar. Controleer de kasseien en de aansluiting op het asfalt op de juiste plek. Houd eventuele ontworpen terreinaanvulling gescheiden van gemeten gegevens. Plaats borden en gebouwen alleen op onderbouwde locaties. Test beide richtingen en de losse beklimmingen. Zie [de Vlaamse plaatsingscontrole](flanders-shared-finish-placement-proof-20261230.md) voor een bestaand voorbeeld van veilige goedkeuring en afwijzing. Dit is een werkwijze voor een volgende route en geen nieuwe routevrijgave.


## Startlijst voor een nieuwe route

Gebruik deze volgorde bij een volgende berg, kust of stad. De hoofdstukken hieronder bevatten de uitwerking.

| Stap | Leg vast of lever op |
| --- | --- |
| 1. Gebied kiezen | Routenaam, land, regio, start en finish, gewenste rijrichtingen, klimmen en combinaties. Maak een kaart van de wegcorridor en zichtsectoren. |
| 2. Bronnen toetsen | Beschikbare hoogte-, weg-, gebouw-, landgebruik- en beelddata met URL, licentie, datum, resolutie, hoogtereferentie en dekking. Markeer ontbrekende gegevens. |
| 3. Hoogte ophalen | Maak een tegelplan en download hervatbaar in kleine batches. Controleer hashes, projectie, dekking en tegelranden. Bewaar gemeten en afgevlakt rijprofiel apart. |
| 4. Wegen bouwen | Maak gerichte wegdelen en knooppunten, controleer bochten, kruisingen, hellingen en toegangsregels. Bereken klimcategorieën uit het rijprofiel. |
| 5. Landschap bouwen | Gebruik terrein, orthofoto's en passende Vride-modellen voor flora en fauna. Controleer gevels, herkenningspunten, rotsen en de horizon. Label schattingen. |
| 6. Vride aansluiten | Koppel routebibliotheek, landfilter, klimdetails en wereldgraaf via stabiele route-ID’s. Controleer aansluitingen en rijrichtingen. Markeer ontworpen verbindingen. |
| 7. Controleren | Test beide richtingen, lussen, trainer, wind en bochten. Leg beelden van bos, splitsing, bebouwing, open terrein en finish vast. Meet laadtijd en prestaties. |
| 8. Vrijgeven | Controleer bronrechten, publieke build, manifest en ontbrekende tegels. Leg beeldscore, beperkingen, tests, commit en versie vast. Integreer op de actuele `main` volgens de afspraken in `AGENTS.md`. |

De scripts in `tools/ventoux` en de bestanden in `assets/ventoux-study` zijn voorbeelden voor die regio. Controleer bij een nieuwe route de invoer, projectie, bronnen en uitvoerpaden en pas de scripts waar nodig aan. De [Ventoux-studie](ventoux-study.md) bevat de concrete opdrachten. Een nieuwe regio is nog geen automatische eenstapsimport.

## Tegels afzonderlijk laden

Gebruik voor grote vegetatiebestanden een kleine index en laad alleen de
tegels rond de rijder. Bewaar per tegel de bron, begrenzing, resolutie,
dekking, aantal records en controlesom. Val bij ontbrekende tegels terug op
de gedocumenteerde habitatverdeling. Controleer de bestanden bij de openbare
build en test de terugval. De Ventoux gebruikt hiervoor `pack_canopy.py` en
`canopy-data.mjs`. De 2 m-hoogtepieken komen uit IGN MNH. De kroonbreedte
en soort blijven schattingen. Een hoogtepiekenbestand kan ook gebouwen en
andere objecten bevatten. Gebruik kaartmaskers om die te verwijderen.

Gebruik recente, rechtmatig beschikbare referentiefoto's voor herkenbare
plaatsen. Controleer de richting van de gevel, de ligging van de rijbaan,
parkeerplaatsen en de omgeving op gegeorefereerd beeld. Leg vast welke
onderdelen uit foto of meetgegevens komen en welke zijn geïnterpreteerd.

## Aanvulling uit de Ventoux-proef

- Gebruik voor Franse gebouwen naast OSM-contouren de open [IGN BD TOPO](https://www.data.gouv.fr/datasets/bd-topo-r). De WFS-laag `BDTOPO_V3:batiment` levert onder meer goothoogte, maximale dakhoogte, maaiveldhoogte en gebruik. Bewaar het IGN-objectnummer en de overlapscore. Koppel alleen contouren met voldoende overlap en laat ontbrekende waarden herkenbaar geschat.
- De Ventoux-koppeling leverde 3.310 overeenkomsten op 4.277 OSM-gebouwen op. Voor 3.278 gebouwen is een IGN-goothoogte beschikbaar. Controleer opvallende gebouwen en adressen afzonderlijk. Overlap bewijst geen correcte gevel of bedrijfsnaam.
- Gebruik foto-gebaseerde materiaalkaarten met aantoonbare rechten. De proef gebruikt CC0-texturen van [Poly Haven](https://polyhaven.com/) voor kalksteenslag, bosgrond, natuursteen en asfalt. Bewaar de download-URL, licentie en SHA-256 per bestand. Meng dichtbij fijn materiaal met de geogerefereerde orthofoto. Controleer herhaling, kleur, glans en schaal in een rijdende scène.
- Hergebruik de bestaande Vride-soortenbibliotheek en de volumetrische boomvormen. Plaats bomen volgens het gemapte habitat en varieer de dichtheid, hoogte en vorm. Gebruik een detailniveau dicht bij de rijder en een goedkoper volumetrisch niveau verder weg. Controleer dat beide niveaus op dezelfde plek staan.
- Leg per gebouw vast welke onderdelen gemeten zijn. Goothoogte en een uit dak- en maaiveldhoogte afgeleide dakstijging leveren geen gemeten dakvorm. Controleer gevels, reclame, terrassen en straatmeubilair met rechtmatig beschikbare referenties. Publiceer geen straatfoto's zonder passende rechten.
- Geef een beeldscore pas na inspectie van vaste camerastandpunten op de top, in bos, dorpen en op de helling, omhoog en omlaag. Controleer het zichtbare bergreliëf, bronuitlijning, schaduwen en overgang tussen detailniveaus. Test daarna de echte Vride-rit met trainer, routekeuze, klimaat en wereldverbinding.
- Gebruik voor de verre horizon een afzonderlijk grover hoogteraster. De Ventoux-proef gebruikt naast het 100 m contextgrid een SRTM-grid van 200 m tot circa 95 km rond de routes. Het heeft 96,28% dekking binnen de rechthoek. Laat ontbrekende gebieden leeg en documenteer de hoogtereferentie. Controleer horizon, atmosferische waas en overgangen vanaf de top in meerdere richtingen.

## Doel

Deze werkwijze geldt voor nieuwe bergen, kustwegen, steden en gecombineerde routes. Mont Ventoux is de eerste uitgewerkte toepassing en staat sinds versie `1.20261229.10` op `main`. Zie de [studie](ventoux-study.md) voor de bronnen, controles en resterende beperkingen. De beeldscore 9/10 vraagt nog beoordeling tijdens een volledige rit op de eigen hardware.

De gewenste beleving is een herkenbare, vloeiende 3D-rit met het detailniveau dat Edwin aan Panoroad ontleent. De vrijgavegrens van 7 is een menselijke beeldbeoordeling met technische controles. Het streefbeeld is 10. De referentie is [Panoroad](https://bikecontrol.app/blog/bikecontrol-8-4-panoroad-own-terrain/). Gebruik geen beschermde modellen, texturen of beelden van die toepassing.

## 1. Gebied en selectie

- Leg de naam, het land, het gebied, de kaartprojectie en de bronversies vast. Noteer de echte startpunten, toppen, dorpen, kruisingen en toegangswegen.
- Maak afzonderlijke beklimmingen en afdalingen. Verbind de voetwegen tot gesloten lussen. Leg een meervoudige ronde vast als geordende lijst van gerichte wegdelen.
- Bewaar de echte wegvolgorde en toegestane rijrichtingen. Controleer eenrichtingsverkeer, toegang, seizoensbeperkingen, bruggen, tunnels en kruisingen op verschillende niveaus.
- Controleer de route op onderbrekingen, onbedoelde terugkeer, scherpe hoeken en zelfkruisingen. Scheid een herkenbare echte verbinding van een ontworpen virtuele verbinding.
- Maak elke route vindbaar op naam, land, regio en collectie. Toon het juiste type, de afstand en de beschikbare klimgegevens. Test selectie en starten in beide richtingen.

## 2. Bronnen en rechten

| Gegevens | Voorkeursbron | Controle |
| --- | --- | --- |
| Weg en bebouwing | OpenStreetMap, gemeentelijke open data | Datum, tags, geometrie, ODbL en bronvermelding |
| Hoogte | Nationale LiDAR of ander openbaar terreinmodel | Resolutie, projectie, verticale referentie, dekking, datum en licentie |
| Verre horizon | Grover openbaar hoogtemodel | Volledige zichtsector, consistent hoogtedatum en naden |
| Gebouwen | Open contouren, hoogte en dakdata | Herkomst per hoogte, dak en gevel |
| Beeld | Open orthofoto's en rechtmatig beschikbare straatbeelden | Gebruiksrechten, actualiteit en vereiste attributie |
| Flora en fauna | Bestaande Vride-bibliotheek en lokale habitatdata | Plaatsing, seizoen, herkomst en visuele schaal |

- Registreer per bron de URL, licentie, datum en controlesom. Bewaar ruwe downloads en werkbestanden buiten Git en buiten de openbare build.
- Maak onderscheid tussen gemeten gegevens, kaartgegevens, afgeleide gegevens en artistieke interpretaties. Een grondmodel levert geen dak- of boomhoogte.
- Voor OSM-afgeleide databases gelden ODbL-verplichtingen. Leg vast hoe de benodigde bron of afgeleide database beschikbaar wordt gesteld. Controleer beeldrechten afzonderlijk.
- Zet geen persoonsgegevens of onnodige gegevens van bezoekers, woningen of voertuigen in de openbare assets.

## 3. Hoogte in kleine batches

1. Bepaal de corridor rond de wegen en de benodigde zichtsectoren. Genereer een lijst van tegels met unieke sleutel, grenzen en officiële downloadverwijzing.
2. Haal tegels achtereenvolgens op in kleine batches. De Ventoux-downloader gebruikt standaard vijf tegels per batch, een pauze van 15 seconden en één seconde tussen tegels. Verhoog de snelheid alleen als de bron dit toestaat.
3. Bewaar een tijdelijk bestand tijdens de overdracht. Controleer TIFF-signatuur en lengte, schrijf daarna atomair weg. Leg de SHA-256 en bronverwijzing vast. Sla bestaande geldige tegels over.
4. Herhaal tijdelijke fouten met begrensde wachttijd. Rapporteer permanente fouten en ontbrekende tegels. Een herstart gebruikt de bestaande bestanden.
5. Controleer bij import de rasterprojectie, resolutie, grenzen, bandtelling, nodata en controlesommen. Controleer alle wegmonsters. Laat een route met ontbrekende rijhoogte buiten de vrijgave.
6. Leg dekking per wegdeel, route en zichtsector vast. Controleer naden tussen tegels en hoogteverschillen tussen bronnen. Vermeld iedere aanvulling met grovere data.
7. Bewaar het gemeten profiel en het vloeiende rijprofiel afzonderlijk. Houd gedeelde knooppunten op dezelfde hoogte. Neem ontbrekende waarden nooit stilzwijgend als nul over.

Voorbeeld vanaf de repositorymap

~~~powershell
python tools/ventoux/download_lidar.py --plan assets/ventoux-study/tile-plan.json --destination C:\Data\Ventoux\IGN --batch-size 5 --pause 15 --delay 1 --retries 3 --limit 5
python tools/ventoux/audit_lidar.py --source assets/ventoux-study/source.json --tiles C:\Data\Ventoux\IGN --output C:\Data\Ventoux\audit.json
~~~

De audit schrijft een nieuw bestand. Kies bij herhaling een nieuwe uitvoernaam. De downloader ondersteunt doorgaan na een onderbreking en meldt mislukte tegels met een foutcode.

## 4. Weg en rijgedrag

Gebruik controleerbare lokale voorbeelden voor bijzondere wegbebording. Bij de Ventoux is de [D974-mijlpaal](https://commons.wikimedia.org/wiki/File:Borne_kilom%C3%A9trique_D974_-_10_km_Sommet.jpg) op basis van het hoogteprofiel bij benadering geplaatst. Leg bron, maker, licentie en onzekerheid vast. Maak de geometrie zelfstandig.

- Gebruik de kaartlijn als horizontale bron. Rond scherpe knikken af met begrensde boogsegmenten en behoud gedeelde aansluitpunten. Controleer de afwijking ten opzichte van de bron.
- Koppel hoogte aan afstand langs de weg. Controleer profielrichting, afgeleide helling, totale stijging en de aansluiting op het terrein. Bewaar de originele monsters voor controle.
- Controleer haarspelden op vloeiende raaklijnen, voldoende boogstraal, wegdekbreedte, bermen en verkanting. Controleer kruisingen en hoogteverschillen op niveau.
- Gebruik de bestaande Vride-klimcategorieën op de werkelijke lengte en het netto hoogteverschil. Toon de afzonderlijke klimvensters en bereken stijging voor de hele lus uit het profiel.
- Test wind uit alle richtingen langs de lokale rijrichting. Controleer remsignalen voor bochten, aftellen, trainerweerstand, pacers en peloton.
- Controleer eenrichtingswegen afzonderlijk bij omkeren. Een omgekeerde route krijgt een eigen geldige wegvolgorde als de echte weg daarom vraagt.

## 5. Terrein en beeld

- Gebruik hoog detail dichtbij, middelmatig detail verder weg en een grover model voor de horizon. Laad tegels rond de rijder en verwijder ongebruikte tegels. Meet het geheugengebruik en de laadtijd op desktop en mobiel.
- Maak het wegdek, de berm, markeringen, muren, vangrails, paaltjes en bebording op schaal. Plaats objecten op de daadwerkelijk getekende terreinmesh.
- Gebruik landgebruik en hoogte voor de overgang tussen bos, wijngaarden, akkers, struiken, steen en kale top. Hergebruik de Vride-bibliotheek en voeg aantoonbaar ontbrekende modellen toe.
- Gebruik meerdere boomvormen, leeftijden en dichtheden. Controleer habitat, hoogte, plantafstand en zicht op de weg. Plaats dieren spaarzaam in passende habitats.
- Gebruik voor dorpen echte contouren en hoogtes waar beschikbaar. Controleer belangrijke gevels, daken, kerken, hotels, restaurants en terrassen afzonderlijk. Leg geschatte details vast.
- Bouw herkenningspunten in Blender wanneer bestaande modellen onvoldoende zijn. Noteer de bron voor schaal en plaatsing. Controleer alle zijden, afstandsvarianten, materialen en bestandsgrootte.
- Controleer licht, schaduw, lucht, wolken, verre bergen en zichtlijnen in meerdere richtingen. Gebruik de plaatselijke kleuren en landschapsvormen.
- Gebruik de gedeelde fietskoplamp (`assets/ride-headlamp.mjs`) in elke afzonderlijk gerenderde route-scene: dezelfde host-lichtstatus, rijrichting, doelpositie en intensiteit, alleen lokale X/Z-offset. Een lamp met eigen target per actieve scene; intensiteit nul bij daglicht. Controleer in echte browserbeelden bij nacht, mist en in beweging. Geen globale exposure-verhoging om ontbrekend licht te maskeren.
- Gebruik bij beschikbaarheid gegeorefereerde orthofoto's voor kleuren in het landschap. Laad beeldtegels rond de rijder en meng ze met fijne materialen dichtbij. Controleer uitlijning, kleurverschillen op tegelranden en bronvermelding. Gebruik de foto's niet als vervanging voor gebouwen of bomen in 3D.
- Voor Frankrijk biedt [IGN BD ORTHO](https://www.data.gouv.fr/datasets/bd-ortho-r) beeld onder Licence Ouverte 2.0. Registreer per tegel de bron, begrenzing en controlesom. Houd ook de opnamedatum of ontbrekende datum bij.

## 6. Wereld en bediening

- Koppel de regio aan een benoemd knooppunt van de wereldgraaf. Leg vast of de verbinding geografisch gemeten of virtueel ontworpen is.
- Controleer in beide richtingen de aansluiting van positie, hoogte en raaklijn. Voorkom kruisingen met andere wegen op hetzelfde niveau.
- Controleer de volledige route in de bestaande Vride-rit en de routebibliotheek. Test vrije wereldkeuze, afzonderlijke ritten, lussen, combinaties en opgeslagen route-ID's.
- Gebruik synthetische gegevens alleen in geautomatiseerde tests. Test dat onvolledige of synthetische data niet als gemeten productiegegevens kunnen worden vrijgegeven.
- Laat de wereldgrafiek en routekeuze dezelfde stabiele identificaties gebruiken. Test de categorie, landfilter, kaart, profiel en rijrichting.

## 7. Vrijgave en controle

| Controle | Bewijs voor vrijgave |
| --- | --- |
| Hoogte | Gevalideerde bron en volledige dekking van alle vrij te geven rijlijnen |
| Geometrie | Aaneengesloten routes, geldige richtingen, vloeiende bochten en gecontroleerde niveaus |
| Beeld | Beelden op vaste locaties in beide richtingen, met herkenningspunten en verre horizon |
| Rijden | Volledige rit, bochtremmen, wind, trainer, pauze en hervatten |
| Wereld | Selectie en aansluiting in beide richtingen, inclusief lussen en combinaties |
| Prestaties | Gemeten laadtijd, geheugen en beeldsnelheid op beschikbare apparaten |
| Rechten | Bronvermelding, licentie, bronaanbod en controle van de openbare build |

De beoordeling 7 vereist een bruikbare complete rit met gecontroleerde gegevens en een aantoonbaar herkenbaar landschap. Leg waargenomen tekortkomingen vast. Beoordeel 8 tot en met 10 aan de hand van de referentiebeelden, nauwkeurigheid en consistentie. Een hogere score vraagt visueel bewijs. De score volgt niet automatisch uit het aantal tegels.

Gebruik de actuele `main` als integratiebasis. Controleer overlappende wijzigingen en houd lokale testdata buiten de build. Verhoog de zichtbare versie eenmaal met `node tools/bump-version.cjs` bij een afgeronde gebruikerswijziging. Test de openbare allowlist en controleer de uiteindelijke GitHub- en Netlify-versie. Noteer commit, versie, brondekking, open punten en beeldbeoordeling in de overdracht.

## Mont Ventoux

Zie [de specifieke studie](ventoux-study.md) voor de drie beklimmingen, dalwegen, tegelinventaris, Blender-model, beperkingen en reproduceerbare tests. Houd de actuele dekking en vrijgavestatus daar bij.

### Geleerde lessen uit de uitvoering

- De 169 officiële MNT-tegels zijn via de hervatbare downloader opgehaald. Bewaar bronhashes, grenzen en de downloadverwijzing per tegel. De ruwe rasters blijven buiten de publieke build.
- Voor alle 169 tegels is ook BD ORTHO beschikbaar. Gebruik beeldkleuren voor de terreinbasis en aanvullend fijn materiaal voor de weg en de bodem. Controleer tegelranden, opnamedatum en bronvermelding.
- De MNT-bron heeft 0,5 m resolutie. De afgeleide terreinweergave gebruikt 5 m en het rijprofiel monsters van ongeveer 5 m. Bewaar de ruwe monsters en het afgevlakte rijprofiel. Leg de afleiding bij elke nieuwe regio vast.
- Het 100 m contextgrid uit Mapzen Terrain Tiles dekt de achtergrond volledig. Houd EGM96 en IGN69 gescheiden zolang er geen gecontroleerde verticale transformatie is. Gebruik de achtergrond nooit voor trainerweerstand of klimcategorieën.
- De drie klimmen en hun dalwegen delen gerichte wegdelen. De gesloten lussen gebruiken geldige rijrichtingen. De ontworpen wereldverbinding sluit op gedeelde knooppunten aan. Test de richting en positie op beide grenzen.
- Gebruik voor belangrijke gebouwen een eigen model met gecontroleerde plaatsing. De Ventoux-zender is in Blender uitgewerkt. Maak bij ontbrekende gevel-, dak- of terrasgegevens de gekozen interpretatie zichtbaar in de documentatie.
- Test nieuwe shaders in een echte WebGL-browser. Controleer consolefouten, beeldtegels, schaduw, herkenningspunten en het uitzicht op vaste locaties. Leg ook vast welke details nog geschat zijn.
- Hergebruik de Vride-bibliotheek voor bomen en dieren. Test het laden van de nabije detailmodellen nadat tegels binnenkomen. Herbereken de plaatsing bij een verandering van het terrein of de rijpositie.
- Verifieer de runtime met het manifest voor exacte bestandsgrootten en SHA-256-hashes. Sluit werkmappen en testdata uit van de openbare build. Controleer de echte bronbestanden die de ODbL-vermelding beschikbaar stellen.

### Gebouwen en herkenningspunten

- Koppel de OSM-voetafdruk ruimtelijk aan een onafhankelijke bron voor hoogte en dakvorm. Bewaar bron-ID, overeenkomstscore en de gemeten waarden per gebouw. Gebruik bij ontbrekende waarden een herkenbaar gemarkeerde schatting. Controleer overlappende contouren, bijvoorbeeld een mast boven op een gebouw.
- Controleer namen en functies van belangrijke plekken met een lokale of officiële bron. Leg de coördinaten naast de voetafdruk. Bij Chalet Reynard ligt de toerismecoördinaat binnen OSM-voetafdruk 83906092. Behandel die koppeling als een gecontroleerde plaatsingsaanwijzing en controleer de gevel apart.
- Bouw herkenningspunten met eigen geometrie. Voor Bédoin beschrijft de gemeente de twee niveaus, pilasters en kroonlijst van Saint-Pierre. De kapel Sainte-Croix en de observatiepost staan afzonderlijk op de kaart. Gebruik foto’s als referentie onder de toepasselijke gebruiksvoorwaarden. Neem foto’s alleen op wanneer de licentie dat toestaat.
- Gebruik in woonstraten een afwisseling van pleisterwerk, steen, dakvormen en luiken. Maak winkel- en restaurantfronten, terrassen en straatmeubilair waar de beschikbare kaartgegevens die ondersteunen. Markeer de vorm van ongemeten onderdelen als interpretatie.
- Houd details ruimtelijk geankerd aan het getoonde terrein. Test zichtlijnen vanaf de rijbaan, plaatsing bij hellingen, gevelrichting, kruisingen en verberging achter andere gebouwen.
- Vergelijk bekende gebouwen met een rechtmatig beschikbare referentie. De [foto van Chalet Reynard](https://commons.wikimedia.org/wiki/File:2018-05-25_Chalet_Reynard.jpg) laat een brede glazen voorgevel, luifel en terras zien. Gebruik zulke kenmerken bij de eigen 3D-uitwerking en leg de ouderdom van de referentie vast.
- Vergelijk de relatieve hoogte van terrein, voorplein en gevel vanaf de weg. Bij Chalet Reynard ligt het uit het MNT afgeleide maaiveld bij het gebouwcentrum circa 2 m hoger dan bij het terrascentrum. Een te hoge overkapping verbergt vanaf de weg de bovenverdieping. Test de zichtlijn en houd een geschatte pleinrand apart van de gemapte voetafdruk.
- Voeg in kale kalksteengebieden kleine, gevarieerde rotsfragmenten toe op basis van het habitat en de hoogte. Houd deze visuele plaatsing gescheiden van het gemeten rijprofiel en controleer de kosten van detail op de GPU.
- Bewaar herbruikbare architectuur in een afzonderlijke module en laat de verpakkingscontrole alle benodigde modules en bronnen verifiëren. Test de detailweergave en prestaties op de echte ritpagina.

### Praktische controle van beeldkwaliteit

| Onderdeel | Controle |
| --- | --- |
| Landschap | Leg op vaste locaties beide rijrichtingen vast, inclusief bosrand, kale helling en uitzicht. Controleer de horizon en zichtbare tegelovergangen. |
| Weg | Controleer wegbreedte, boogstraal, markering, vangrails en aansluiting van het wegdek op het terrein. Bekijk ook de afdaling. |
| Gebouwen | Vergelijk herkenningspunten met de gemapte voetafdruk en bruikbare referenties. Controleer gevels, dak, hoogte en eventuele zwevende objecten. |
| Natuur | Controleer begroeiing tegen habitat en hoogte. Beoordeel soortvariatie, nabijdetail, schaduwen en rustige overgangen tussen detailniveaus. |
| Uitvoering | Start de gebouwde site met een testtrainer en controleer de echte ritpagina. Test routekeuze, richting, voortgang, pauze, hervatten en terugkeer naar de wereldroute. |
| Vrijgave | Noteer de gebruikte beelden, concrete tekortkomingen en de beoordeling. Een score onder 7 blijft buiten de gedeelde route op main. Houd een onafgeronde kandidaat apart. |

Plaatsingsreferenties voor deze uitvoering zijn de [toerismepagina van Chalet Reynard](https://www.provenceguide.com/restaurants/mont-ventoux/restaurant-le-chalet-reynard/provence-4603538-1.html), de [gemeente Bédoin](https://www.bedoin-mont-ventoux.fr/vie-locale/bedoin/sites-et-monuments/leglise-paroissiale-saint-pierre.html) en de [regionale beschrijving van Sainte-Croix](https://www.provenceguide.com/patrimoines-culturels/mont-ventoux/la-chapelle-sainte-croix/provence-4927382-1.html). Leg per volgende regio de gebruikte bron en onzekerheid vast.


### Verfijning na de Ventoux-beeldcontrole

- Maak voor hoge beeldkwaliteit een fijn terreinraster rond de weg. Gebruik
  het gemeten rijprofiel afzonderlijk voor trainerweerstand, categorie en
  stijgingsgrafiek. Behoud de bronresolutie en leg de resampling vast.
- Verklein de wegafvlakking tot de rijbaan en de directe berm. Controleer
  bermen op hellingen in beide richtingen en veranker objecten op de daadwerkelijk
  weergegeven driehoeken van elk detailniveau.
- Gebruik luchtbeelden op meerdere resoluties. Selecteer extra fijne tegels
  bij dorpen, herkenningspunten en karakteristieke bochten. Bewaar per tegel
  grenzen, bron, licentie, controlesommen en de afzonderlijke beeldverzoeken.
  Een luchtbeeld is kleurinformatie en levert geen gemeten gevel.
- Laat downloads hervatbaar en begrensd verlopen. Controleer bronhashes,
  rasterafmetingen, grenzen en ontbrekende waarden voordat batches worden
  samengevoegd. Leg mislukte of onvolledige downloads vast en publiceer alleen
  een volledig gevalideerde set. Houd ruwe rasters buiten de openbare build.
- Combineer gebouwcontouren met onafhankelijke goothoogtes en dakgegevens.
  Verifieer herkenningspunten met lokale bronnen. Gebruik gevelbeelden alleen
  wanneer de licentie wijziging en herdistributie toestaat. Bewaar auteur,
  link, licentie, bewerkingen en controlesom bij het afgeleide beeld.
- Varieer gevels, verdiepingen, luiken, dakranden, regenpijpen en balkons op
  basis van kaartkenmerken. Plaats terrasmeubilair en geparkeerde fietsen
  op maaiveld en houd toegangen vrij. Documenteer geschatte details.
- Gebruik lokale bronnen voor bossoorten en hoogtezones. Combineer de bestaande
  Vride-bibliotheek met regionale boomvormen, struiken, open plekken en
  bosrandbegroeiing. Meng dichtbij fijn bodemmateriaal en controleer
  boomvoeten en schaduwen. Soortverdeling blijft een interpretatie wanneer een
  individuele inventaris ontbreekt.
- Maak kalksteen herkenbaar met een samenhangende helling, gelaagde
  materiaalvariatie en verspreide losse stenen. Vermijd een vlakke berm,
  herhaalde rotsvormen en lange uniforme muurdelen. Controleer de verre
  horizon apart op brondekking en verticale referentie.
- Gebruik vaste beeldpunten en een echte ritpagina voor de beoordeling.
  Controleer laden, bochten, afdalen, richting, routekeuze, klimaat, pauze en
  hervatten. Test de aansluiting van wereldverbindingen op gedeelde
  knooppunten en benoem ontworpen verbindingen als synthetisch.
- Meet beeldkwaliteit en prestaties afzonderlijk. Een score van 9 vraagt
  overtuigende beelden op meerdere representatieve punten tijdens het rijden.
  Leg de feitelijke score, beperkingen en vrijgavebeslissing vast.
- Gebruik waar beschikbaar [IGN LiDAR HD MNH](https://www.data.gouv.fr/datasets/mnh-lidar-hd)
  voor hoogte boven maaiveld. Controleer rastergrenzen, resolutie, dekking en
  bronhashes. Een hoogteoppervlak bevat ook gebouwen en andere objecten.
  Verwijder kandidaten bij gebouwen en wegen met kaartmaskers. Leg vast hoe
  hoogtepieken en kroonbreedtes worden afgeleid. Soorten vragen aanvullende
  gegevens of een gedocumenteerde interpretatie.

### Materiaal en contact in het veld

- Gebruik voor steile kalksteen een afzonderlijke, kleurgecorrigeerde CC0-rotsfoto op de gemeten terreinhelling. Meng die op meerdere zijden van het terrein en houd losse stenen en wegprofiel gescheiden.
- Plaats ondergroei in kleine groepen bij een deel van de gemapte boskronen. Houd wegen, gebouwen en open terrein vrij. Controleer de grondcontacten en de belasting bij het laden van nieuwe tegels.
- Geef glas een subtiele lucht- en grondreflectie. Veranker geparkeerde voertuigen aan de lokale helling en voeg een zachte contactschaduw toe. Controleer deze details vanaf de rijbaan.

### Schaduw onder de boomkronen

De runtime rasteriseert de gemeten LiDAR-kronen op vier hoogtes. De actuele zonrichting projecteert deze gegevens op het terrein, met afstandsvervaging en een zachte tegelrand. De schaduw is een benadering en volgt de gemeten boomkronen. De werkelijke soort en kroonvorm blijven deels geschat.

Bij herkenningspunten krijgen kerkzijgevels waar zichtbaar rondboogvensters. Plaatsing en maatvoering buiten de ingemeten voetafdruk zijn geïnterpreteerd. Korte voorgevels krijgen eveneens een deur met panelen en beslag.

## Landschap in drie afstanden

- Bewaar de gemeten hoogtebron en het rijprofiel afzonderlijk. Gebruik de fijnste gevalideerde corridorhoogte bij de weg. Interpoleer het omringende raster met begrensde kubische interpolatie zodat hellingen geleidelijk verlopen en gemeten rasterpunten behouden blijven. Houd ontbrekende waarden leeg.
- Maak het middengebied per tegel met gedeelde hoogtes en vloeiende normalen. Geef verre bergen een afzonderlijk hoogtegrid, atmosferische afstand en een begrensde krommingscorrectie. Houd verticale referenties gescheiden. Gebruik achtergrondhoogtes nooit voor de trainer of klimcategorie.
- Laat geladen meettegels voorrang houden. Aan een onbeladen rand maakt een overgangsstrook van 90 m een geleidelijke aansluiting op het werkelijk gerenderde achtergrondgrid. Verberg de strook zodra de buur is geladen. Bereken kleuren, normalen en materiaalgewichten aan beide uiteinden uit de betreffende oppervlakken. Houd de weg bij de overgang vrij en controleer op donkere wanden en gaten in beide rijrichtingen.
- Leg per afstandsniveau de resolutie, grenzen, bron, dekking en eventuele interpolatie vast. Controleer tegelranden bij wisselende laadsnelheid en verschillende detailniveaus. Meet laadtijd en beeldfrequentie op de doelhardware.

## Begroeiing en dieren

- Gebruik bestaande Vride-modellen waar ze passen. Combineer de gemeten hoogtepieken met landgebruik en uitsluitingsmaskers voor wegen, gebouwen en erven. Behandel een LiDAR-piek als een kandidaat, omdat ook constructies hoogte geven. Leg geschatte soort en kroonvorm als interpretatie vast.
- Varieer op hoogte, vocht, helling en landgebruik. Meng beuk, eik, ceder, grove bosvormen en dennen op passende plekken. Gebruik kleine groepen, open plekken en verschillende leeftijden. Plaats stammen op het gerenderde oppervlak en gebruik afstandsafhankelijke detailniveaus en instancing.
- Maak bosranden met verspreide varens en gras, open bermen met gebogen grassprieten en kruiden en de kale top met spaarzame lage kussens. Laat steile rots en het hoogste puin grotendeels kaal. Laat rotsen met de helling meelopen en varieer de grootte.
- Gebruik dieren alleen waar het habitat past. Buidende of zwevende vogels volgen een rustige baan boven het terrein. Een haas blijft dicht bij zijn grondanker en wordt opnieuw op de hoogte gezet. De aanwezigheid van individuele dieren is een ontwerpkeuze.
- Bouw beeldcontroles op vaste punten in het bos, bij een splitsing, bij een herkenningspunt, in het kale topgebied en bij de finish. Noteer standpunt, rijrichting, geladen tegels en herkomst. Controleer ook een volledige rit in beide richtingen. Een score 9 vraagt een beoordeling op echte hardware en voldoende representatieve standpunten.

### Selectie van de losse Ventoux-trajecten

De drie beklimmingen en drie afdalingen zijn afzonderlijk te vinden met de zoekterm Mont Ventoux of het land Frankrijk. Kies Klimmen of Afdalingen voor de gewone rit. Tijdmeting kan apart worden aangezet. De categorie in de klimdetails volgt de Vride-berekening op basis van afstand en hoogteverschil uit het IGN-profiel. Dit is geen officiële wedstrijdcategorie. In combinatieroutes krijgt elk volledig klimtraject een eigen segment met begin- en eindafstand.

### Landschap in de routebibliotheek

De landschapsindex gebruikt OSM-vlakken en herkenningspunten binnen 120 m van de weg. Elke sectie van maximaal 200 m krijgt kenmerken voor bos, reliëf, rots, open land, bebouwing en erfgoed. Het lokale IGN-profiel levert de hellingsindicatie. De index schat het zichtbare landschap en is geen veldmeting of score voor beeldkwaliteit. Ontbrekende dekking blijft leeg.

Genereer de index met node tools/ventoux/build_landscape_catalogue.mjs en controleer wijzigingen met dezelfde opdracht plus --check. De route-informatie vermeldt de bronnen en de ontworpen wereldverbinding.

## Natuurlijke oppervlakken en vegetatie

- Gebruik de bestaande Vride-bibliotheek en lees de beschikbare boom-, struik- en grassoorten uit `assets/flora-library.mjs`. Kies soorten per habitat en hoogte. Laat vocht en standplaats in samenhangende groepen variëren. De bibliotheek bevat ook soorten die lokaal niet passend zijn.
- Gebruik dicht bij de rijder de volledige botanische modellen. Gebruik op grotere afstand vereenvoudigde blad- en takmodellen met dezelfde positie, hoogte en oriëntatie. Controleer de overgang en het aantal driehoeken tijdens het rijden.
- Gebruik LiDAR-kroonhoogtes als plaatsingshulp. Soort, kroonvorm en ondergroei blijven interpretaties. Houd wegen, gebouwen en open terrein vrij.
- Laat trottoirbanden bij kruisingen in kleine doorsneden geleidelijk naar het wegdek zakken. Controleer beide rijrichtingen en de aansluiting op de verharding.
- Bouw bij gemapte knooppunten een afgerond gezamenlijk wegdek met een
  aflopende berm. Gebruik uitsluitend verbonden armen en behoud de gemeten
  hoogteprofielen. Laat nabije voetpaden en bermen onder de rijbaan zakken.
- Bouw op kale kalksteen doorlopende, lage gesteentebanken op het gemeten terrein. Laat de randen in de bodem verdwijnen en plaats losse stenen in groepen, uitgelijnd met de helling. Houd gemeten rijhoogtes intact en laat extra reliëf bij de weg uitdoven.
- Controleer bos, splitsingen en maanlandschap met echte WebGL-beelden. Kijk ook naar middellange en verre afstand, contactschaduw, herhaling, tegelranden en prestaties. Een visuele score vereist beoordeling tijdens het rijden.

## Vrijgavecontrole Mont Ventoux 2026-12-29

### Routes en deeltrajecten

1. Geef een regio een eigen collectie met een stabiele sleutel. Test de
   collectie, het landfilter, de zoekfunctie, de routekaarten en de
   selectie in de bestaande bibliotheek.
2. Gebruik de volledige beklimming en afdaling als bron. Kies grenzen
   langs het gemeten wegprofiel. Gebruik herkenbare kruisingen waar die
   bestaan. Geef andere grenzen een afstand vanaf de voet. Benoem de
   zijde, richting en het deelnummer.
3. Maak voor een deel een tijdelijk rijvenster op de bestaande weg.
   Neem positie, hoogte, helling, rijrichting en wegdek over. Voeg geen
   parallelle weg toe aan het vrijrijdende netwerk. Bereken categorieën
   uit afstand en netto hoogteverschil. Vermeld dat ze door Vride zijn
   berekend.
4. Controleer alle volledige routes en delen in de gedeelde rij-engine.
   Doorloop elke verbinding in beide toegestane richtingen. Test afstand,
   voortgang, einde of rondesluiting, helling en de reactie van de
   bewegingsberekening op stijgen en dalen.

### Beeld en bronnen

- Bewaar bron, resolutie, dekking, licentie, verticale referentie en
  controlesom per hoogte- en beeldtegel. Download in kleine batches.
  Valideer iedere batch voordat deze wordt samengevoegd. Houd originele
  downloads buiten de openbare build.
- Gebruik het gemeten wegprofiel voor rijden en weerstand. Bouw terrein
  rondom de weg uit de hoogtebron met begrensde interpolatie. Houd de
  afstandsniveaus en de ontworpen wereldverbinding apart herkenbaar.
- Combineer habitatvlakken en LiDAR-kroonhoogtes met de bestaande
  botanische bibliotheek. Kies soorten en leeftijdsgroepen op standplaats.
  Individuele soorten en dieren blijven interpretaties zonder veldinventaris.
- Veranker herbruikbare objecten op het gerenderde oppervlak. Gebruik
  gemapte voetafdrukken en hoogtes voor gebouwen. Documenteer geschatte
  gevels en inrichting. Voeg nieuwe objecten gedeeld toe en test dat een
  wijziging ook in volgende routes doorwerkt.
- Maak vaste WebGL-beelden in bos, bij een splitsing, bij een herkenningspunt,
  op kale kalksteen en bij de finish. Controleer broncontact, ronde bochten,
  terrein op drie afstanden en beide rijrichtingen. Leg afstand en kijkrichting
  vast. Een visuele score vraagt beoordeling tijdens het rijden.

### Controle en publicatie

Gebruik node tools/ventoux/ride-audit.mjs --write voor de rij-engine en
de landschapsmetingen. Gebruik node tools/ventoux/verify_runtime.mjs
voor de bronbestanden en het runtime-manifest. Controleer de relevante
tests en bouw met node tools/build-netlify.cjs. Bewaar lokale testdata
en geheimen buiten de openbare build. Controleer de actuele main voor
integratie, verhoog de zichtbare versie eenmaal en controleer de
gepubliceerde Netlify-deploy op commit en versie.

### Kleine stenen op afstand

Laat kleine gesteentefragmenten geleidelijk verdwijnen met de afstand tot de
rijder. Gebruik het terreinmateriaal en het doorlopende gesteentereliëf voor
de verdere helling. Controleer vanuit de rijrichting op zwarte spikkels en
schaduwen van fragmenten die al uit beeld zijn verdwenen.

### Herbruikbare herkenningspunten

Registreer modellen in `assets/landmark-models.mjs` en plaats ze op de
gemeten voetafdruk. De Ventoux-zendmast gebruikt daar één gedeeld GLB.
Het bewerkbare Blender-bestand staat in `assets/ventoux-study/models/` en
het bouwscript in `tools/ventoux/build_landmark.py`. Werk bij wijzigingen
het runtime-manifest en de gedeelde kopie bij. De vorm, instrumenten en
afmetingen van details zijn deels geïnterpreteerd. Controleer het silhouet
vanaf de aanrijroutes en houd de gemapte gebouwen eromheen zichtbaar.

Voor de Ventoux zijn het [landschapsonderzoek van de Franse overheid](https://www.paca.developpement-durable.gouv.fr/IMG/pdf/f09318p0334_etude_paysagere2.pdf)
en [Infoclimat over de meetinstallatie](https://www.meteo-ventoux.fr/infoclimat)
gebruikt als context. De rood-witte behuizing en de plaats van de kleine
instrumenten zijn in het model benaderd. De totale hoogte volgt de eerder
gebruikte maat van 69 meter. Controleer de schaal opnieuw bij nieuwe metingen.

## Herkenningspunten en klimborden

Leg voor een herkenningspunt de bron, coördinaten, projectie, geschatte oriëntatie en voetafdruk vast. Gebruik waar mogelijk een gemapte locatie en veranker sokkel, trappen en andere onderdelen aan het gerenderde terrein. Test de zichtbaarheid vanuit beide rijrichtingen. Bewaar nieuwe modellen in de gedeelde objectbibliotheek.

Houd gedocumenteerde fysieke borden gescheiden van aanvullende virtuele klimborden. Bereken voor virtuele borden afstand en helling uit hetzelfde rijprofiel als de fietsengine. Plaats ze buiten de rijbaan, vermijd dubbele borden op gedeelde trajecten en controleer de leesbaarheid tijdens het rijden. Leg referentiefoto's en hun licenties vast en vermeld onzekerheden over positie en opschrift.
