# Zuid-Limburg | objecten voor de routebouwer

**Ontwerpstudies, HOLD voor plaatsing.** Geen automatische registratie op routes. Controleer opnieuw tegen de definitieve verbinding, actuele broncontouren en beide rijrichtingen. Bewaar de originele GPX en coördinaten buiten Git. Geen enkel ontwerp is een reconstructie van een genoemd pand.

## Contract

Importeer `createLimburgKit`, `limburgSites` en `reserveLimburg` uit `assets/landscape-objects/limburg-kit.mjs`. Meters, Y omhoog, +Z naar de ingang, oorsprong midden onder de reservering. Draai rond Y met `atan2(frontX,frontZ)` op basis van de werkelijke toegangsrichting. Een normaal naar het dichtstbijzijnde wegpunt bewijst geen ingang.

| Sleutel | Vrijhouden B × D × H (m) | Nabij | Veraf |
|---|---|---|---|
| cafe | 8 × 4,6 × 3,8 | Gevelmodule, hout, baksteen, glas, dubbelzijdig bord, twee tafels met stoelen, parasols en bloembakken | Vensters, tafels, parasols en bakken |
| brickChapel | 3 × 4 × 5 | Rode steen, natuurstenen boog, donker schubbendak, hoog traliewerk, beeldnis | Open boog, kruis, beeld en dak |
| marlChapel | 3 × 4 × 5 | Mergelkleur, pannendak, laag hek, beeldnis | Idem met eigen kleur |
| kiln | 9,6 × 3,6 × 4 | Drie diepe stookopeningen, verspringende steenlagen, overhangend groen | Drie gewelven en groen |
| courtyard | 25 × 22 × 9 | Vier vleugels, plint, houten luiken, poort van 3,6 m breed, erf van 14 × 10 m | Open poort, erf, ramen en daklijnen |

1. Begin met bestaande objecten. De cafégevel vervangt een passend leeg geveldeel tegen het achtervlak (z circa −2,24). Laat ten minste 1,6 m vrije middenstrook en een vlakke aansluiting op het pad. Geen terras over een fietspad. Gebruik bij minder ruimte het bestaande losse meubilair. Behoud de status ontworpen tot de inrichting is bevestigd.
2. Vergelijk ook gaten en terugliggende vleugels in het bronpolygoon. Vervang nooit een heel pand op grond van alleen de omsluitende rechthoek. Behoud de oorspronkelijke bebouwing bij afwijzing. Kies bij een open erf de bestaande farmsteadModel. Gebruik de oven alleen tegen een gecontroleerd talud met de openingen aan de zichtzijde.
3. Roep `reserveLimburg(kind,{x,z,yaw},env,proof)` eenmaal per fysieke plek aan. Geef de gedeelde ObjectIndex, ground, water, obstacleAt (ook paden en hekken) en roadDistance tot de buitenrand van alle wegdelen mee in env. Controleer de volledige contour ook geometrisch tegen smalle paden. De rastertest om de 0,5 m is aanvullend. Minimaal 1,5 m marge, maximaal 12 cm hoogtebereik en bij het terras 2 cm. Geen kanteling of automatische ophoging.
4. Vul proof.source met de bronverwijzing en proof.sight met minimaal twee verschillende camera's {x,y,z} vanaf beide naderingen. Zet finalRoute, fits, front en access pas op true na afzonderlijke controle van tracé, perceel, oriëntatie en doorgang. Deze verklaringen komen van de routebouwer. Controleer ook dat bochten, kruisingen en borden zichtbaar blijven.
5. Alleen bij ok volgt `const g=kit.make(kind,lod)`, `g.position.set(item.x,item.y,item.z)` en `g.rotation.y=item.yaw` met item uit de reservering. Gebruik één kit per wereld. Wissel near en far op dezelfde reservering, laad alleen zichtbare objecten en roep kit.dispose() aan na verwijdering van alle instanties. Verifieer contact, schaduwen en doorgang op fietshoogte.

## Proef op de voorlopige kaart van 31 december 2026

