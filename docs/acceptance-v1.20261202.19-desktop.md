# Productiecontrole v1.20261202.19 — desktop

- **Datum:** 2 december 2026 (Europe/Amsterdam)
- **GitHub:** `main` op commit `c72d7fde0da5e65a02fcc2a687b30a75e0e65127`
- **Netlify:** productiepublicatie `6b105f58f28b797457ae0b8b`
- **Reikwijdte:** desktopbrowsercontrole van de gepubliceerde site. Mobiel en fysieke trainerweerstand zijn niet getest.

Dit rapport legt vast wat voor deze versie is gecontroleerd. Een geslaagde code- of UI-test is geen bewijs voor iedere browser, sensor, trainer of externe productieconfiguratie.

## Resultaat

De productiepagina toont versie **v1.20261202.19**. De gerichte Node-regressiesuite slaagde met **197/197 tests**. De Netlify-allowlistbuild slaagde en bevat de juiste `version.js`, service-worker-cache en analysemodule. De Firestore-emulatortest is in deze controle niet uitgevoerd.

Op desktop zijn de hieronder als **Geslaagd** gemarkeerde schermen en handelingen gecontroleerd. De browserconsole bleef schoon bij het wisselen van analyseassen. Er is geen nieuwe fysieke rit gestart en er is geen trainer verbonden.

## Status van de 16 punten

| # | Onderwerp | Status en bewijsgrens |
|---|---|---|
| 1 | Status van live delen en andere fietsers | **Geslaagd op desktop.** De widget maakt zichtbaar dat live delen aanstaat en dat er op dat moment 0 andere fietsers zijn. |
| 2 | Trainer bewaren en automatisch opnieuw verbinden | **Gedeeltelijk.** De instelling is beschikbaar en aanklikbaar. Na herladen of in een nieuw tabblad vereist Web Bluetooth een gebruikershandeling om de trainer opnieuw te verbinden. Geen hardware-herverbinding uitgevoerd. |
| 3 | Live-fietsersvenster inklappen en uitklappen | **Geslaagd op desktop.** De compacte weergave toont het aantal; de open weergave toont de verbindingsstatus en aanwezige rijders. |
| 4 | Vensters uitlijnen en overlap voorkomen | **Geslaagd op desktop voor de gecontroleerde schermen.** Rechterpanelen zijn uitgelijnd; het instellingenvenster ligt boven de routeweergave en er is geen horizontale pagina-overflow gevonden. Niet elke schermresolutie is gecontroleerd. |
| 5 | ‘Info verbergen’ | **Geslaagd op desktop.** Metrics, zonebalken en live-fietsersvenster verdwijnen en zijn weer te tonen. |
| 6 | Windrichting en windweergave | **Weergave geslaagd.** De windindicator en richting zijn zichtbaar. Fysieke invloed van wind op trainerweerstand is niet bevestigd. |
| 7 | Pauze- en stopbediening | **Gedeeltelijk.** De relevante simulatietests slaagden. Bediening tijdens een echte rit met aangesloten trainer is niet getest. |
| 8 | Grafisch detail van alle routes op 100% | **Gedeeltelijk.** Instellingen en grafische regressietests zijn gecontroleerd, maar niet iedere route is visueel naast Alpine Valley gelegd. |
| 9 | Tacx-weerstand door helling, afdaling, wind en bochten | **Gedeeltelijk.** De bijbehorende berekeningen hebben regressietests; echte weerstand op een aangesloten Tacx is niet gecontroleerd. |
| 10 | Finish van Kustsprint | **Routegedrag gecontroleerd.** De eindpuntlogica en een eerder opgeslagen finish zijn zichtbaar; er is tijdens deze controle geen nieuwe tijdrit gereden. |
| 11 | Resultaat, export, Strava en geschiedenis | **Gedeeltelijk.** Resultaat en exportopties zijn zichtbaar. Tijdens deze controle is geen nieuwe export gedownload en geen upload naar Strava uitgevoerd. |
| 12 | Leesbaarheid van ritgeschiedenis | **Geslaagd op desktop.** Route, datum, afstand en duur zijn leesbaar. |
| 13 | Tijdmetrics en groepen metrics | **Beschikbaar en gecontroleerd.** Fietstijd, gepauzeerde tijd, totale tijd en huidige tijd bestaan als instelbare metrics. Alleen fietstijd stond aan; de metrics staan in groepen per type. |
| 14 | Horizontale scrollbar in ritanalyse | **Geslaagd op desktop.** Geen horizontale overflow in het analysevenster gevonden. |
| 15 | Analyseassen en piekvermogen | **Geslaagd op desktop.** Tijd, afstand en meetwaarde-as zijn te kiezen; wisselen van assen veroorzaakt geen consolefout. Een rit korter dan 20 minuten toont het 5-minutenpiekvermogen en de bijbehorende plek in de grafiek. |
| 16 | Productie-update | **Geslaagd.** GitHub `main` en Netlify productie wijzen naar de versie `v1.20261202.19` op commit `c72d7fd`. |

## Niet door dit rapport afgedekt

- Mobiele layout en mobiele companion.
- Een nieuwe rit met aangesloten Tacx Neo, inclusief fysieke weerstand op klimmen, afdalen, wind en bochten.
- Een verse TCX/GPX-download en upload naar Strava.
- Visuele vergelijking van alle routes en schermresoluties.
- Firestore-regels tegen de emulator en live Firebase-/Netlify-configuratie.

Controleer deze punten afzonderlijk voordat je ze als volledig geaccepteerd presenteert.
