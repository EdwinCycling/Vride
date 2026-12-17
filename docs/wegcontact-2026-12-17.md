# Wegcontact voor rijder en AI · 1.20261217.02

Speler, wedstrijd-AI, pacers en online modellen gebruiken de getekende route als plaatsingsbron. Het asfalt en het grindpad worden op dezelfde driehoeken gecontroleerd; in Sahara is de zandbodem het contactvlak en op de twee Pine Hollow-bruggen het houten dek. Bij omkeren blijft het exacte fysieke bronpad gevolgd. De hoge en helikoptercamera tonen nu ook de eigen fiets; de gewone POV houdt het bestaande stuurbeeld.

## Wat is hersteld?

- Pine Hollow: een zijstrook van ±1,75 m kon buiten het grindpad liggen (op twee geteste posities zweefde de pacer tot circa 0,9 en 6,1 m boven de linker/rechter omgeving). Op smalle passages blijven de banden binnen de rand en wachten pacers op elkaar.
- Vlaanderen: het eerdere asfalt waar een terugkerend stuk opnieuw overheen rijdt bepaalt ook de positie en hoogte van de banden. Rond km 17,64–17,65 verdwijnt geen wedstrijd-AI meer; ook de overgang naar de sluiting en de nieuwe ronde zijn gemeten.
- Pienza: de virtuele sluiting buigt nu om het oudere asfalt dat boven de eerdere lijn lag. Alleen de getekende verbindingslijn is ongeveer 117 m langer. De meetafstand van de verbinding blijft 1.284 m; de GPX en bronhellingen zijn identiek.
- Sahara: een ondiepe zandoprit sluit het pad aan op het kruisende asfalt. Op km 9,982 stonden de banden eerst 82–83 cm onder het kruisende wegdek; de nieuwe op- en afrit is daadwerkelijk getekend en getoetst.
- Borderlands: de optische hoogteaansluiting tussen de gedeelde weg en de virtuele sluiting volgt het aanwezige asfalt zonder de oude sprong van circa 2,39 m. De bronhoogte en trainerhelling veranderen niet.

- Lokale gelijkvloerse overgangen: onder meer de eerder aangetoonde vreemde asfaltstroken op de linkerbaan in Vlaanderen, aan de Leuvense start en bij de Borderlands-sluiting lopen op de geteste plekken niet meer boven de fiets.

## Vrijgavecontrole

- `node tools/audit-ride-surface.mjs`: 27 circuits en 14 tijdritten, totaal 1.744,74 routekilometer. 299.518 routeposities, 1.266.474 combinaties van positie en rijstrook. Geen ontbrekend wegvlak of twee-wielsteun. Maximale berekende hoogteafwijking 3,35 cm op een Pienza-aansluiting; de grootste stap uit de knooppuntcontrole op 1 cm vóór/na bedraagt 2,19 cm, inclusief de afgelegde afstand. Dit is numeriek, geen videorit per meter.
- Chromium/WebGL2 met lokale testtrainer: de echte route-ingang, zichtbaarheid en beide geometrische banden gecontroleerd op geselecteerde posities van onder meer Vlaanderen, Pienza, Leuven, Track One, Pine Hollow, Sahara, Borderlands en de oorspronkelijke Alpine Valley. In het hoge beeld ook beide banden van de eigen fiets gecontroleerd. De knop ‘Keer om’ is in Pine Hollow ook daadwerkelijk gebruikt. Geen echte trainer of Windows-pc gebruikt.
- `node tools/audit-world-grades.mjs`: alle 41 uitvoerregels voor afstand en helling exact gelijk aan de vorige livecode.
- `node tools/audit-world-roadbed.mjs`: 1.393.929 weg/terreinvergelijken op het vrije netwerk, nul terreinpenetraties (kleinste marge circa 0,60 m).
- `node --test tools/*.test.mjs tools/*.test.cjs`: 256 geslaagd; de bestaande Firestore-regeltest heeft een lokale emulator op 127.0.0.1:9099 nodig. Netlify-pakket bouwt lokaal; versie, plaatser en ridepagina identiek aan de kandidatenbestanden. Publicatie wordt apart gecontroleerd.

## Open voor het latere kruispuntontwerp

`node tools/audit-world-crossings.mjs` zoekt ook naar vreemde asfaltvlakken in de hoogte van een rijder, niet alleen naar het steunvlak van zijn eigen banden. 28→12 gedetecteerde plekken en 492→47 signalen in de vergelijking met de vrijgavekandidaat vóór de lokale verbindingen. Die waarden zijn steekproefsignalen, geen 12 bevestigde browserfouten. Het grootste resterende verschil is circa 46 cm naast het midden bij de verbinding Pienza–Leuven (eerste 26 m); vertrek daar nog meenemen in het structurele kruispuntontwerp. Lange rechte stukken en bestaande viaducten zijn niet opnieuw ontworpen in deze wijziging.
