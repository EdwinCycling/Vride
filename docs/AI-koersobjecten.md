# AI-instructie voor koersobjecten in vRide

Gebruik deze opdracht bij het aankleden van een route. Werk in meters. Plaats alleen objecten waarvoor de routegeometrie, de actuele rijrichting en de vrije ruimte zijn gecontroleerd. De objecten veranderen geen tijdmeting, routekeuze, tegenstanders of trainerweerstand.

## 1. Bepaal de wedstrijdsituatie

Lees de werkelijk gereden lijn inclusief aanloop, omleidingen en de geselecteerde finish. Noteer route-ID, richting, variant, aantal rondes, passage, finishstation, eventuele sprint- en klimsegmenten. Controleer eerst op bestaande bogen, hekken, publiek en bewegwijzering. Hergebruik wat al klopt. Laat een vrije rit zonder wedstrijddoel vrij van finishclaims.

Gebruik assets/landscape-objects/race-placement.mjs. De functie raceMarkers({length,laps,reverse,distances}) geldt voor identieke rondes van length meter. Geef voor een onregelmatige combinatie de volledige gereden lengte als één passage en koppel station daarna aan het juiste deeltraject. Keer een al omgedraaide lijn geen tweede keer om. Gebruik de afstand langs het wegdek, nooit de afstand in vogelvlucht.

- station is het aantal gereden meters vanaf de start. source is de positie langs de oorspronkelijke ronde. lap is het nummer van de passage vanaf 1.
- Activeer een object alleen bij de juiste passage en het juiste doel. Op korte circuits kan dezelfde locatie meerdere betekenissen hebben. Toon één relevante boodschap per passage. Voorkom ook dat de finish bij de start verschijnt.
- Voorbeeld bij twee rondes van 4 km in omgekeerde richting. De rode boog hoort bij 7.000 gereden meter, op bronmeter 1.000 van ronde 2. Het bord 500 M staat bij 7.500 gereden meter, op bronmeter 500. De finish ligt bij 8.000 gereden meter, op bronmeter 0.
- Bereken bij tussensprints en bergprijzen apart vanaf het bevestigde einde van het segment. Maak duidelijk of het om SPRINT, SOMMET of FINISH gaat. Laat een tussendoel vervallen als de aankondiging voor verwarring met de eindfinish zorgt.

## 2. Kies een sobere opstelling

Dit zijn ontwerpvoorkeuren. Toets iedere plek opnieuw aan de route.

| Situatie | Voorkeur | Bij beperkte ruimte |
|---|---|---|
| 5, 3 en 2 km te gaan | Eén afstandsbord rechts op lange finales | Alleen het belangrijkste bord |
| 1.000 m | Rode vakwerkboog met 1 KM en driehoek | Bord 1 KM op hetzelfde station |
| 500, 300, 200 en 100 m | Kies leesbare borden, op een korte klim eventueel alleen 500 en 100 | Links proberen, anders overslaan |
| Finale vanaf circa 150 m | Korte hekdelen, publiek erachter, vlaggen om de 12–25 m | Eén zijde, onderbreken bij zijwegen |
| Laatste 50 m | Aaneengesloten hekken waar mogelijk, afwisselend open en bedrukt | Geen publiek op een afgrond of tegen een rotswand |
| Finish | Eén opblaasbare boog precies op de lijn, tribunes 8–25 m vóór de lijn op vlak terrein | Bestaande markering behouden, tribunes weglaten |
| Bergpas of haarspeld | Kleine groepen op ruime vlakke buitenbermen | Binnenbocht, monumenten, uitzicht en vluchtruimte vrijlaten |

Verplaats een afstandsbord nooit langs de weg om een obstakel te ontwijken. Verplaats alleen decoratie. Houd reclame ondergeschikt aan afstand, koersinformatie en de weg. Gebruik wisselende merken per blok, hoog contrast en een vaste seed per route, zijde en station. Gebruik aangeleverde logo’s indien beschikbaar. De ingebouwde voorbeelden zijn tekst.

## 3. Meet vóór plaatsing

Lokale assen in Three.js zijn +Y omhoog, −Z vooruit en +X rechts. Bereken de horizontale raaklijn uit punten vlak vóór en na het station. Gebruik de normaal naar rechts en de actuele rand van het asfalt inclusief uitloop. Zet bogen loodrecht op de rijrichting met de middenlijn als oorsprong. Houd palen verticaal. Draai linker hekken en tribunes lokaal π om Y. Laat het publiek naar de weg kijken en teksten naar de naderende fietser.

