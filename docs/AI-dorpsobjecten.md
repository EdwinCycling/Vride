# AI-instructies voor dorpen, terrassen en rustplaatsen

Gebruik dit naast AI-koersobjecten.md. Houd een dorp herkenbaar aan zijn eigen kleuren, materiaal en straatbeeld. Laat lege stukken staan om de volgende plek betekenis te geven. De proefpagina tools/village-kit-preview.html is een compacte modellenproef. Gebruik de onderlinge afstanden daar niet als routeplan.

## Kies de plek vóór het model

1. Lees de route in de oorspronkelijke richting. Verzamel herkenbare pleinen, terrassen en uitkijkplaatsen uit de routegegevens. Controleer bestaande inrichting, inclusief koershekken en publiek. Gebruik geen tweede set op dezelfde plek.
2. Kies één hoofdmotief per plek. Een fontein past bij een dorpsplein, een bank bij een panorama. Combineer alleen met een bloembak als er vrije ruimte overblijft. Plaats geen meubilair op doorgaande bergwegen zonder rustplek. Laat tussen twee dorpen het landschap het werk doen.
3. Meet vanaf de buitenrand van de weg inclusief fietsstrook, goot en schouder. Houd daarnaast een vrije loopstrook van bij voorkeur 1,5 m. Meet het hele gedraaide grondvlak, de vier hoeken, alle voeten en de ruimte erboven. Geef alleen daadwerkelijk gemeten waarden door. De planner meet het terrein niet.
4. Houd kruisingen, uitritten, trappen, deuren, bordzicht, monumenten, stopplaatsen, bochtzicht en de rijlijn van groepen vrij. Reserveer ruimte in wereldcoördinaten, ook bij een haarspeld, lus of tegengestelde rijrichting. Vergelijk ook met reeds geplande objecten buiten de huidige tegel.
5. Zet het lokale nulpunt op de zichtbare bodem, Y omhoog en +Z naar de voorkant. Draai banken naar het uitzicht en laat ruimte voor benen. Centreer een parasol precies op een tafel. Controleer of het doek muren, bomen, andere parasols en luifels raakt. Geen losse parasol. Controleer helling en elk contactpunt na plaatsing. Sla ongeschikte locaties over.
6. Geef een fontein geen drinkwaterpictogram zonder bevestigde bron. Gebruik geen bloemen in winterse sneeuw en geen geopende parasols bij storm of gesloten terrassen.

## Ruimte en afwisseling

| Model | Toegestane plek | Breedte × diepte × hoogte in meter | Minimum tot hetzelfde type |
|---|---|---|---|
| bench | square, view, village | 2 × 0,88 × 1,04 | 85 m |
| flowers | square, terrace, village | 1,65 × 0,86 × 1,10 | 35 m |
| fountain | square, village | 2,10 × 1,24 × 1,67 | 1.500 m |
| shade | terrace met table op true | 2,65 × 2,65 × 2,95 | 4 m |

Dit zijn ontwerpkeuzes voor vRide. De planner vergroot iedere minimumafstand met 0–65% en kiest een andere uitvoering dan de vorige van dat type. Elke uitvoering heeft een nummer van 0 tot 3. De drie meter tussen twee kandidaten vervangt geen botsingscontrole. Controleer bij lussen ook de aansluiting tussen einde en begin. Verwijder bij conflicten eerst het minst belangrijke object.

Gebruik meters langs de fysieke route voor station. Gebruik side -1 voor links en 1 voor rechts. Gebruik bij omkeren of een volgende ronde hetzelfde opgeslagen plan. Kies voor gedeelde wegen een stabiele segmentcode en bronafstand. Maak het plan eenmaal vóór het laden van losse tegels. Verander de uitvoering niet tijdens de rit.

~~~js
import {createVillageKit,planVillage} from './assets/landscape-objects/village-kit.mjs';
const kit = createVillageKit(THREE);
const plan = planVillage('dorp-west', [{
  kind:'bench', place:'view', station:2180, side:1,
  width:2.4, depth:1.3, height:3, relief:0.012,
  grounded:true, clear:true, visible:true
}]);
for (const item of plan) {
  const obj = kit.make(item.kind,item.variant);
  // Gebruik hier het reeds gemeten en gereserveerde lokale frame.
  frameFor(item).add(obj);
}
~~~

Gebruik frameFor als eigen koppeling met de route. Ontbrekende metingen en een reliëf boven 4 cm vallen af. Roep voor zichtbare fonteinen obj.userData.update(seconds) aan met de verstreken tijd in seconden. Hergebruik één kit per scène en voer kit.dispose() uit nadat alle exemplaren zijn verwijderd. Deel de geometrie tussen exemplaren. Laat bloembakken en fijn servies eerst weg bij een krap renderbudget.

## Bestaande objecten

- Gebruik createCafeFurnitureLibrary uit assets/landscape-cafe-furniture.mjs met add(group, [[x,y,z,yaw], ...]). De tafelset gebruikt de bestaande positie als vaste basis voor kleur, stoelstand, ruglatten en kopjes. Gebruik stabiele coördinaten. Houd 1,1 m rondom het midden vrij. Laat niet elke tafel onder een parasol staan.
- De plantenatlas in assets/roadside-detail.mjs kiest bij actieve atlas op basis van de positie in de scène. Houd de oorsprong stabiel. Wissel ook de begrenzing en dichtheid van plantgroepen af. Vermijd een haag van gelijke hoogte buiten tuinen. Behoud regionale soorten.
- Combineer bestaand publiek en fauna alleen waar ze thuishoren. Reserveer loopruimte, laat een groep niet midden in de bloembak staan en houd dieren weg van de rijbaan.

## Controle

Bekijk vanuit het zadel op 60, 20 en 4 meter, in beide richtingen, na herladen en na een tweede ronde. Controleer op herhaling bij tegelgrenzen, zwevende voeten, flikkering, zicht en frametijd. Rapporteer per locatie bronstation, kant, type, variant, reservering, reden en resultaat. Test met node --test tools/village-kit.test.mjs tools/roadside-detail.test.mjs. Geef een route pas vrij met beelden uit de echte rit.
