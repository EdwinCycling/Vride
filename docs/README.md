# Vride-documentatie

De actuele handleidingen beschrijven de broncode, bediening en ontwikkelstappen. Een beschreven feature is niet automatisch live geconfigureerd of end-to-end geaccepteerd. Houd documentatie en testbewijs uit elkaar.

## Gebruiken en bijdragen

- [Gebruikershandleiding](user-guide.md) — aanmelden, routes, World Map, tijdritten, GPX, trainer, instellingen, delen, companion, analyse en export.
- [Bijdragen en testen](../CONTRIBUTING.md) — collega’s laten testen, issues melden, forken, branches en pull requests naar GitHub.
- [Hoofd-README](../README.md) — projectintroductie, actuele live links en korte startinstructies.

## Functioneel en technisch

- [Functionele specificatie](functional-specification.md) — onderdelen, regels, instellingen, opslag, afhankelijkheden en beperkingen.
- [Architectuur](architecture.md) — pagina’s, codeverantwoordelijkheden, datastromen, Firebase, Netlify, beveiligingsgrenzen en deployment.
- [Ontwikkelen en installeren](development.md) — checkout, lokale server, PWA-installatie, testcommando’s, emulator en Netlify-build.
- [Strava en Netlify Functions](../netlify/functions/README.md) — API-routes, runtimevariabelen, OAuth en beveiligingsgrenzen.
- [ADR-001: Mobile Companion Controller](architecture/ADR-001-mobile-companion-controller.md) — beslissing en grenzen voor de mobiele controller.

## Feature- en ontwerpnotities

- [Firebase-migratie](FIREBASE-MIGRATIE.md) — migratie- en configuratiehistorie; controleer de datum voordat je een status als actueel gebruikt.
- [Strava-integratieonderzoek](STRAVA-INTEGRATION.md) — haalbaarheid en beleidsvragen; de Functions-handleiding beschrijft de runtime-integratie.
- [World Map-roadmap](world-map-roadmap.md) — historische route- en kaartnotities.
- [Mobile Companion UI-brief](architecture/mobile-companion-ui-brief.md) — ontwerpnotities.
- [UI-visuele inventaris](ui-visual-inventory.md) — eerder vastgelegde scherminventaris.

## Actuele productiecontrole

- [v1.20261202.19 — desktopcontrole](acceptance-v1.20261202.19-desktop.md) — productiecommit, geautomatiseerde tests en de status van de 16 desktoppunten. Hardware- en mobiele controles zijn nadrukkelijk niet als geslaagd gemeld.

## Historische rapporten

Deze rapporten zijn momentopnames, niet de bron van waarheid voor het huidige gedrag:

- [Technische beoordeling](technical-assessment.md) — statische beoordeling van 25 november 2026; de toenmalige conclusies zijn later ingehaald.
- [Lokale QA-rapportage](test-report-2026-11-26.md) — resultaten van 26 november 2026 en alleen voor de genoemde teststappen.
- [Ride-start platformvergelijking](research/ride-start-flow-platform-comparison.md).
- [ICSA-landing-brief](ICSA-LANDING-BRIEF.md) en evaluaties — eerdere merk- en landingspagina-iteraties.

## Nog niet centraal bewezen

- Een volledige end-to-end acceptatie van alle 16 punten; het rapport voor v1.20261202.19 beschrijft deelscores en open hardwarecontroles.
- Een geteste compatibiliteitsmatrix voor browsers, telefoons, trainers en hartslagsensoren.
- Of Netlify Deploy Previews voor pull requests op de site zijn ingeschakeld.
- Of branchbeveiliging en verplichte controles op GitHub zijn ingesteld.
- De gepubliceerde status van Firebase-regels en productieflows.

De actuele repository bevat geen GitHub Actions-workflow. De codebasis toont de functies, maar Netlify/GitHub-dashboardinstellingen en productiecredentials zijn niet uit deze bestanden af te leiden. Controleer die punten voordat je een pull request als geïsoleerde testversie of een lokale suite als productieacceptatie presenteert.
