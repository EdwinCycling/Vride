# Achtergrond bij de oorspronkelijke overdracht

De actuele integratie gebruikt de gedeelde plaatsingsengine. Zie [James Herriot Country](james-herriot-landscape.md) voor de huidige werkwijze en controle.

# Yorkshire Dales rond 1940 · overdracht aan Luna

De collectie draait afzonderlijk van andere regio’s. De acht proefbeelden gebruiken een fictieve ondergrond. De gebouwen zijn eigen interpretaties. Gebruik de echte dalen, hellingen, oeverprofielen en bochten van de route. Een proefbeeld is geen plaatsingsbewijs.

## Inbouwen in vijf stappen

1. Neem de volledige map [herriot](../assets/landscape-objects/herriot/) mee. Gebruik alleen bij region `yorkshire-dales` en year 1940 een dynamische import van index.mjs en placement.mjs. Gebruik de bestaande Three.js 0.160.0 en de importmap van vRide voor three en three/addons/. Controleer in de uiteindelijke build dat het JSON-bestand, de modules, de sprig en de drie bestaande GLB’s beschikbaar zijn.
2. Haal [manifest.json](../assets/landscape-objects/herriot/manifest.json) eenmaal op. Maak per bronsegment en fysieke plek één blijvende anchor op basis van bijvoorbeeld perceel en zijde. Meet één keer in de oorspronkelijke richting. Plan eerst bruggen, muren en doorgangen, dan gebouwen, vervolgens mensen, dieren en begroeiing. Reserveer dezelfde ruimte in de gedeelde index als die van Race, Village en RouteLife.
3. De werkbasis heeft geen gedeelde VillagePlacement-export om rechtstreeks te importeren. De Village Kit en createRouteLife op de andere ontwikkeltak gebruiken een eigen planner. Deze collectie heeft daarom een expliciete adapter. Koppel de bestaande terreinscan en index aan de twee functies measure en reserve hieronder. Importeer geen moderne terrassen, parasols, campers of sponsorborden in een historische wijk.
4. Houd per zichtbaar segment een groep bij. Gebruik detailAt en het bestaande laadbudget en zichtveld. Verwijder onzichtbare groepen en negeer late asynchrone resultaten van al vrijgegeven segmenten. Laad pas na goedkeuring. Bewaar stabiele seeds bij rondes, omkeren en combinaties. Maak geen tweede reservering als dezelfde fysieke groep al bestaat.
5. Controleer uit beide richtingen, na herladen, bij een tweede ronde, bij wisseling van detailniveau en op de grens met aangrenzende tegels. Leg per locatie de beslissing, foto's op 30, 15 en 5 m van de fiets, terreinprofiel, botsingen en gemeten frametijd vast. Controleer de winkelgevels en uithangborden ook op ooghoogte.

~~~js
// Voor een module in de hoofdmap van vRide. measure en reserve komen uit de route-engine.
const base = new URL('./assets/landscape-objects/herriot/', document.baseURI);
const {createHerriot, prefix, ids, category, scenes, breeds} =
  await import(new URL('index.mjs', base));
const {manifestURL, planHerriot, physicalKey, detailAt} =
  await import(new URL('placement.mjs', base));
const response = await fetch(manifestURL);
if (!response.ok) throw Error('Yorkshire catalog unavailable');
const manifest = await response.json();
const assets = new Map(manifest.assets.map(a => [a.id, a]));
const kit = createHerriot();
const points = await Promise.all(candidates.map(p => measure(p, assets.get(p.id))));
const plan = planHerriot(manifest, points, {reserve, season:'summer'});
async function createVisible(item, distance) {
  const lod = detailAt(assets.get(item.id), distance);
  if (!lod) return null;
  const obj = await kit.make(item.id, {...item, lod});
  obj.position.set(item.x, item.y, item.z);
  obj.rotation.y = item.yaw;
  return obj;
}
~~~

### Meetcontract

Geef per punt het volledige id, region, year, habitat, niet-lege strings segment en anchor, bronstation station, x/y/z, yaw in radialen, slope in procent, roadWidth, width, depth en headroom in meters. Meet width langs lokale X, depth langs Z en headroom vanaf het draaipunt. Gebruik bij een straatwand een onveranderlijke facadeIndex vanaf nul per pand. De vier varianten zijn ontwerpsleutels. Bij sommige objecten blijft het ontwerp bewust gelijk.

