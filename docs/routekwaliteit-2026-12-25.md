# Routekwaliteit 25 december 2026

Versie `1.20261225.35`. De wereldwegen zijn lokaal bijgewerkt. De 30 bronroutes hieronder blijven in aanleg en zijn nog niet vrijgegeven voor rijden, trainerbesturing of ritopslag.

## Gecontroleerde wereldwegen

- De controle van de fysieke wegvlakken onderzocht 1.564.947 contacten en vond geen vreemde wegvlakken binnen de geteste hoogte van 2,8 m.
- In Chrome zijn 3.475 punten op zes aangepaste of aangrenzende wegstukken gecontroleerd. De weg ontbrak nergens op de geteste punten en het gemeten grondcontact bleef vrij.
- Nieuwe begroeiing en driedimensionale veldhagen volgen de ondergrond en houden afstand tot wegen, bestaande objecten, water en ingemeten gebieden.

## Verificatie

De gerichte JavaScript-tests, de twee Python-tests en `npm run typecheck` slagen. De Netlify-allowlist is in een afzonderlijke lokale testmap gebouwd. De brede tests meldden 1.513 geslaagd, 5 mislukt en 1 overgeslagen. Vier fouten zaten al in de broncontrole van Borderlands, een oude startdiagnose en twee taalcontroles. De Firebase-test mislukte zonder de daarvoor vereiste lokale emulator op poort 9099.

## Bronroutes

De kolom HOLD komt uit de bronmanifesten. Kaartgaten zijn onderbrekingen groter dan 2 in de geprojecteerde kaartcoördinaten. Dit bewijst geen ontbrekende of berijdbare fysieke weg. De visuele vensters en landschapsoverzichten zijn geen vrijgave van wegdek of bruggen.

De 30 lokale GPX-bestanden bevatten elk één spoor zonder stappen groter dan 15 m of gemeten steekproefhellingen boven 25%. De grootste stap was 12 m. Deze controle zegt niets over de aansluiting op het wegdek of de constructie van bruggen. Voer haar lokaal opnieuw uit met `python -B tools/audit_gpx_route_continuity.py --assert-continuous`.

| Route | Afstand (m) | HOLD (m) | Kaartgaten | Grootste kaartgat |
| --- | ---: | ---: | ---: | ---: |
| beta-coast-hoeken-noordwijk | 42100 | 41845 | 1 | 2.5 |
| beta-coast-noordwijk-hoeken | 41956 | 41911 | 1 | 2.5 |
| beta-coast-hoeken-scheveningen | 20971 | 20856 | 1 | 2.5 |
| beta-coast-scheveningen-noordwijk | 21129 | 20989 | 0 | 0.0 |
| beta-coast-noordwijk-scheveningen | 21168 | 21123 | 0 | 0.0 |
| beta-coast-scheveningen-hoeken | 20788 | 20788 | 1 | 2.5 |
| beta-sellaronda-forward | 51598 | 51598 | 0 | 0.0 |
| beta-sellaronda-reverse | 51514 | 51514 | 0 | 0.0 |
| beta-sella-gardena-sella-forward | 11096 | 11096 | 0 | 0.0 |
| beta-sella-sella-pordoi-forward | 12013 | 12013 | 0 | 0.0 |
| beta-sella-pordoi-campolongo-forward | 13315 | 13315 | 0 | 0.0 |
| beta-sella-campolongo-gardena-forward | 15173 | 15173 | 0 | 0.0 |
| beta-sella-campolongo-pordoi-reverse | 13260 | 13260 | 0 | 0.0 |
| beta-sella-pordoi-sella-reverse | 12013 | 12013 | 0 | 0.0 |
| beta-sella-sella-gardena-reverse | 11096 | 11096 | 0 | 0.0 |
| beta-sella-gardena-campolongo-reverse | 15145 | 15145 | 0 | 0.0 |
| beta-marmotte-glandon | 176139 | 175532 | 0 | 0.0 |
| beta-marmotte-croix | 178575 | 177968 | 0 | 0.0 |
| beta-glandon-north-forward | 20056 | 20056 | 0 | 0.0 |
| beta-glandon-north-reverse | 20056 | 20056 | 0 | 0.0 |
| beta-croix-east-forward | 28485 | 28485 | 0 | 0.0 |
| beta-croix-east-reverse | 28565 | 28565 | 0 | 0.0 |
| beta-galibier-north-forward | 22969 | 22969 | 0 | 0.0 |
| beta-galibier-north-reverse | 23029 | 23029 | 0 | 0.0 |
| beta-telegraphe-north-forward | 12110 | 11920 | 0 | 0.0 |
| beta-telegraphe-north-reverse | 12110 | 11920 | 0 | 0.0 |
| beta-huez-classic-rifnel-forward | 14728 | 14311 | 0 | 0.0 |
| beta-huez-classic-rifnel-reverse | 14792 | 14375 | 0 | 0.0 |
| beta-summit-connector-forward | 2886 | 2886 | 0 | 0.0 |
| beta-summit-connector-reverse | 2886 | 2886 | 0 | 0.0 |

De controle is opnieuw uit te voeren met `node tools/audit-beta-route-continuity.mjs`. Gebruik `--json` voor de kaartcoördinaten van onderbrekingen. `--assert-ready` geeft een fout zolang een route niet is vrijgegeven, HOLD bevat of kaartgaten heeft.
