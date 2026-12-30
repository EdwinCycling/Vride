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

Verplaats een afstandsbord nooit langs de weg om een obstakel te ontwijken. Verplaats alleen decoratie. Houd reclame ondergeschikt aan afstand, koersinformatie en de weg. Gebruik wisselende merken per blok, hoog contrast en een vaste seed per route, zijde en station. Gebruik aangeleverde logo’s indien beschikbaar. Zie het register in hoofdstuk 5.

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

## 5. Ploegen, fietsmerken en bergprijzen in 2026

Lees de campagne uit `assets/landscape-objects/race-sponsors.mjs`. Gebruik de lokale logoatlas eenmaal per scène. Bij een ontbrekend bestand blijven kleuren en tekst bruikbaar. De fietsmerken zijn typografische reclame. De ploegkleuren zijn benaderingen voor leesbaarheid. De beelden zijn proefmateriaal, geen bevestiging van een sponsorovereenkomst. Controleer gebruiksrechten en definitieve logo’s vóór publicatie. Voor Canyon//SRAM, Liv en L’IMAD staat het sponsorbeeld op het bord. UAE Emirates en FDJ gebruiken een ouder embleem naast de bijgewerkte naam.

| Plek | Opstelling |
|---|---|
| Dorpspassage, tussensprint of ruime buitenzijde van een haarspeld | Kies een zichtbaar recht stuk van 10 m. Laat het publiek achter de hekken staan. Houd de volgende 30 m vrij van reclame. |
| Laatste kilometer | Laat de rode driehoek en het afstandscijfer domineren. Plaats pas na de boog een ploeg met het bijbehorende fietsmerk. |
| Vanaf 150 m voor de finish | Wissel per 20–40 m van ploeg. Gebruik links en rechts dezelfde combinatie met tegengestelde nadruk. Onderbreek bij obstakels en laat ook open hekken zien. |
| Bergprijs | Gebruik alleen een bevestigde top. Kies vanaf 120 m voor de top één of twee blokken van 10 m en herhaal dit zo mogelijk op 30–20 m. Red Bull rechts, één biermerk links. Wissel het bier per top. Geen reclame in de zichtlijn van het Simpson-monument of het officiële pasbord. |
| Top op de finishlijn | Eén finishboog. Behoud de bergreclame langs de weg. Zet geen tweede boog of dubbele afstandsreeks neer. |

Kies de divisie M of W volgens de wedstrijd. Gebruik als index een stabiel volgnummer vanaf nul per campagne, bij bergprijzen het volgnummer van de top. Houd dezelfde index aan beide zijden en binnen één zone. Met alcohol op false blijft naast Red Bull alleen Heineken 0.0 over.

```js
import {raceCampaign,loadRaceLogos} from './assets/landscape-objects/race-sponsors.mjs';
import {createRaceKit} from './assets/landscape-objects/race-kit.mjs';
const kit = createRaceKit(THREE,await loadRaceLogos().catch(()=>null));
const ad = raceCampaign({zone:'summit',index:3,side:1,division:'M'});
// Gebruik afzonderlijk goedgekeurde frames. Spiegel links met een halve draai om Y.
railFrame.add(kit.row({count:4,brands:ad.brands}));
railFrame.add(await kit.crowd({count:8,seed:'top-4-rechts'}));
flagFrame.add(kit.feather({...ad.flag,phase:1.6}));
topFrame.add(kit.arch({width:7,text:'SOMMET',brand:'Red Bull',color:'#11224d',pennant:false}));
```

Gebruik zone `final` voor ploeg en fietsmerk. Kies bij een tribune `brands:ad.brands.filter(Boolean)` en laat het losse publiek daar weg. Laat bij een smalle berm eerst vlaggen weg en kort de hekrij in met evenredig minder publiek. Toon geen publiek zonder afscheiding in een koersvak. Controleer via de keuzelijst in de preview de standen WorldTour en Bergprijs.

### Register en beeldbronnen

De nummers verwijzen naar de vakken van 180 × 180 pixels in race-logos-2026.jpg, zes per rij vanaf linksboven. MW gebruikt één ontwerp voor beide divisies. De bronlinks zijn voor beheer. Tijdens de rit wordt geen extern beeld opgehaald.