| Object | Oorsprong vanaf de asfaltrand | Benodigde ruimte buiten de weg | Lengte langs de weg |
|---|---:|---:|---:|
| arch | op de wegas | 1,79 m per kant | 2 m |
| inflatable incl. scheerlijnen | op de wegas | 2,65 m per kant | 4 m |
| distanceBoard | 1,01 m | 1,54 m | 0,8 m |
| feather met doek naar buiten | 2 m | 2,90 m | 1,30 m |
| grandstand incl. dak | 1,37 m | 5,75 m | 8,40 m |
| row per hek of paneel | 0,32 m | 0,77 m | 2,50 m |
| crowd per twee personen | gelijk aan hek | 1,98 m | 2,50 m |

Gebruik deze maten als eerste selectie. Controleer daarna de volledige gedraaide geometrie, inclusief bewegend doek, armen, borden, dak en verankering. Meet het terrein op hoeken, midden, voeten en langs de randen om de 0,5 m. Gebruik bij lange rijen korte losse secties die de bocht en hoogte volgen. Plaats iedere voet op de zichtbare bodem en controleer het wegdek op meerdere dwarsprofielen. Laat geen voet zweven of in het asfalt verdwijnen.

Roep checkRaceSite(kind,measure) aan voor elk object. Deze functie beoordeelt aangeleverde metingen. De routecode moet zelf hoogte, zicht en botsingen meten. Geef voor een boog beide zijden −1 en 1 plus overheadClear mee. Geef anders side en de meting van die zijde mee. Gebruik per zijde freeWidth in meters, relief als hoogteverschil over het steunvlak en de expliciete waarden clear, visible en grounded. Bij ontbrekende metingen geen plaatsing. Maximaal reliëf in de voorselectie is 8 cm voor een tribune en 12 cm voor andere delen. De uiteindelijke grondcontrole blijft verplicht.

- Controleer de vrije doorgang voor de hele rijbaan, inclusief stuur, peloton en camera. Reserveer de ruimte boven en onder het volledige bouwwerk. Controleer leidingen, bruggen, bomen, tunnelportalen, daken en naastgelegen lussen.
- Maak kruisingen, uitritten, bochtzicht, verkeersborden en herkenningspunten nooit onzichtbaar. Test op terrein, water, gebouwen, rotsen en overlap met eerder goedgekeurde objecten. Reserveer elke goedgekeurde plek direct.
- Beoordeel zicht vanaf 1,6 m fietshoogte op 80, 40, 15 en 3 m voor passage en direct erna. Controleer links, midden en rechts. Controleer tegengestelde rijrichting afzonderlijk. Houd vlaggen uit de leeslijn van cijfers en voorkom dat doeken door mensen slaan.

## 4. Bouw en controleer

Gebruik createRaceKit(THREE) uit assets/landscape-objects/race-kit.mjs. Voorbeeld voor een reeds goedgekeurde lokale opstelling op een vlakke weg van 7 m breed.

```js
const kit = createRaceKit(THREE);
const gate = kit.inflatable({width:7, text:'FINISH', brand:'vRide', color:'#124478', ink:'#ffffff'});
finishFrame.add(gate);
const rail = kit.row({count:4, brands:raceBrands});
rail.position.set(3.82,0,10);
finishFrame.add(rail);
const stand = await kit.grandstand({seed:'routeA-R-10', brands:raceBrands});
stand.position.set(4.87,0,10);
finishFrame.add(stand);
const flag = kit.feather({...raceBrands[0],phase:1.2});
flag.position.set(5.5,0,20);
finishFrame.add(flag);
const board = kit.distanceBoard({meters:500});
board.position.set(4.51,0,0);
frameAt500m.add(board);
```

Importeer createRaceKit en raceBrands samen. Gebruik aparte lokale frames per station. Voor de rode boog volstaat kit.arch({width:7,text:'1 KM',pennant:true}). Gebruik kit.row({count:2,fences:false,brands:raceBrands}) voor vrijstaande panelen. Bij een gewone publieksrij plaats je await kit.crowd({count:9,seed:'routeA-R'}) in hetzelfde frame als vier hekken. Een tribune heeft eigen publiek.

Werk alleen zichtbare groepen bij met group.userData.update?.(seconds), voor een vlag met (seconds,wind) en een relatieve windsterkte van 0 tot 2. Vermijd dubbel animeren van tribunerijen. Laad tribunes pas dicht bij de finale en meet het effect op frametijd. Gebruik bij lagere prestaties minder groepen of fans:false. Roep kit.dispose() aan bij het verlaten van de scène.

Open tools/race-kit-preview.html via de lokale projectserver voor een visuele controle en draai node --test tools/race-placement.test.mjs. Test daarna de echte route in beide richtingen, inclusief herstart, rondes, dag en nacht. Lever per kandidaat route-ID, richting, passage, station, doel, type, kant, onderbouwing, afmetingen, goedgekeurd of overgeslagen en reden. Voeg beelden van de echte rit toe. Een proefopstelling is geen vrijgave van een route.