- Lever grounded, sightClear, doorsClear, junctionClear, waterChecked, roadClear en accessClear uitsluitend na werkelijke meting als true. Ontbrekende metingen blokkeren plaatsing. Loop de buitenrand en alle steunpunten na. Controleer ondergrond, weg, bestaande elementen, gebouwen, botsingen met andere segmenten, deurzwaai en erfpoorten.
- reserve(item, asset, point) moet synchroon en atomair controleren én reserveren. Geef alleen true terug bij succes. Draai alle footprint-hoeken om de lokale oorsprong. Gebruik de asymmetrische min/max uit het manifest en reken de extra ruimte uit clearance mee. Leg extra ruimte aan de voorzijde van een deur. De marges zijn ontwerpmarges. Houd in dorpen waar mogelijk 1,5 m loopruimte, en altijd de gehele rijbaan en de zichtlijn van de groep vrij.
- Controleer bij water waterMatch, bij bruggen ook banks, bij losse bouwdelen hostChecked en bij de kudde sweptClear. Gebruik bij bewegend verkeer moving, leftHand en sweptClear. De planner meet geen terrein. Laat ontbrekende of onveilige plekken leeg en gebruik skipped bij het nalopen van de route.
- Laat de weg in de eigen road-engine. Op bruggen is lokale +X de rijas, Y=0 de bovenkant van het dek. Sluit road-sockets aan beide uiteinden aan, voorkom dubbele wegvlakken en plaats de wegafwerking een fractie boven het dek. bridgeBeck heeft 5,14 m totale lengte en 2,84 m vrije breedte, bridgeRiver 20,82 en 4,75 m. Pas een brug alleen toe als het bestaande profiel en de veiligheidsmarge passen. Verifieer landhoofden, waterhoogte en de fundering van alle pijlers.
- Gebruik voor doorlopende muren kit.wall([[x,y,z],...], {seed,high,lod}). Geef de zichtbare bodem om de 0,5–1,5 m in lokale meters. Splits bij een haakse hoek, bij een poort en bij elke inrit. Deel een eindpunt, dwarsrichting en grondhoogte tussen opeenvolgende stukken. Gebruik voor aansluitingen op bochten bij voorkeur één pad door de hele bocht. Controleer de uitstekende dekstenen. Laat geen muur door een erf of rijbaan lopen. Verwijder maatwerk met wall.userData.release() na het loskoppelen.
- Een groepsmodel gaat uit van een vlak erf. Plaats bij ongelijk terrein de onderdelen via connections en meet hun voeten afzonderlijk. Neem bij de kudde de loopcirkel met straal 4,1 m en extra marge voor kop en staart mee. Bij onvoldoende ruimte losse dieren gebruiken. De kudde stuurt niet zelfstandig om obstakels heen.
- Roep voor zichtbare modellen obj.userData.update(seconds, travelledMetres, mode) aan. Kies rest, graze of walk. Schapen en koeien laten hun kop zakken, de collie in flock loopt bij graze rondom. Gebruik afstand nul voor stilstaande dieren. De eenvoudige afstandsmodellen hebben minder beweging. Gebruik voor een rijdend model kit.follow(obj, sample, seconds, metres). sample(metres) levert x, y, z, yaw, pitch, roll en reserved:true van een goedgekeurd linksrijdend traject. Bij false niet verder bewegen. Lokale +Z is voorwaarts. Wielen draaien volgens afstand gedeeld door straal. De bibliotheek verzorgt geen verkeerssimulatie.
- Eén kit per gebied. Geometrie en materialen worden gedeeld. Verwijder scene-instanties zonder hun gedeelde materialen te wissen. Roep await kit.dispose() aan als het hele gebied verdwijnt.

## Object-ID’s en regie

Gebruik steeds voorvoegsel `yorkshire.1940.`, bijvoorbeeld `yorkshire.1940.drovers`. Alleen kit.make accepteert ook de korte naam.

| Familie | Korte namen |
|---|---|
| Gebouwen | drovers, skeldale, skeldaleOpen, cottage, terrace, corner, grocer, baker, cycles, store, farmhouse, barn, fieldBarn, byre, fold, hall, moorInn, tower |
| Losse delen | door, window, chimney, slateRoof, pubSign |
| Dorp en erf | lamp, postbox, bench, table, pot, flowerbox, stall, crate, sack, basket, cheese, bread, greens, eggs, fruit, wool, churn, barrow, hay, bag |
| Landschap | wallLow, wallHigh, wallCurve, wallT, gate, gardenGate, estateGate, bridgeBeck, bridgeRiver, bank, cliff, pavement, boulder, waterfall, drive, setts |
| Vervoer | seven, eight, van, tractor, cart, roadster, carrier |
| Dieren | swaledale, sheep, lamb, friesian, shorthorn, horse, pony, collie, squirrel, curlew, lapwing, skylark, grouse |
| Planten | oak, ash, birch, beech, hedge, fern, heather, meadow, grass, shrub, lichen |
| Mensen | vet, farmer, farmwife, resident, shopkeeper, visitor |
| Groepen | pub, surgery, square, yard, estate, isolatedInn, conversation, call, repair, flock, produce, milkDelivery, marketPeople, wagon, riverbank |