| ID | Divisie | Ontwerp en beeldbron | Fiets |
|---|---|---|---|
| 0 | M | [Alpecin Premier Tech](https://www.todomountainbike.net/competicion/alpecinpremier-tech-nueva-etapa-equipo-mathieu-van-der-poel) | CANYON |
| 1 | M | [Bahrain Victorious](https://cyclingflash.com/team/bahrain-victorious-2026) | BIANCHI |
| 2 | M | [Decathlon CMA CGM](https://shop.decathloncmacgmteam.com/en) | VAN RYSEL |
| 3 | M | [EF Education EasyPost](https://firstcycling.com/team.php?l=32814&riders=2) | cannondale |
| 4 | M | [Groupama FDJ United](https://cyclingflash.com/team/groupama-fdj-united-2026/stats) | Wilier |
| 5 | M | [Netcompany INEOS](https://www.wielerflits.nl/wielerploegen/netcompany-ineos-cycling-team-2026) | PINARELLO |
| 6 | MW | [Lidl Trek](https://www.granfondoguide.com/Contents/Index/7385/lidl-partners-with-trek-to-become-the-main-sponsor-of-the-lidltrek-road-cycling-team) | TREK |
| 7 | M | [Lotto Intermarché](https://www.wielerflits.nl/wielerploegen/lotto-intermarche-2026/) | ORBEA |
| 8 | MW | [Movistar Team](https://firstcycling.com/team.php?l=21823) | CANYON |
| 9 | M | [NSN Cycling Team](https://cyclingflash.com/team/nsn-cycling-team-2026) | SCOTT |
| 10 | M | [Red Bull BORA hansgrohe](https://cyclingflash.com/team/red-bull-bora-hansgrohe-2026) | SPECIALIZED |
| 11 | M | [Soudal Quick-Step](https://soudal-quickstepteam.com/en/news/soudal-quick-step-to-bredene-koksijde-classic) | SPECIALIZED |
| 12 | M | [Jayco AlUla](https://www.velopack.fr/4988-en-2023-le-team-bike-exchange-jayco-devient-le-team-jayco-alula) | GIANT |
| 13 | MW | [Picnic PostNL](https://cyclingflash.com/team/team-picnic-postnl-2026) | LAPIERRE |
| 14 | MW | [Visma Lease a Bike](https://www.wielerflits.nl/wielerploegen/team-visma-lease-a-bike-women-2026) | cervélo |
| 15 | M | [UAE Team Emirates XRG](https://brandfetch.com/uaeteamemirates.com) | COLNAGO |
| 16 | MW | [Uno-X Mobility](https://cyclingflash.com/team/uno-x-mobility-2026) | RIDLEY |
| 17 | M | [XDS Astana Team](https://cyclingflash.com/team/xds-astana-development-team-2025) | X-LAB |
| 18 | W | [AG Insurance Soudal](https://aginsurance-soudal.com/) | SPECIALIZED |
| 19 | W | [CANYON //SRAM](https://www.truemed.com/shop/partners/canyon) | CANYON |
| 20 | W | [EF Education Oatly](https://cyclingflash.com/team/ef-education-oatly-2026) | cannondale |
| 21 | W | [FDJ United SUEZ](https://cyclingflash.com/team/fdj-suez-women-2025) | SPECIALIZED |
| 22 | W | [Fenix Premier Tech](https://www.todomountainbike.net/competicion/alpecinpremier-tech-nueva-etapa-equipo-mathieu-van-der-poel) | CANYON |
| 23 | W | [Human Powered Health](https://landing.humanpoweredhealth.com/run-guide) | FACTOR |
| 24 | W | [Liv AlUla Jayco](https://www.liv-cycling.com/global) | Liv |
| 25 | W | [SD Worx Protime](https://en.wikipedia.org/wiki/Team_SD_Worx%E2%80%93Protime) | SPECIALIZED |
| 26 | W | [UAE Team L’IMAD](https://x.com/saif_aldareei/status/2064334393448284210) | COLNAGO |
| 27 | Top | [Red Bull](https://in.pinterest.com/pin/red-bull-logo-png-transparent-background-4096-x-3818--371476669277506554/) | – |
| 28 | Top | [Heineken 0.0](https://catalog.lwc.co.uk/heineken-0-0-20ltr-keg/) | – |
| 29 | Top | [Amstel](https://seekvectors.com/post/amstel-bier-logo) | – |
| 30 | Top | [Duvel](https://thebrandboy.com/famous-beer-logos/) | – |
| 31 | Top | [Kwaremont](https://www.mitra.nl/product/kwaremont-tripel-33cl) | – |
| 32 | Top | [Stella Artois](https://commons.wikimedia.org/wiki/File%3AStella_Artois_new_logo.png) | – |
