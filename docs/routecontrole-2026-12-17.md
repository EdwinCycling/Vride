# vRide | Routecontrole 17 december 2026

## Eerst: Vlaanderens Mooiste

Vóór deze wijziging kon de fietser op het 21,65 km-circuit door terrein heen gaan. De GPX bevat terugkerende passages over dezelfde fysieke weg; het getekende parcours bestaat uit 19,88 km opname plus een expliciet synthetisch sluitstuk van 1,77 km. Dat sluitstuk had slechts twee terreinreferenties. De bovenlaag voor gras gebruikte hetzelfde grove raster als de bergen. De berekening gebruikte het hoogteverschil over slechts vier meter weg. Dit waren aparte oorzaken.

- Lange, aantoonbaar herhaalde passages delen nu hetzelfde wegdek. Aan dubbel getekend asfalt vervalt in de virtuele wereld 10,69 km in Vlaanderen, 12,15 km in Borderlands en 17,75 km in Pienza. De terugweg blijft gewoon een terugweg. Hoogteverschil, richting, langdurige overeenkomst en tussenliggende routeafstand beschermen naastgelegen wegen, bruggen en haarspelden.
- Een weg heeft doorlopende randen, ook bij lange rechte sluitstukken. Het terrein wordt na alle bergbewerkingen onder de werkelijke strook gehouden; asfalt krijgt textuurreliëf en grindbermen. Een lokaal wegmasker houdt gras van het asfalt en omvat óók naastgelegen weggedeelten.
- De benchmark is de selecteerbare **Alpine Valley**. In Vlaanderen voegen perceelkleur, hagen, boomgaarden, knotwilgen en erven herkenbare diepte toe. Borderlands en Toscane krijgen hun eigen gewassen en boomvormen; dit zijn virtuele landschappen, geen reconstructie van de Belgische percelen.
- De 36 m brede berekening op de wereldkaart (24 m op zelfstandige routes) dempt GPS-ruis zonder het oorspronkelijke hoogteprofiel of de gemeten watts te herschrijven. Bij simulatie op 40 km/u nam de grootste verandering per kwartseconde in dit circuit af van 14,19 naar 2,58 procentpunt. De vlakke baan bleef gelijk; op de overige 40 keuzes daalde de grootste stap. Bij gewone actieve ritten kan de gesimuleerde FTMS-instelling binnen 250 ms hoogstens 0,45 procentpunt oplopen of aflopen. Er is geen ERG-doelvermogen voor de rijder: vRide verandert de gesimuleerde helling, niet de gemeten watts. Pauze/stop vraagt neutraal; dit is niet op een fysieke trainer gemeten.

## Ondergrond en helling per gekozen route

Getoetst op dezelfde punten vóór en na, met de echte productieterreinberekening op detail 35 (36×36 km, 678×678 rastercellen). Langs elk fysiek tracé worden midden en beide randen op korte onderlinge afstand op beide daadwerkelijke grondtriangulaties gecontroleerd. De getallen zijn **meetpunten**, geen aantallen afzonderlijke zichtbare incidenten. `Voor` en `na` tellen punten waar de grond hoger kwam dan het asfalt. De controle betreft de vaste grond; de lokale detailtegel en vegetatie hebben afzonderlijke tests. De laatste kolom geeft het echte WebGL2-controlebeeld per keuze. De 41 routes zijn met hun eigen route-engine in dezelfde browserscène gestart; omdat verschillende keuzes over dezelfde weg beginnen, zijn dat 13 verschillende fysieke wegdelen. Bij “aparte start” was de route daarnaast apart geladen, waarbij ook het eigen terrein opnieuw is opgebouwd. Geen van deze losse beelden is een visuele garantie voor iedere meter. Hellingstap is het maximum bij 40 km/u en een sample per 250 ms, vóór toepassing van het FTMS-tempo; dit is geen vermogensmeting.

