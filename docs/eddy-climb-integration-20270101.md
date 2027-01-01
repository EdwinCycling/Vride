# Integratie voor Eddy

De klimwijziging staat op `codex/climb-detection-20270101`, gebaseerd op `2c42b39f3e0a91d056bdadfeaa120e399ec363a8`. GitHub `main` wees bij de laatste controle naar die basis. De commit met dit document bevat de wijzigingen voor klimdetectie en bochten. Vraag het volledige commit-ID op met `git rev-parse HEAD` in deze worktree.

## Afhankelijke wijzigingen

| Onderdeel | Lokale branch en gecontroleerde tip | Verificatie |
|---|---|---|
| Tacx, warmup, HUD en remcue | `codex/warmup-tacx-cadence-20270101` · `ce83bbcc5214b5ab53945f08a2c5664de8811013` | 28 gerichte Node-tests geslaagd |
| Plassen | `codex/puddle-surface-20270101` · `7fe3f5eda76f0b22d5eba9d4319f028e45899697` | 10 gerichte Node-tests geslaagd |
| Plaatsnaamborden | `codex/village-entry-signs-20270101` · `d03447cbef9a8060de5019b2c144cf4ce47617cc` | 6 gerichte Node-tests geslaagd, ontwerp op CPU bekeken |

Alle branches zijn afgeleid van `2c42b39f`. De Tacx/HUD-branch bevat ook een voorlopige wijziging in `version.js`. Kies bij integratie de ene gezamenlijke versie. Er is niets gepubliceerd.

## Klimmen en controles

- `docs/route-climb-coverage.md` geeft afstand, stijging en poorten voor 155 wereldlussen, 182 tijdritten, 105 simulaties en 3 losse ritten. Dit omvat ook verborgen routevarianten. Eigen GPX-bestanden worden bij het laden beoordeeld als alle hoogtes aanwezig zijn.
- Herriot Dales & Buttertubs kort heeft voorwaarts 7 profielklimmen over 13,3 km en 425 m stijging. De Buttertubs-klim loopt van circa 4,67 tot 6,50 km en stijgt circa 149 m bij gemiddeld 8,1%. De omgekeerde rit heeft 5 profielklimmen.
- De detectie gebruikt stappen van 10 m en scheidt klimmen bij 4 m daling. De grenzen zijn 150 m, 10 m stijging en 2,5%, of 80 m, 6 m stijging en 5%. Bestaande benoemde poorten houden voorrang. Bronondersteunde hoogtecorrecties worden bij het rijden opnieuw meegenomen.
- De gerichte combinatie van 16 testbestanden slaagde met 82 tests. `node tools/audit-route-climbs.mjs --check` en `node tools/build-simulated-route-climbs.mjs --check` controleerden de gegenereerde gegevens. Drie modulescripts uit `ride.html` zijn geparseerd.
- Voor Windkloof gebruikt de bochtplanner de gemeten kromming en de grens `v² × κ ≤ 6,5 m/s²`. Op 9.995 m geeft de geometrie ongeveer 0,294/m en daarmee circa 16,9 km/u. De aanloop gebruikt `v² + 2ad` met 1,1 m/s² planningsvertraging. De tests controleren de aanloop, geleidelijke vertraging en het uitblijven van vroeg remmen. Een windtest controleert nu de werkelijke visuele functie en de geslicete Windkloof-bron, naast de windloze gewone route.

## Samenvoegen

De klimbranch raakt `ride.html`, `sw.js`, `assets/ride-cornering.js`, `assets/race-simulation.js` en `tools/shared-corner-braking.test.mjs` ook via de Tacx/HUD-branch. De plassenbranch raakt `ride.html` en `sw.js`. De bordenbranch raakt `ride.html`. Voeg wijzigingen per onderdeel samen en controleer de imports en cachepaden. Neem deze bestanden niet in hun geheel over.

De klimbranch gebruikt routeworker `v23`, loader `v24`, simulatiemodule `v18`, `climbs.json?v=2`, `profile-climb-rises.mjs?v=1`, `terrain-climb-detection.mjs?v=1` en `world-elevation-harmonize.mjs?v=1`. De bochtmodule gebruikt `v7` en racesimulatie `v9`. De andere branches voegen de warmupfiets, HUD-stijlen, remcue, plassenmodule `v2` en bordenmodule `v1` toe. Controleer alle gecombineerde verwijzingen en de serviceworker bij integratie.

Er is geen algemene serviceworkercache- of productversiebump gedaan op deze klimbranch. Eddy kiest na samenvoegen één versie en bouwt de voorbereide routecatalogus opnieuw. Er is geen browser-native of GPU-controle uitgevoerd vanwege het gereserveerde GPU-slot. De controles hierboven zijn CPU- en syntaxcontroles. De actieve rit en publicatie zijn ongemoeid gelaten.
