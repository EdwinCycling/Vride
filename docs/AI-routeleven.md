# AI-instructies voor leven langs de route

Gebruik dit samen met [koersobjecten](AI-koersobjecten.md) en [dorpsobjecten](AI-dorpsobjecten.md). De vier beelden in tools/route-life-preview.html zijn proefopstellingen. Gebruik ?view=jury, ?view=market, ?view=field en ?view=trail. De camera bij de jury kijkt vanaf de binnenzijde van het evenement.

## Begin bij de plek

Lees eerst de bestaande geometrie en inrichting. Zoek een passende plek en kies daar één hoofdonderwerp. Bewaar ook lange stukken zonder decoratie. Verzin geen beek, evenement of terras omdat een model beschikbaar is. Laat plaatsing vervallen bij ontbrekende gegevens. Gebruik bij een historische of geografisch exacte route de feitelijke inrichting als leidraad.

| Model | Vereiste plek | Minimumafstand in m | Plaatsing |
|---|---|---:|---|
| briefing | cross | eenmaal | Alleen met special en fenced. Drie teckels, jurytafel, klembord, klok en baguette. Plaats achter een bestaand dranghek bij de jury of materiaalpost. Houd het opschrift zichtbaar door een open hek. |
| bikes | cafe | 250 | Zet de twee racefietsen in het rek langs een gevel of aan de rand van een terras. Houd deuren, looppaden en stoelen vrij. |
| stall | square | 650 | Eén fruitkraam bij een dorpsmarkt. Controleer het hele dak en laat voor de kraam ruimte voor bezoekers. |
| hay | field | 360 | Op geoogste velden in het juiste seizoen, buiten de berm. Draai de rollen evenwijdig aan het maaipatroon. |
| pasture | meadow | 170 | Zet het hek op een echte perceelrand. Gebruik achter het hek de lokale dieren uit wildlife-studio.mjs met verschillende zaden. Controleer de hele beweging van kop en staart. |
| cairn | trail | 420 | Alleen bij een bestaand bergpad. Het model heeft twee tegengestelde pijlen. Gebruik het uitsluitend waar beide richtingen kloppen. |
| camper | parking | 900 | Controleer vier wielen en de spiegels, houd uitritten open. Geen camper langs een afgrond of op de rijstrook. |
| stump | forest | 70 | Gebruik op een open bosrand en in kleine gaten tussen bomen. Vermijd een regelmatige rij. |
| footbridge | stream | 650 | Alleen met banks. Verifieer beide oevers en aansluitende wandelpaden. Lokale X overspant de beek. Controleer balken, waterpeil en aanloop. Deze voetbrug verandert de fietsroute niet. |
| windsock | pass | 1600 | Op een open pas met vrije draaicirkel, buiten het zicht op de topborden. |
| photographer | event | 310 | Alleen met fenced. Richt de lens naar de aankomende renners en houd de fotograaf en lens achter het hek. |

## Plaatsingsprocedure

