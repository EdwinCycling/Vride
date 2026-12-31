# Vlaanderen / Flanders

De routecollectie bevat Vlaanderens Mooiste en de Vlaamse heuvelroutes in beide richtingen. De bestaande ronde gebruikt de aanwezige GPX voor de weg over Oude Kwaremont en Paterberg. De extra wegen zijn ontworpen virtuele wegen met eigen hoogteprofielen. Hun ligging, lengte en ondergrond zijn interpretaties en vormen geen ingemeten navigatie in België.

## Netwerk

| Route | Inhoud |
| --- | --- |
| Noordlus | Kanarieberg, Molenberg en Taaienberg, met de Kruisberg in afdaling |
| Zuidlus | Kruisberg/Hotond, Valkenberg, Steenbeekdries en Berg Ten Houte |
| Heuvellus | Kruisberg/Hotond, Koppenberg, Berendries en de zuidelijke hellingen |
| Noord & zuid | Twee lussen via hetzelfde westelijke kruispunt |
| Kernronde · 8 hellingen | De ontworpen kernronde |
| Kernronde × 2 | Twee omlopen over dezelfde fysieke wegen |
| Ronde van Vlaanderen · heuvelnetwerk | De bestaande GPX-ronde en de ontworpen omloop, verbonden via een aparte weg |
| E3 Classic · kasseienlus | Kwaremont en Paterberg, verbonden met Kruisberg, Koppenberg en Berendries |
| Dwars door Vlaanderen · heuvelrit | Via Taaienberg, Molenberg, Kanarieberg en Kruisberg |

Elke route heeft een terugvariant. De terugvariant rijdt het wegennet in omgekeerde volgorde en richting. Daardoor worden de hellingen die op de heenroute beklommen worden op de terugroute afgedaald. De losse klim- en afdaalkaarten gebruiken dezelfde fysieke wegdelen. De bestaande tijdrit Flanders Classic en de afzonderlijke Oude Kwaremont en Paterberg blijven vindbaar in de collectie.

De fysieke graaf in assets/flanders-network.mjs bevat negen ontworpen klimwegen, verbindingswegen, drie korte erfwegen en één aansluiting op de bestaande ronde. De kruispunten worden ook door de vrije navigator gebruikt. Herhaalde rondes gebruiken dezelfde geometrie en objectidentiteiten.

| Ontworpen klim | Lengte circa | Hoogtewinst | Breedte | Kasseien |
| --- | ---: | ---: | ---: | --- |
| Molenberg | 477 m | 32 m | 4,4 m | Laatste deel |
| Taaienberg | 555 m | 38 m | 4,0 m | Grootste deel |
| Koppenberg | 561 m | 70 m | 3,3 m | Bijna de hele klim |
| Berendries | 837 m | 66 m | 5,3 m | Middendeel |
| Valkenberg | 553 m | 43 m | 5,0 m | Middendeel |
| Steenbeekdries | 670 m | 38 m | 4,1 m | Grootste deel |
| Berg Ten Houte | 824 m | 57 m | 4,8 m | Middendeel |
| Kanarieberg | 766 m | 57 m | 5,0 m | Middendeel |
| Kruisberg/Hotond | 1.473 m | 58 m | 5,4 m | Eerste deel |

De tabel beschrijft de virtuele modellen, geen officiële klimmetingen. Voor de oorspronkelijke ronde blijven de GPX-stations en bestaande lokale kasseibehandeling leidend.

## Uitvoering volgens de routeblauwdruk

- De netwerkcoördinaten en hoogteprofielen zijn ontworpen. De oorspronkelijke Vlaanderens Mooiste-weg blijft een geregistreerde GPX met een ontworpen sluitingsweg. De nieuwe aansluiting is ontworpen.
- De wegen delen de bestaande rijoppervlakken, fysieke wegbreedtes en kasseimaterialen. De ondergrond en rolweerstand volgen dezelfde weg in beide richtingen.
- Een begrensd terreinveld volgt de ontworpen hellingen. De rand sluit op het wereldterrein aan. Bij vreemde wegen blijft het bestaande terrein leidend.
- Dorpskernen en erven gebruiken de bestaande Village Kit. De erftoegangen zijn afzonderlijke verbonden wegen. Plaatsing controleert helling, doorgang, zicht en bestaande objecten.
- De bestaande Vlaamse vegetatiegroepen leveren wilg, knotwilg, eik, haag, gras en schermbloemen. De regionale fauna gebruikt bestaande modellen. De koersplanner gebruikt de bestaande hekken, borden, publiek en vlaggen rond de klimtoppen.
- Klimborden en dalingsborden gebruiken gemeten vrije plaatsen naast de weg. Onveilige plaatsen worden overgeslagen. De plaatsing kan verschillen door de actuele zichtlijnen en bezetting.
- De nieuwe ronden zijn een ontwerp geïnspireerd op Vlaamse wedstrijden. Ze volgen geen exacte officiële wedstrijdroute. De bronstatus moet behouden blijven bij latere vervanging door gemeten gegevens.

