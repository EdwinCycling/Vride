# Astra · aanvullingen voor Strade Bianche 2021

Gebruik de bestaande bibliotheek en de gedeelde plaatsingsengine. Zoek eerst
de eigenaar van ieder object op. De lijst geeft de gewenste aanvullingen
voor situaties waarin die eigenaar onvoldoende detail levert.

| Prioriteit | Opdracht | Specificatie en controle |
|---|---|---|
| P1 | Siena · Porta di Fontebranda | Bouw de poort op geverifieerde contouren met gemeten hoogte. Y omhoog, meter-eenheden, lokale +Z naar de aanrijzijde. Maak de opening daadwerkelijk berijdbaar met apart botsingsvolume voor de muren. Controleer het zicht vanaf Via Esterna di Fontebranda. |
| P1 | Siena · Via Santa Caterina en finale | Maak de historische straatgevels, stenen bestrating, luiken, goten en aansluitingen naar Via delle Terme, Banchi di Sotto en Via Rinaldini. Koppel elk gebouw aan zijn eigen gemapte contour en hoogte. Bewaar deuren, doorgangen en de echte weghelling. |
| P1 | Siena · Piazza del Campo | Verfijn de bestaande `siena-campo-kit.mjs` op de echte voetafdrukken van Palazzo Pubblico, Torre del Mangia, Fonte Gaia en de pleinwanden. Controleer torensilhouet, ramen, negen pleinvelden en kijkrichting. Lever nabije en verre detailstanden. |
| P2 | Toscane · boerderij en erf | Breid `landscape-homestead.js` uit waar nodig met een Toscaanse casale, terracotta dakpannen, stenen plint, shutters, schuur en erfpoort. Gebruik de gemapte voetafdruk. Benoem voorgevel en toegang. Plaats cypressen alleen langs een bestaande oprijlaan. |
| P2 | Toscane · olijfgaard en wijngaard | Hergebruik de botanische eigenaar. Voeg zo nodig olijfbomen met grillige stammen en zilvergroen blad toe. Maak wijngaardrijen met palen en draden op gemapte percelen. Laat rijrichting, seizoen en dichtheid per perceel variëren. Houd wegen, paden en erven vrij. |
| P2 | Koers · publiek en uithangtekens | Gebruik de bestaande dranghekken, publiek, finishboog, vlaggen en de nieuwe `supporterBanner` en `supporterSign`. Voeg alleen ontbrekende varianten toe. Teksten zijn bewerkbaar en hebben leesbare voor- en achterzijde. Laat het publiek achter hekken staan met vrije toegang. |
| P3 | Toscane · honden en dieren | Gebruik eerst de gearticuleerde Herriot-collie en bestaande regionale fauna. Voeg zo nodig een lokale boerenhondvariant toe. Meet poten op het werkelijke oppervlak. Oversteken vraagt gecontroleerde bermen, zichtafstand en vrije uitloop. Maximaal twee passages per rit. |

## Aflevering per model

- Geef bron, datum en gebruiksrechten van foto's, geometrie en materialen op.
- Lever werkelijke afmetingen, lokale oorsprong, voorkant en bevestigingspunten.
- Lever materiaalnamen, een nabije en verre detailstand met dezelfde voetafdruk,
  een botsingsvolume en waar nodig een aparte bewegingsbeschrijving.
- Bewaar stabiele object-ID's en animatiezaden over passages en detailwissels.
- Registreer bij de bestaande eigenaar en test een tweede geschikte scène.
- Leg per model vast welke details gemeten, gemapt of geïnterpreteerd zijn.
  Een LiDAR-puntenwolk bepaalt de vorm en hoogte, de gevelafwerking en
  plantensoort vragen aanvullende bronnen.

## Beeldcontrole