1. Werk per fysieke route in de oorspronkelijke richting vóór het splitsen in tegels. Leg voor gedeelde wegen één plan vast. Geef een stabiele segmentcode mee. Gebruik hetzelfde plan tijdens elke ronde en draai alleen de camera of kijkrichting waar nodig.
2. Lees lifeSites[kind] als plek, breedte, diepte, hoogte en minimumafstand. Alle maten zijn meters. Het model kijkt naar lokale +Z met Y omhoog. Meet de volledige gedraaide ruimte inclusief beweging, schouders, wegmeubilair, dakranden, boomkruinen en eventuele buren uit andere bibliotheken. Houd minimaal 1,5 m vrije loopruimte op de stoep.
3. Geef x en z in één lokaal metrisch wereldstelsel, station langs de bronlijn en side -1 links of 1 rechts. Meet width, depth en height als beschikbare ruimte. Meet relief over de steunpunten, bij de voetbrug alleen de opleggingen. Controleer afzonderlijk ieder contact met de zichtbare bodem. Zet clear, grounded en visible pas na controle op true. De planner meet het terrein niet.
4. Roep planLife eenmaal aan met alle kandidaten. De planner laat tussen twee gelijke typen 100–180% van de minimumafstand vrij en controleert ook afstand in de wereld, bijvoorbeeld tussen haarspeldbochten. De variantindex wisselt. Bij een vast ontwerp zoals het hek varieer je ook oriëntatie en omgeving. Controleer zelf de aansluiting van een lus en de overgang naar andere segmenten. Reserveer de teckels maximaal eenmaal voor de hele rit, ook bij meerdere segmenten of rondes. Activeer ze alleen op de bedoelde passage.
5. Bouw alleen nabije objecten. Gebruik de gemeten hoogte en draaiing van het gekozen frame. Behoud de fysieke maat. Controleer in beide richtingen op 60, 20 en 4 m vanaf 1,6 m hoogte. Toets lage en hoge detailstand en frametijd. Rapporteer per locatie reden, type, variant, station, kant, zicht, bodemcontact en eventuele afwijzing.

~~~js
import {createRouteLife, planLife, makeBrook} from './assets/landscape-objects/route-life.mjs';
const kit = createRouteLife(THREE);
const plan = planLife('markt-west', [{
  kind:'bikes', place:'cafe', station:320, side:1, x:52, z:38,
  width:3, depth:2, height:2, relief:0.01,
  clear:true, grounded:true, visible:true
}]);
for (const item of plan) {
  const model = kit.make(item.kind,item.variant);
  frameFor(item).add(model);
}
~~~

Lever frameFor vanuit de routecode. Gebruik model.userData.update(seconden, windsterkte, richting) voor zichtbare modellen. Normaliseer de sterkte naar 0–1 en geef de richting waarin de wind waait in lokale radialen rond Y vanaf +X. Maak alleen op een gemeten wateroppervlak een makeBrook(THREE, breedte, lengte). Lokale +Z is stroomafwaarts. Houd de golfuitslag van 1,3 cm vrij en roep voor het water userData.update(seconden) aan. Beperk dit tot de zichtbare beek. Verwijder bij het uitladen elk model uit de scène en roep model.userData.release?.() aan. Gebruik kit.dispose() zodra alle gedeelde modellen weg zijn.

## Verfijning en gebruik in bestaande ritten

- Het publiek uit spectator-studio.mjs en de dieren uit wildlife-studio.mjs worden gedeeld met bestaande ritten. Behoud de oorspronkelijke profielcode per bewoner of dier. Geef buren elk een eigen stabiele sleutel op basis van segment, plek en volgnummer. Gebruik dezelfde klok in seconden en een nabijheidswaarde tussen 0 en 1. De modellen variëren tempo, rust en vacht zelf. Geef geen nieuwe sleutel per frame of ronde.
- Houd de bestaande detailgrenzen aan. De dierenbibliotheek gebruikt bij detail onder 85 het eenvoudige model. Controleer bij overschakelen beide varianten. Vermijd een tweede groep op dezelfde plek vanuit een andere planner.
- Hout, stof, glas, vacht en metaal in route-life.mjs gebruiken het attribuut finishId. Behoud dit bij samenvoegen en hergebruik de gedeelde materialen. Deze afwerkingen gelden voor modellen uit deze module.
- Controleer de proefpagina ook met ?view=fans, ?view=herd, ?view=materials en ?view=alpine. De laatste is een vergelijkingsopstelling voor dieren. Kies op routes alleen soorten uit de regionale lijst.
- Nieuwe objecten vereisen een aanroep van de planner en de 3D-bibliotheek. Bij integratie op main de actuele serviceworker-cache vernieuwen en de nieuwe bestanden in de publieke build controleren. Test een eerder geopende browser en een nieuwe sessie.