Raster maximaal 25 cm op de modelreservering. Lange as langs de gedraaide gebouwrechthoek, voor kapellen de lengteas van het dak. Bij cafés zijn bestaande ontwerpcentra en richtingen gebruikt. De nieuwe gevelmodule is groter dan de eerdere losse terrasopstelling van 5,8 × 3,1 m. De tabel toont hoogtebereik en kleinste gemeten afstand tot de wegzone in meters. Herhaal deze proef na iedere tracéwijziging.

| Locatie | Hoogte | Weg | Besluit |
|---|---:|---:|---|
| Broekhofkapel | 0,05 | 0,71 | Te dicht bij weg, oorspronkelijke contour raakt wegzone |
| Mariakapel 348004683 | 0,11 | 8,32 | Past voorlopig, identiteit en voorkant onbevestigd |
| Sieben | 0,36 | 5,63 | Te veel reliëf |
| Daelsweg | 0,65 | 15,15 | Te veel reliëf |
| Hoeve Blankenberg | 1,27 | 7,60 | Valt deels buiten contour |
| Kasteelhoeve Mheer | 6,14 | 89,14 | Valt deels buiten contour |
| Kruishoeve | 0,89 | 13,06 | Te veel reliëf |
| Gasterij A Gen Kirk | 0,22 | 4,61 | Geen vlakke basis |
| Herberg De Smidse | 0,20 | 2,99 | Geen vlakke basis |

## Bronnen en hergebruik

Eigen procedurele geometrie en bestaande vRide-materialen onder de projectvoorwaarden. Geen geïmporteerde foto's, modellen, logo's of externe texturen. Bronpagina's uitsluitend als vormreferentie. Kaartcontrole op de lokale routevoorvertoning met © [OpenStreetMap-bijdragers](https://www.openstreetmap.org/copyright), ODbL. Behoud bronvermelding bij kaartpublicatie.

- [A Gen Kirk](https://agenkirk.nl/) als horecareferentie. Gevelwerk uit herriot/buildings, meubilair uit landscape-cafe-furniture en parasols uit village-kit. Alleen generieke functieaanduiding CAFÉ. Gebruik uitsluitend geverifieerde plaatsnamen op wegwijzers.
- [Broekhofkapel](https://www.kerkgebouwen-in-limburg.nl/kerken/slenaken/mariakapel-slenaken-broekhofkapel) voor boog en traliewerk. [Heilige Familie in Strabeek](https://www.kerkgebouwen-in-limburg.nl/kerken/strabeek/h-familiekapel-strabeek) afzonderlijk onderzocht voor gevelkruis en lichte binnenruimte. Geen zekere koppeling met de Mariakapel uit de tabel.
- [Gemeente Voerendaal](https://www.voerendaal.nl/over-voerendaal/toerisme-erfgoed/kalkovens-in-voerendaal) voor de streekcontext. Het aantal openingen is een ontwerpkeuze. De vorm van Sieben of Daelsweg vereist afzonderlijke verificatie.
- [Blankenberg, RCE](https://kennis.cultureelerfgoed.nl/index.php/Monumenten/34651) voor de gesloten opzet. Het bestaande open erf levert geen doorgaande poortvleugel.
- Wijngaard behouden op bestaande bronpercelen. De preview heeft palen, draden, blad en trossen. De Ventoux-rijen zijn routegebonden. Controleer volledige draadsegmenten in holle percelen en langs paden. Gebruik seizoenskleuren uit flora-library bij latere integratie. Geen geverifieerde hoogstamboomgaard gevonden. Voor hoogtevolgende muren eerst wallPath uit herriot/land en bestaande steenmaterialen testen. Geen extra modellen voor deze drie onderwerpen.
- Hergebruik roadside-detail en flora-library voor bermen, placement-wildlife en wildlife-studio voor dieren, race-kit en spectator-studio voor koersobjecten, route-life voor dorpsleven en landscape-road-landmarks voor klimmarkeringen.

## Controle

Voer `node --test tools/limburg-kit.test.mjs` uit. De tests gebruiken twee synthetische posities, rotatie, zwak en sterk hellend terrein, reserveringen en stralen door doorgangen. Serveer de projectmap via HTTP en bekijk `tools/limburg-kit.html` en `tools/limburg-kit.html?far` in Chrome. De ontwerpbeelden tonen alleen de modellen. Een ritcontrole blijft nodig na goedgekeurde plaatsing.