Maak rijbeelden op het witte gravel, bij Pieve a Salti, San Martino in Grania,
Monte Sante Marie, Colle Pinzuto, Le Tolfe en de finale in Siena. Controleer
droog en nat wegdek, stof, honden, hekwerk, zichtlijnen, de poort en de
werkelijke bochten. Laat afwijzingen uit de plaatsingsengine staan met reden.
Lever beeldstandpunten, detailstand, bronstatus en frametijd mee. De studie
blijft HOLD totdat de echte rij-engine de volledige route kan rijden.

## Aansluiten op de lokale controleweergave

Werk verder bij de bestaande eigenaar van ieder model. Lever voor een eerste
controle desgewenst een zelfstandige GLB met een nabije en verre versie. Gebruik
voor beide dezelfde oorsprong, meter-eenheden, Y omhoog en lokale +Z als voorkant.
De GLB moet alle textures bevatten. Voeg bij de bronmap een
model-sites.json toe met een lijst van gecontroleerde plaatsen.

| Veld | Betekenis |
|---|---|
| id, reviewed | Stabiele plaats-ID en expliciete controle van de plaats met true |
| file, farFile | Relatieve paden naar de nabije GLB en optionele verre GLB |
| modelSource, footprintSource | Elk een object met url, license en attribution |
| anchor | WGS84 met lat en lon voor de modeloorsprong |
| yaw, heightM, baseOffsetM | Draaiing in radialen rond Y, hoogte in meters en hoogte boven het gemeten maaiveld |
| footprint | Gemapte buitencontour met paren [lon, lat] |
| parts | Vaste botsingsvlakken met lokale x, z, widthM en depthM |

Gebruik voor een poort afzonderlijke muurvlakken in parts en laat de
doorgang vrij. Controleer de vrije hoogte van de boog ook op beeld. De proef
toetst de horizontale vlakken op contour, terrein en wegafstand. De echte
gevels, doorgang, aanrijrichting en zichtlijnen moeten aanvullend worden
beoordeeld. Bij hoogteverschillen groter dan 1,2 m binnen een botsingsvlak
wijst de proef de plaats af. Meld zo’n plek voor een passende fundering.

De lokale weergave laadt maximaal 24 nabije modellen tegelijk en gebruikt
de verre versie vanaf 100 m wanneer die beschikbaar is. Voeg nieuwe objecttypen
na de controle toe aan hun gedeelde eigenaar. Het GLB-pad is een tijdelijke
manier om de modellen op de juiste plek te beoordelen.

## Gedeelde Strade-bibliotheek

De controleweergave gebruikt createStradeKit uit
assets/landscape-objects/strade-kit.mjs. Geef in een
model-sites.json-item een spec mee met kind porta, facade, casale, barn,
yardGate, olive of vine en de bijbehorende kitmaten. De kit levert beide
detailstanden. Voor deze items zijn file, farFile en parts overbodig.

Een porta vereist ook footprintId van het gemapte poortgebouw, stationM, de gemeten positie langs de route, en corridor
met verified, left, right, top en depth uit de gecontroleerde doorgang. Voeg
date en verified toe aan modelSource. De gedeelde poortcontrole houdt de
doorgang vrij en controleert beide muren en de zichtlijnen. Een olive of vine
vereist parcelId dat overeenkomt met de kaartpolygoon van de boomgaard of
wijngaard. Lever voor een volledig perceel de rijplanning van de gedeelde kit.

De controleweergave leest daarvoor optioneel planting-parcels.json. Elk vak
heeft id, landId, reviewed, kind (olive of vine), season (dormant, summer of
autumn), center met lat en lon, yaw, rows, bays, spacing en source met url,
license en attribution. landId moet overeenkomen met de kaart-ID in land.geojson.
Kies voor maart de passende bladstand en gebruik alleen gemeten rijrichtingen.
Een vak heeft maximaal 100 m straal en 1000 planten. Splits grotere percelen
in aansluitende, gemeten vakken. De planner controleert de volledige
plantvoetafdruk op perceelgrenzen, gaten, wegen en reserveringen.
