# Bergpassen: wat er echt staat

De boog staat op dezelfde routeafstand als het einde van de klimtijdmeting. Hij telt zelf geen kilometers, start geen timer en stuurt geen trainer aan. Een race of tijdrit die dezelfde pas oversteekt, gebruikt hetzelfde decor. Op de kaart zelf verandert niets.

| vRide-segment | Klimbord | Nog 250 m | Boog / routehoogte | Afdalingsbord |
|---|---:|---:|---:|---|
| Greenfell Climb | 34 m | 6.550 m | 6.800 m / 415 m | Op de afzonderlijke terugweg na 58 m; in omgekeerde richting op het klimsegment na 72 m |
| Stelvio AI | 34 m | 13.670 m | 13.920 m / 1.274 m | Op de pasafdaling na 58 m; in omgekeerde richting op het klimsegment na 72 m |
| Afzonderlijke Tuesday Hill-rit | Uit dezelfde klimdefinitie | 6.550 m | 6.800 m / hoogte uit het plaatselijke wegmodel | Op de dalende helft van dezelfde lus |

Bronnen zijn de bestaande spelbestanden: `assets/world-map-graph.js` (getimede klimmen, richting, toppen en aansluitende afdalingen), `assets/stelvio-route-data.js` (Stelvio AI), `assets/world-tuesday-loop.js` (Tuesday Hill) en de gerenderde wegdoorsneden van `assets/ride-surface.js`. De grafische positie is afkomstig van de wegdoorsnede, niet van een ruwe GPS-kaartcoördinaat.

**Dit zijn routehoogtes, geen hoogtes van de echte bergpas.** Stelvio AI begint in deze virtuele wereld op 100 m, bereikt 1.274,4 m en daalt over 5,449 km naar 827,1 m. De 1.274 m op de boog is als virtuele hoogte gemarkeerd. De klim bedraagt afgerond 1.174 hoogtemeters over 13,92 km; de voorwaartse afdaling verliest 447 m. Bij omkeren toont het bord de gegevens van het dan daadwerkelijk af te dalen pad. Greenfell klimt 315 m over 6,8 km en daalt via de andere kant van de top 315 m over 6,994 km. De categorieën HC en 3 zijn voorlopige vRide-categorieën. Er worden geen nieuwe officiële beklimmingen verondersteld op basis van elke piek in een GPS-spoor.

Dezelfde bouwset levert het klim-, aftel- en afdalingsbord en de dubbelzijdig bedrukte boog. Het wegdek is 7 m breed; de boog laat midden boven het gehele wegdek minimaal 4,85 m vrij. Steunen en hekken worden gecontroleerd tegen het fysieke wegennet, ook in een bocht of bij een andere tak. Bij onvoldoende ruimte wijkt de plaatsing een paar meter uit of vervalt; een publieksterras op een ongeschikt talud vervalt ook. De asset wordt pas dichtbij opgebouwd, daarna hergebruikt. Laag detail behoudt leesbare borden en de boog; vanaf 25% komen onder meer vakwerkdetail en hekwerk erbij. Toeschouwers worden pas aangevraagd bij minstens 62% en binnen zichtafstand van een top. Geen extra netwerkverkeer naar een beeldbank.

## Herkomst van het publiek

`assets/mountain-pass-spectators.webp` is een **speciaal voor deze vRide-opdracht gegenereerde originele RGBA-textuur**. De ingebouwde beeldgenerator kreeg een tekstinstructie voor vier fictieve volwassen wielersupporters zonder merken of opschriften; er zijn geen portretfoto’s, stockbeelden, ROUVY-assets of andere referentiebeelden ingevoerd of overgenomen. De gegenereerde transparante PNG is, zonder inhoudelijke wijzigingen, verpakt als WebP voor het spel. De vier verschillende figuren zijn 2,5D, niet volledig gerigde 3D-personages. Ze staan met de schoenen op een eigen vlonder achter het hek en hebben een geringe schouderbeweging. Alle belettering, bergillustraties, kleuren, bebording, metaalconstructies en hekken zijn opgebouwd in de nieuwe vRide-code.

**Controle**: `node --test tools/mountain-pass.test.mjs` checkt bronafstanden, rijrichting, veilige plaatsing, de rendergeometrie boven de rijlijn, tweetalig leesbare (niet gespiegelde) zijden, samenhang met het detailniveau en geen extra assetkopieën bij terugrijden. Er is geen fysieke trainer/FPS-meting onderdeel van deze verandering.