## Aanvullende bronnen

- [Flanders Classics, parcours Ronde van Vlaanderen](https://www.flandersclassics.be/nl/nieuws/parcours-ronde-van-vlaanderen-2023-bekendgemaakt) voor de namen en de opeenvolging van bekende hellingen.
- [Parcourskaart Flanders Classics](https://www.flandersclassics.be/nl/files/5d09a406-e1d6-11ee-a46a-0050569301fd/1710402129) voor routecontext en kasseistroken.
- [Inventaris Onroerend Erfgoed, Taaienberg](https://inventaris.onroerenderfgoed.be/aanduidingsobjecten/49004) en [Molenberg](https://inventaris.onroerenderfgoed.be/erfgoedobjecten/200868) voor het historische wegkarakter.
- [Inventaris Onroerend Erfgoed, Steengat](https://inventaris.onroerenderfgoed.be/aanduidingsobjecten/8886) voor de kasseiwegcontext.

Voor een geografisch getrouwe uitbreiding zijn per wegdeel een bruikbare GPX of OSM-geometrie, bron en licentie, een hoogtebron en een overzicht van kasseistroken nodig. Controleer aansluitingen en rijrichting op de bron. Vervang een ontworpen deel pas nadat de volledige aansluiting en het terrein zijn gecontroleerd.

## Opdracht voor Astra

Gebruik eerst de bestaande modellen in assets/landscape-objects, de Village Kit, koersobjecten en flora- en faunastudio's. Ontwerp de volgende aanvullingen als ze in de bibliotheek nog geen eigen model hebben. Lever per model een stabiele ID, afmetingen in meters, voetafdruk, plaatsingsregels, laag en hoog detailniveau, en een kleine controleomgeving.

| Prioriteit | Model | Ontwerp en plaatsing |
| --- | --- | --- |
| 1 | Vlaamse straat- en klimsignalisatie | Plaatsnaamborden, straatnaamborden, klimstart en top met wisselbare tekst en correcte leesrichting. Gebruik bestaande bordframes en vrije ruimte naast de weg. |
| 1 | Vlaamse dorpskern | Bakstenen gevels met varianten in dak, raam, voegwerk en voordeur, kerk met kerkhofmuur, café en kleine winkel. Gebruik de bestaande kerk van Kwaremont als vertrekpunt. Deuren en stoepen moeten vrij blijven. |
| 1 | Kasseiweg en holle weg | Materiaalvarianten voor oude natuursteen, voegen, reparaties en bermen. Voor Koppenberg en Taaienberg ook een terreinprofiel met begroeide taluds, vrije rijbaan en aantoonbaar vloeiende overgangen. |
| 2 | Hoeve en erf | Rode baksteen, schuur, poort, erfverharding, silo en landbouwhek in varianten. Zorg voor een echte toegang vanaf de ontworpen erfweg. |
| 2 | Vlaamse koersdag | Supporters met vlaggen en jassen, mobiele dranghekken, kleine koerskramen en klimborden. Gebruik bestaande koersobjecten en sponsors volgens de huidige bibliotheekafspraken. Geen mensen in de rijlijn. |
| 2 | Akkerranden en houtkanten | Variatie op de bestaande wilg, eik, knotwilg, haag en schermbloem. Voeg gewasstroken en veldpoorten toe met seizoenen en rustige stukken. |
| 3 | Regionale fauna | Gebruik bestaande koeien, paarden, schapen, hazen en vogels. Voeg alleen ontbrekende soorten toe, bijvoorbeeld een veldleeuwerik of patrijs, met passende habitat en eenvoudige animatie. |

Beoordeel alle objecten vanaf de fiets in beide richtingen. Controleer grondcontact, zichtlijnen, vrije doorgang, detailniveaus en herhaalde rondes. Lever de modellen aan met een inventarislijst en eventuele bronvermelding.
