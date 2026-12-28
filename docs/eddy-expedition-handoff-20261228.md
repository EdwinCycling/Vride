# Overdracht voor Eddy — expeditieroutes en vrije afslagen

## Gedeelde basis

De uitgangsversie is GitHub main 8ee20751fd6e27e60fffdeb6fb6a097979ba8c81, zichtbaar als 1.20261228.04. Controleer voor verder werk de actuele main en version.js. De overdracht zelf staat in dit document op main. Houd wijzigingen van andere bouwers intact en stem overlap in ride.html en de wereldkaartbestanden af.

Coral Passage (Cyprus), Emerald Canopy (Brazilië) en Fjord Frost (Noorwegen) zijn elk een zelfstandige lus van 10 km. De routekiezer bevat ook combinaties met bestaande routes. De eerste twee sluiten aan bij Coast Start, de winterlus bij Greenfell Summit. De aansluitwegen volgen gebogen geometrie. Bij een vrije afslag gebruikt de rit dezelfde geselecteerde graaf als de getoonde routes. Ongebruikte afslagen verdwijnen wanneer een expeditie zonder de bijbehorende omgeving wordt gestart.

De routes gebruiken de gedeelde route- en scènesystemen. De sneeuwconditie van de winterlus hoort bij de omgeving en het weer. Kies sneeuw niet als losse instelling. Brazilië krijgt geen sneeuw en onder water verschijnen geen neerslag of mist. Controleer deze grenzen bij elke wijziging.

## Routeoverzicht

Afstanden en klimmeterwaarden zijn berekend uit de samengestelde routegeometrie op de uitgangsversie. Afronding op 0,01 km en hele meters. Een gecombineerde route omvat de bijbehorende aan- en terugweg.

| Route | ID | km | Klimm |
| --- | --- | ---: | ---: |
| Coral Passage | coral-passage | 10,00 | 148 |
| West Coast + Coral Passage | coral-passage-link | 17,89 | 220 |
| Emerald Canopy | emerald-canopy | 10,00 | 176 |
| West Coast + Emerald Canopy | emerald-canopy-link | 17,95 | 248 |
| Fjord Frost | fjord-frost | 10,00 | 116 |
| Greenfell + Fjord Frost | fjord-frost-link | 24,55 | 431 |
| Coral Passage & Windkloof | coral-passage-windy | 24,69 | 204 |
| Coral Passage & Sahara Dunes | coral-passage-sahara | 20,59 | 465 |
| Coral Passage & Kust & Greenfell | coral-passage-coast-greenfell | 49,28 | 692 |
| Coral Passage & Windkloof & Greenfell | coral-passage-windy-greenfell | 63,38 | 748 |
| Emerald Canopy & Windkloof | emerald-canopy-windy | 24,75 | 232 |
| Emerald Canopy & Sahara Dunes | emerald-canopy-sahara | 20,65 | 494 |
| Emerald Canopy & Kust & Greenfell | emerald-canopy-coast-greenfell | 49,34 | 721 |
| Emerald Canopy & Windkloof & Greenfell | emerald-canopy-windy-greenfell | 63,44 | 777 |
| Coral Passage & Emerald Canopy | coral-passage-emerald-canopy | 28,53 | 396 |
| Coral Passage & Fjord Frost | coral-passage-fjord-frost | 60,04 | 809 |
| Emerald Canopy & Fjord Frost | emerald-canopy-fjord-frost | 60,09 | 837 |
| Fjord Frost & Kust & Greenfell | fjord-frost-coast-greenfell | 49,45 | 661 |
| Fjord Frost & Windkloof & Greenfell | fjord-frost-windy-greenfell | 63,55 | 717 |
| Fjord Frost & Alpine Valley | fjord-frost-alpine-valley | 42,78 | 903 |
| Fjord Frost & Leckhampton | fjord-frost-leckhampton | 74,67 | 1434 |
| Coral Passage & Pine Hollow MTB | coral-passage-pine | 50,69 | 985 |
| Coral Passage & Stelvio | coral-passage-stelvio | 71,61 | 1512 |
| Emerald Canopy & Pine Hollow MTB | emerald-canopy-pine | 50,75 | 1014 |
| Emerald Canopy & Stelvio | emerald-canopy-stelvio | 71,66 | 1540 |
| Fjord Frost & Sahara Dunes | fjord-frost-sahara | 49,65 | 921 |
| Fjord Frost & Windkloof | fjord-frost-windy | 46,45 | 587 |
| Fjord Frost & Pine Hollow MTB | fjord-frost-pine | 49,15 | 1161 |
| Fjord Frost & Stelvio | fjord-frost-stelvio | 65,46 | 1617 |

