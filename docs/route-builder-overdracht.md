# Overdracht voor de routebouwer

## Start hier

Je werkt verder aan vRide. Lees eerst `AGENTS.md` en deze overdracht. Controleer met `git status`, `git worktree list` en `git fetch origin` welke wijzigingen en branches er zijn. Bewaar werk van anderen. Maak voor integratie een aparte werkbranch of worktree als dat nodig is.

De analyse- en ontdekwijzigingen staan op `fix/analysis-archive-20261224` (commit `8fab375`, concept-PR [#6](https://github.com/EdwinCycling/Vride/pull/6)). Vergelijk die met de actuele `origin/main`. De lokale branch `routebouw-20261222` heeft een sterk afwijkende geschiedenis en bevat afzonderlijk routewerk. Controleer of dat werk inmiddels elders is geïntegreerd. Voeg geen hele branch blind samen en forceer geen push. Deze overdracht geeft geen toestemming om productie te wijzigen.

## Wat is aangepast

- **Ontdekken** gebruikt de eigen Strava-rittenkaart en een zoekbare lijst met beschikbare routevormen. De gewone gebruikersroute vraagt geen handmatige GPX-import. Zie `assets/explore-hub.mjs`, `assets/strava-ride-map.mjs`, `assets/strava-map-feed.mjs` en `assets/strava-map-geometry.mjs`.
- **Routeplanner** toont voorlopig een gekozen eerder gereden Strava-route op de kaart. Nieuwe wegen worden in deze ingang nog niet berekend. In `assets/outdoor-route-creator-panel.mjs`, `assets/outdoor-route-creator.mjs`, `assets/outdoor-route-weather.mjs` en `assets/outdoor-new-road-provider.mjs` staan afzonderlijke intentie-, beoordelings- en providerfuncties. Controleer welke daadwerkelijk zijn aangesloten voordat je een knop activeert. Testvoorbeelden zijn fictief.
- **Analyse en ritdetails** delen meer functionaliteit voor vRide- en Strava-ritten. De gekozen Strava-rit kan met toestemming tijdelijk detailgegevens ophalen. Plaats- en weerverrijking en SKC/Indiana Jones zijn uitgebreid. Zie `docs/strava-detail-enrichment.md`, `docs/reverse-geo-background.md` en `docs/indiana-jones-overviews.md` voor de grenzen en herkomst van de gegevens.
- **Wereldroutes** hebben een eigen virtuele weg- en terreinarchitectuur. `assets/world-map-graph.js` beschrijft het netwerk, `assets/world-route-runtime.js` volgt de verbindingen en `assets/world-route-geometry.js` verzorgt de routegeometrie. Bekijk ook `docs/world-map-roadmap.md` en `docs/routecontrole-2026-12-17.md`. Die laatste bevat eerdere controles van wegdek, terrein en helling per route.

## Waar je op moet letten

1. Houd echte geografische Strava-routes, virtuele wereldwegen en opgenomen hoogteprofielen gescheiden. Een virtuele wereldkaart is een eigen netwerk. Een route kan opgenomen geometrie gebruiken zonder dat de virtuele ligging overeenkomt met de echte locatie.
2. Gebruik de bestaande route-, terrein- en selectiecode. Controleer aansluitingen, rijrichting, keerpunten, routeafstand, profiel, wegdek en ondergrond. Let op herhaalde passages, haarspelden, bruggen en sluitstukken. Verander oorspronkelijke metingen niet om een visueel probleem op te lossen.
3. Behoud vRide-gedrag bij kruisingen, omkeren, rondes, klimmen en trainerhelling. Gebruik de bestaande route-engine en test ook de omgekeerde richting. Een softwarematige test bewijst geen werking van een fysieke trainer.
4. Laat de kaart alleen echte beschikbare Strava-geometrie tonen. Een vereenvoudigde of afgeschermde route kan ontbreken. Verzin geen ontbrekende wegstukken. Een nieuw routevoorstel vereist een daadwerkelijk aangesloten en toegestane routeprovider. Toon bron, beperkingen en fouten eerlijk.
5. Bewaak eigenaarschap en toestemming bij Strava. Houd accountgegevens gescheiden, deel geen routecoördinaten met externe diensten zonder passende toestemming en sla geen tokens of originele GPS-gegevens op in Git. Houd rekening met Strava API-beperkingen, verlopen toegang en rate limits. Zie de bestaande toestemmings- en servercode in `netlify/functions/strava/`.
6. Gebruik de bestaande vRide-stijl, toegankelijke bediening en duidelijke laad-, lege- en fouttoestanden. Bewaar gekozen periode en filters bij navigatie. Controleer desktop en een smal scherm.

## Verifiëren

Begin met de tests die bij je wijziging horen. Voor routewerk zijn onder meer `tools/world-route-runtime.test.mjs`, `tools/world-route-geometry.test.mjs`, `tools/world-terrain-detail.test.mjs`, `tools/outdoor-route-creator.test.mjs`, `tools/outdoor-route-creator-panel.test.mjs` en `tools/routecreator-presentation.test.mjs` beschikbaar. Voor Ontdekken en Strava zijn `tools/explore-hub.test.mjs`, `tools/explore-geographic-overlay.test.mjs`, `tools/strava-map.test.mjs` en `tools/strava-detail-consent.test.mjs` relevant. Controleer de bestanden op de gekozen branch voordat je ze uitvoert.

Bij wijzigingen aan de app volgt de versieprocedure uit `AGENTS.md`. Voer voor een afgeronde zichtbare wijziging eenmaal `node tools/bump-version.cjs` uit, daarna `npm run typecheck` en `npm run build`. De Netlify-build gebruikt de allowlist in `tools/build-netlify.cjs`. Controleer dat `version.js` wordt meegenomen en dat lokale testdata, `.vride-local` en geheimen buiten de build blijven.

Test de routekeuze en een rit in de browser. Controleer bij wereldroutes de relevante kruisingen, hoogte en camera tijdens het rijden. Noteer wat op een simulator is getest en wat nog een echte trainer of ingelogd account vereist. De eerdere Netlify-preview gaf bij Strava-status en detailtoestemming een 503. Verifieer die endpoints opnieuw in de actuele omgeving voordat je werking op de preview claimt.

Lever een overzichtelijke commit op een eigen branch op. Vermeld de gewijzigde bestanden, tests, resterende beperkingen en eventuele conflicten in de overdracht. Publiceer of merge naar productie alleen met de daarvoor gegeven toestemming.

## Landschappen en nieuwe routes

Gebruik de [landschapsblauwdruk](route-landscape-blueprint.md) voor bronnen, LiDAR, flora, bebouwing, routes en vrijgave. De [Mont Ventoux-studie](ventoux-study.md) bevat de uitgewerkte toepassing.