| Keuze | Traject | Afstand km | Wegmeetpunten | Grond door weg: voor → na | Hellingstap voor → na (pp) | WebGL2-beeld op km |
|---|---|---:|---:|---:|---:|---:|
| circuit | Vlaanderens Mooiste | 21,65 | 127.530 | 26.732 → 0 | 14,19 → 2,58 | 1,80 · aparte start: 0,00 / 8,81 / 17,64 |
| circuit | Track · eigen tempo | 1,00 | 6.084 | 179 → 0 | 0,00 → 0,00 | 0,30 · aparte start: 0,52 |
| circuit | Korte kustronde | 7,30 | 45.936 | 881 → 0 | 2,13 → 0,34 | 1,80 · aparte start: 3,43 |
| circuit | Kust & binnenland | 17,60 | 101.529 | 4.559 → 0 | 1,51 → 0,37 | 1,80 · aparte start: 7,57 |
| circuit | Windy Ride | 14,10 | 84.366 | 18.568 → 0 | 0,67 → 0,09 | 1,80 · aparte start: 6,77 |
| circuit | Kust & Greenfell | 38,69 | 235.431 | 14.010 → 0 | 5,71 → 0,71 | 1,80 · aparte start: 24,38 |
| circuit | Windkloof & Greenfell | 45,49 | 273.861 | 31.720 → 0 | 5,98 → 0,71 | 1,80 · aparte start: 36,40 |
| circuit | Pine Hollow MTB | 15,00 | 78.867 | 13.863 → 0 | 1,24 → 1,12 | 1,80 · aparte start: 10,80 |
| circuit | Sahara Dunes | 10,00 | 0 | zand, geen asfalt | 0,83 → 0,78 | 1,80 · aparte start: 2,40 |
| circuit | Sahara & kust | 17,30 | 45.936 | 881 → 0 | 2,46 → 0,78 | 1,80 · aparte start: 8,48 |
| circuit | Bos & Greenfell | 46,39 | 268.362 | 27.689 → 0 | 9,73 → 1,09 | 1,80 · aparte start: 18,56 |
| circuit | Greenfell ronde | 13,79 | 87.966 | 8.669 → 0 | 4,84 → 0,71 | 1,80 · aparte start: 5,24 |
| circuit | Baai & Greenfell | 31,39 | 189.495 | 13.232 → 0 | 5,21 → 0,71 | 1,80 · aparte start: 16,64 |
| circuit | Stelvio ronde | 32,62 | 152.802 | 5.088 → 0 | 12,38 → 1,53 | 1,80 · aparte start: 1,80 / 2,01 |
| circuit | Stelvio × 2 | 65,23 | 152.802 | 5.088 → 0 | 12,58 → 1,53 | 1,80 · aparte start: 45,01 |
| circuit | Stelvio × 3 | 97,84 | 152.802 | 5.088 → 0 | 12,77 → 1,53 | 1,80 · aparte start: 71,43 |
| circuit | Alle bergen | 59,97 | 322.929 | 16.044 → 0 | 12,38 → 1,53 | 1,80 |
| circuit | Stelvio & Toscane XL | 115,34 | 385.560 | 107.864 → 0 | 12,58 → 1,53 | 1,80 |
| circuit | Total Medium | 104,26 | 520.785 | 35.838 → 0 | 10,05 → 1,53 | 1,80 |
| circuit | Leuven · Bochtenwerk & Korte Klimmen | 15,55 | 93.519 | 7.440 → 0 | 26,93 → 3,19 | 1,80 · aparte start: 7,00 |
| circuit | Borderlands · Epische Grensrit | 33,89 | 196.758 | 71.597 → 0 | 58,23 → 5,88 | 1,80 · aparte start: 0,75 / 0,95 |
| circuit | Pienza · Toscaanse Heuvels | 28,85 | 167.994 | 64.166 → 0 | 8,73 → 1,17 | 1,80 · aparte start: 13,56 |
| circuit | Lowlands Duo · Leuven & Vlaanderen | 48,51 | 255.357 | 44.546 → 0 | 26,93 → 3,19 | 1,80 |
| circuit | Borderlands & Toscane · Duo | 73,39 | 396.972 | 150.024 → 0 | 58,23 → 5,88 | 1,80 |
| circuit | Vier GPX-regio’s · Grand Tour | 122,33 | 714.789 | 213.078 → 0 | 54,04 → 5,54 | 1,80 |
| circuit | Total Big | 64,25 | 350.784 | 102.512 → 0 | 53,92 → 5,44 | 1,80 |
| circuit | Total All | 122,33 | 714.789 | 213.078 → 0 | 54,04 → 5,54 | 1,80 |
| tijdrit | Coast Sprint | 3,20 | 21.078 | 46 → 0 | 1,54 → 0,34 | 0,96 |
| tijdrit | Coastline Tempo | 9,60 | 62.703 | 2.133 → 0 | 1,86 → 0,34 | 1,80 |
| tijdrit | Crosswind Coast | 16,40 | 101.133 | 19.857 → 0 | 0,39 → 0,22 | 1,80 |
| tijdrit | Leuven · City & Short Climbs | 15,41 | 92.619 | 7.440 → 0 | 26,93 → 3,19 | 1,80 |
| tijdrit | Flanders Classic | 19,88 | 121.392 | 26.789 → 0 | 14,19 → 2,58 | 1,80 · aparte start: 13,32 |
| tijdrit | Pienza Hills | 27,56 | 160.290 | 60.657 → 0 | 8,73 → 1,17 | 1,80 |
| tijdrit | Borderlands Epic | 30,24 | 184.122 | 71.230 → 0 | 58,23 → 5,88 | 1,80 |
| tijdrit | Greenfell Summit | 6,80 | 43.884 | 2.732 → 0 | 2,32 → 0,00 | 1,80 |
| tijdrit | Stelvio Pass | 13,92 | 50.814 | 908 → 0 | 3,65 → 0,21 | 1,80 |
| tijdrit | Coast to Stelvio | 33,62 | 172.269 | 6.675 → 0 | 4,40 → 0,50 | 1,80 |
| tijdrit | Flanders to Borderlands | 59,89 | 350.784 | 102.512 → 0 | 53,92 → 5,44 | 1,80 |
| tijdrit | Coast to Stelvio · Greenfell | 66,86 | 371.880 | 38.169 → 0 | 5,98 → 0,71 | 1,80 |
| tijdrit | Coast to Stelvio · Valley Finish | 83,21 | 459.990 | 39.003 → 0 | 12,48 → 1,53 | 1,80 |
| tijdrit | Flanders, Borderlands & Pienza | 94,07 | 550.998 | 180.893 → 0 | 53,92 → 5,44 | 1,80 |
| vrij rijden | Vrij rijden | hele netwerk | 1.393.227 | 198.203 → 0 | – | – |