**Darrowby.** Gebruik square, pub en surgery eenmalig. Kies het gebouw zonder entourage als de hele groep niet past. Plaats het bord aan de pub, laat het tuinhek en de praktijkdeur vrij. Reserveer de markt langs de randen. Onderbreek zichtlijnen met terugliggende rooilijnen en lage muurtjes. Varieer breedte, verf en boogrichting tussen buren. Geen hedendaagse wegmarkeringen, reclame, plastic, straatmeubilair of verlichting.

**Dal en boerenerven.** Volg perceelgrenzen, gebruik asymmetrische veldjes met muren, een enkel veldschuurtje, verspreide bloemen en korte groepen schapen. Kies hooguit één verhaaltje per erf. Gebruik call bij een veeartsbezoek, repair aan een muur of milkDelivery bij een erfpoort. Houd de toegang vrij. Gebruik oude loofbomen in de luwte en varens langs beken. Gebruik spring, summer of autumn voor de vegetatie.

**Hoogvlakte.** Laat grote stukken kaal. Plaats heide in losse vlekken en kalksteen alleen waar het terrein dit onderbouwt. Gebruik isolatedInn hooguit eenmaal, met lage muur en klein erf. Geen opeenvolging van pubs of markten. Laat de horizon op de pas open. De waterval is een los model voor een hoogteverschil. Waterstroming en oeveraansluiting blijven bij de routebouwer.

## Controle en kosten

Open via de lokale projectserver [herriot-preview.html](../tools/herriot-preview.html). Kies ?view=market, pub, farm, valley, bridge, pass, inn, meadow of sheet. Kies ?view=model-drovers&angle=back voor achteraanzicht, front voor vooraanzicht, zonder angle voor schuin. Voeg &season=autumn toe voor herfst. De proefomgeving bevat eigen decor en een bewegend wateroppervlak.

Voer vanuit de projectmap `node --test tools/herriot.test.mjs` en `python tools/herriot-check.py` uit. Het tweede commando gebruikt Playwright en Chrome en vergelijkt de browsergeometrie met het manifest. Gebruik na bewuste wijziging `python tools/herriot-check.py --manifest --images .vride-local/herriot`. Controleer de verschillen voor commit. Bij een andere checkout met CRLF kunnen tekstbestandsgroottes afwijken.

| Model | Driehoeken nabij | Veraf | Materialen nabij | Meshes nabij |
|---|---:|---:|---:|---:|
| bench | 192 | 192 | 1 | 1 |
| stall zonder goederen | 876 | 876 | 2 | 2 |
| fieldBarn | 952 | 320 | 5 | 5 |
| wallLow per 8 m | 5.568 | 192 | 2 | 2 |
| bridgeRiver | 2.100 | 252 | 3 | 3 |
| pub | 18.090 | 5.184 | 8 | 28 |
| square | 49.586 | 16.776 | 12 | 83 |
| yard | 42.114 | 7.992 | 17 | 74 |
| flock | 37.328 | 1.204 | 19 | 131 |

De bestaande Village Kit-bank meet 832 driehoeken. De bestaande gevulde RouteLife-kraam meet 20.952. De kale nieuwe kraam heeft losse goederen, dus vergelijk voor een complete kraam ook produce. Dit zijn geometriekosten en geen gemeten fps. Gebruik het gedetailleerde flock alleen binnen 28 m en wissel bij een krap budget eerder. Hergebruik vaste geometrie via instancing bij veel gras en splits muren in zichtbare secties. Verwijder eerst accessoires. De tien JS-modules zijn samen 53.340 bytes vóór compressie. De al aanwezige GLB’s en bladtextuur laden op aanvraag. Het manifest specificeert gedeelde bestanden één keer onder files.

## Beeldbronnen en rechten

Eigen procedurele gebouwen, voorwerpen en figuren. De collectie verbeeldt een periode en geen exacte reconstructie van een filmset. Geen acteursportretten of filmbeelden. De geometrie van dieren gebruikt [vinish.dev](https://vinish.dev/free-3d-models/animals) onder CC BY 4.0 met gewijzigde schaal, hoorns, vacht en animatie. Bewaar [de attributie](../assets/wildlife/ATTRIBUTION.md) en [bladlicentie](../assets/near-tree-broadleaf-spray.LICENSE.md) voor de CC0-bladtextuur van ambientCG.

Vergelijk de proefbeelden met [Swaledale](https://www.yorkshiredales.org.uk/points-of-interest/swaledale) voor hooilanden, muurtjes en schuren en [Buttertubs Pass](https://www.yorkshiredales.org.uk/places/buttertubs_pass/) voor het open profiel van de pas. De testheuvels zijn eenvoudiger en ronder dan het echte reliëf. Gebruik [Visit North Yorkshire](https://visitnorthyorkshire.com/stories-inspiration/north-yorkshire-on-screen) voor de dorpssfeer en [Historic England](https://historicengland.org.uk/listing/heritage-gateway/results/record/0d636742-8028-4a8c-8b7c-e1f9aaf2d338/46591) voor het landhuis als referentie.