## Testinstructie voor Eddy

1. Haal main op en controleer de actuele commit en versie. Werk geïsoleerd als andere bouwers dezelfde bestanden wijzigen. Gebruik geen reset of force push op gedeeld werk.
2. Start lokaal met node server.cjs en open de routekiezer op http://localhost:8791. Kies eerst elk van de drie losse lussen en daarna de combinaties in het overzicht. Noteer per route afstand, klimmeter, land/vlag en eventuele afwijking.
3. Start een lokale proefrit met de beschikbare testsimulatie. Test vanaf Coast Start beide richtingen naar Cyprus en Brazilië, en vanaf Greenfell via de winterafslag. Kies bij de splitsing verschillende opties en rijd terug over dezelfde aansluiting. Controleer dat de rijlijn vloeiend blijft, de helling doorloopt en de afslag ook werkelijk wordt genomen. Controleer dat een niet-geselecteerde scène geen spookafslag oplevert.
4. Test ook meerdere beschikbare afslagen met de Companion, inclusief paginawisseling. Controleer routekeuze, richting en het moment waarop de keuze vaststaat. Test een echte gekoppelde telefoon apart als die beschikbaar is.
5. Bekijk dezelfde camerahoek op detail 100, 30 en weer 100. Let op begroeiing langs het berijdbare junglepad, dieren en visscholen, transparantie en aansluiting van de zeetunnel, sneeuwranden, bevroren meren en natuurlijke belichting. Controleer dat objecten niet op de rijlijn staan en dat detail terugkeert na opschalen.
6. Leg per afwijking route-ID, richting, detailstand en reproduceerstappen vast. Rapporteer beeld- en hardwarecontroles afzonderlijk van geautomatiseerde tests. Geef wijzigingen aan andere bouwers door via een commit en bijgewerkt overdrachtsdocument op main.

## Geautomatiseerde controle

Op de uitgangsversie slaagden 173 gerichte tests voor expeditiegrafen, afslagen, routes, Companion, route-uitvoering en versie. De publieke Netlify-build slaagde ook. Dit bewijst de geteste codepaden. Een volledige visuele rit door alle combinaties en een echte trainer- en telefoonproef blijven afzonderlijke controles.

~~~powershell
node --test tools/expedition-launch-graph.test.mjs tools/expedition-junctions.test.mjs tools/expedition.test.mjs tools/companion-route-choices.test.mjs tools/world-circuits.test.mjs tools/world-route-runtime.test.mjs tools/version.test.cjs
node tools/build-netlify.cjs
~~~

## Waar aanpassen

- Routevorm, profielen en aansluitwegen staan in assets/expedition-routes.mjs. De wereldgraaf en selectie staan in assets/world-map-graph.js en assets/world-circuits.js.
- Afslagen en rijtrajecten staan in assets/world-junctions.js, assets/expedition-junction-trajectory.mjs en assets/world-route-runtime.js. Controleer beide richtingen en de gedeelde graaf na wijzigingen.
- Scènes staan onder meer in assets/expedition-scene.mjs, assets/jungle-scene.mjs en assets/fjord-scene.mjs. Controleer ook de materialen en de gedeelde rijoppervlakken in assets/ride-surface.js.
- De Companion-keuzes staan in firebase/companion-route-choices.mjs. De integratie in de rit staat in ride.html.

## Openstaande controles

- [ ] Visueel door alle 26 combinaties rijden, inclusief heen- en terugweg en alle aangeboden afslagen.
- [ ] Beeldkwaliteit bij sneeuwval, tunnelovergangen en dicht begroeide randen op verschillende detailstanden vastleggen.
- [ ] Werkelijke telefoonverbinding, trainerbesturing en prestaties op een minder krachtige GPU controleren.
- [ ] Bij wijzigingen aan routes of terrein overlap afstemmen en de toepasselijke tests en publieke build opnieuw uitvoeren. Voor een gebruikerszichtbare wijziging eenmaal de versie verhogen volgens AGENTS.md.