Het hele vrijrij-netwerk had na de wijziging geen doorsnijding op de 1.393.227 meetpunten op zichtbare wegdekken. Op het Vlaamse circuit was de kleinste gemeten marge 0,60 m boven het grove grondraster; in het hele vrijrij-netwerk 0,60 m. Smalle bergwegbermen worden apart aan de zichtbare weg vastgemaakt; dit is geen bewering dat het landschap overal al de kwaliteit heeft van Alpine Valley. In de Sahara ligt geen asfalt: camera en fiets volgen daar het werkelijke zandoppervlak, de ritregistratie gebruikt de routehoogte.

Afstanden en eindtoestand: alle 27 circuits, 14 vooraf ingestelde tijdritten en de eerste 2 km van 13 vrije starts in beide richtingen zijn met de route-engine doorgelopen. Een persoonlijke GPX en willekeurig door de gebruiker samengestelde tijdrit hebben geen enkele vaste set routepunten; hun algemene codepaden zijn niet hetzelfde als een controle van zo’n nog niet aangeleverd bestand.

## Wat echte camerabeelden blootlegden

- **Vlaanderens Mooiste:** bij de start en op de herhaling rond 8,8 km staken twee asfaltvlakken en een steile grindberm door elkaar. Polygonen worden nu alleen buiten het al bestaande wegdek getekend; las en berm lopen niet door het andere rijvlak. Bij 0 / 8.780 / 8.815 / 17.645 m geen gat, tweede asfaltlaag of dwarse markering in de camera. Rond de start blijft een brede aansluiting met een zichtbare textuurnaad.
- **Borderlands:** op 750 m zat de camera voorheen onder de wereldgrond. De eerste zichtlijn treft nu het asfalt, niet het gras. Een hoger zichtbaar wegdeel rond 947 m rust op een lokaal ondersteund talud. Op de tweede omloop hing een oudere opname van dezelfde weg boven de camera bij 17,90–18,00 km. De 12,65 km lange gelijke terugkerende route is langs dezelfde richting en afstandsfase gecontroleerd. De volledige rit blijft berijdbaar. Op vier camera-afstanden is opnieuw gecontroleerd dat er geen bovenliggend asfalt in beeld komt.
- **Pienza:** bij 13,56 km lag een derde terugkerende GPS-passage ruim 7 m boven de eerste twee. De echte hoogteopnamen blijven gescheiden in de ritregistratie. Voor het beeld tellen alleen aaneengesloten bevestigde herhalingen binnen dit vaste parcours, met overeenkomende rijrichting of terugrichting, afstandsfase en ligging. Een gewone verhoogde brug op een andere weg valt niet onder deze uitzondering.
- **Stelvio:** bij 1,80 km leek de bovenste echte haarspeld te zweven. Die bocht is niet verwijderd of vlak gemaakt: een lokaal talud en waar nodig een keermuur dragen het bovenste wegdek, zonder de lagere baan dicht te zetten. Dezelfde plek is ook op de dubbele en drievoudige rit opnieuw bekeken.
- **Track · eigen tempo (Wereldkaart):** op 520 m was niet de rode baan zelf, maar een afzonderlijke hogere verbindingsweg verderop zichtbaar als los asfalt in de lucht. Bij die weg op 740–1.040 m staat nu een helling aan de buitenkant, gecontroleerd tegen de lagere, vrije baan. De zelfstandige 1-km-baan is een andere route.
- **Windy Canyon en Pine Hollow:** op 1,8 en 2,6 km opnieuw uit een verse rit geladen. Windy houdt de kloof en de wind, met natuurlijke ongelijke flanken in plaats van symmetrische wanden. Op Pine is de overgang van bospad naar bosgrond breder; op 2,6 km blijft de doorgang smal en donker. De beekbruggen, vijver en het ravijn zijn behouden.
- **Beeld en prestatie:** de Vlaamse aankleding is niet een kopie van een echte Belgische omgeving. Bij 3,50 km zijn nu een erf, hagen en vertakte loofbomen te zien. Op een lage grafische instelling werd bij Borderlands 0/0,75 km 251/256 tekenopdrachten gemeten, voorheen 257/267. Het aantal driehoeken ligt daar ongeveer 11% hoger. Software-WebGL meet geen FPS op het apparaat van de fietser; het oorspronkelijke Alpine Valley blijft visueel rijker.

## De zelfstandige routes en de profielstand

De cijfers hieronder betreffen 156 combinaties: vier vaste routes op drie detailniveaus én twaalf profielen met elk vier vaste zaden op diezelfde detailniveaus (0, 35, 100). Op detail 35 waren er in totaal 794.154 controles op het asfalt en de randen: 51.667 grondpenetraties voorheen, nul na de wijziging. Ook op 0 en 100 bleef het wegdek bij de controle vrij. Dit is een afzonderlijke test van de echte splines/grondtriangulatie, niet van de 27 circuits op de Wereldkaart.

| Route / profiel | Bodemprobes (detail 35) | Grond door weg: voor → na |
|---|---:|---:|
| Alpine Valley | 13.098 | 688 → 0 |
| Leckhampton | 47.502 | 43 → 0 |
| NEO Surface Lab | 47.502 | 43 → 0 |
| 1 km Track (zelfstandig) | 3.996 | 0 → 0 |
| Terrain Profile: Flat | 56.838 | 77 → 0 |
| Terrain Profile: Rolling hills | 56.838 | 9 → 0 |
| Terrain Profile: Short climbs | 56.838 | 8 → 0 |
| Terrain Profile: Muur | 56.838 | 53 → 0 |
| Terrain Profile: Climb low (+3%) | 56.838 | 0 → 0 |
| Terrain Profile: Climb medium (+5%) | 56.838 | 1 → 0 |
| Terrain Profile: Climb high (+7%) | 56.838 | 41 → 0 |
| Terrain Profile: Climb extreme (+9%) | 56.838 | 72 → 0 |
| Terrain Profile: Descent low (−3%) | 56.838 | 5.136 → 0 |
| Terrain Profile: Descent medium (−5%) | 56.838 | 10.816 → 0 |
| Terrain Profile: Descent high (−7%) | 56.838 | 15.514 → 0 |
| Terrain Profile: Descent extreme (−9%) | 56.838 | 19.166 → 0 |

Alpine Valley is de oorspronkelijke visuele referentie; drie gerenderde beelden bekeken. Voor de profielstand is ook het echte startbeeld gemaakt (de tweede opname op 250 m retourneerde in die software-renderer geen beeld). Leckhampton en NEO Surface Lab gebruiken hetzelfde echte opgenomen profiel, met verschillende functies. Het pieksignaal bij het begin daalde daar van een niet-fysische korte draai naar een gespreid hellingssignaal; het oorspronkelijke parcours en de duurzame klim blijven behouden. Het vlakke profiel en geprogrammeerde ±3 / ±5 / ±7 / ±9% zijn gecontroleerd, niet afgevlakt. Op een zelf ingelezen route is geen fictieve weg van de finish naar de start toegevoegd. Eigen GPX-data zijn niet opgevraagd; gesloten/randgevallen zijn synthetisch getest.

## Herhaalbare controles

Voer `node tools/audit-world-roadbed.mjs . rapport.json` uit voor dezelfde terreinsweep; gebruik als eerste argument een tweede, vertrouwde checkout om met de historische build te vergelijken. `node tools/audit-world-grades.mjs` schrijft de complete vergelijking van ruwe en gefilterde hellingen naar CSV. Beide tools werken offline. Een echte Bluetooth-trainer, een mobiel apparaat en een ingelogde buitenrit zijn niet gebruikt. De reguliere Node-tests staan in `tools/`. Nieuwe gerichte dekking: `world-roadbed.test.mjs`, `standalone-roadbed.test.mjs`, `road-corridor.test.mjs`, `ride-load-transition.test.mjs`, `world-landscape-art.test.mjs`. De camera- en hoogtemeting is apart gecontroleerd van de fysieke routewaarden. Er is geen trainer aangestuurd en geen gebruikersrit opgeslagen. Finale Node-suite: 245 geslaagd; de afzonderlijke Firestore-regeltest kon niet starten zonder lokale Firebase Auth- en Firestore-emulator (dezelfde blokkade op de vorige versie). De echte statische Netlify-build en de daarin opgenomen spelpagina, textuur en routemodules zijn lokaal met HTTP 200 gecontroleerd. Basis voor de vergelijking: `ef36ceca72e996d13c49090595fa4092594ece21`.
