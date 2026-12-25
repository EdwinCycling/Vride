# Strava-achtergrondverwerking — overdracht voor de bouwer

## Basis

- Repository `EdwinCycling/Vride`.
- De gecontroleerde codebasis is `origin/feature/intervals-insights-20261225`, commit `e5a99958857bccb7ead382b0c41b79cc6e6214cc`, zichtbare versie `1.20261225.24`.
- De gecontroleerde `main` staat op `02fae91dfba96c382874815c02ac319ffad7e7dd`. Netlify toonde bij controle versie `1.20261225.23`. De featurebranch is nog niet op productie bevestigd.
- Haal de actuele remote refs op. Controleer de huidige hoofdbranch, actieve worktrees en wijzigingen voordat je begint. Gebruik een eigen werkbranch of worktree en behoud werk van andere agents. Neem nieuwere geïntegreerde wijzigingen mee als die er zijn.

## Opdracht

1. Zorg dat ingeschakelde Strava-sync na het aanmelden en opstarten nieuwe ritten ophaalt. Onderzoek hoe gewijzigde bestaande ritten veilig kunnen worden verwerkt. Behoud eigenaarschap, deduplicatie en verwijdermarkeringen.
2. Ontkoppel periodieke synchronisatie van de afzonderlijke kaartfunctie. Laat toegestane verwerking doorgaan terwijl de app open is, ook buiten de analysepagina. Maak duidelijk wat na sluiten van de app nog kan draaien en onderzoek een servertaak als dat nodig is.
3. Onderzoek welke ontbrekende ritdetails, GPS, vermogen, hartslag, plaats- en weergegevens volgens de actuele Strava-voorwaarden en toestemmingen mogen worden opgehaald, verwerkt en bewaard. Gebruik beschikbare gegevens zonder ontbrekende waarden te verzinnen. Leg beperkingen vast. Start geen onbeperkte bulkextractie of permanente opslag zonder vastgestelde toestemming en geldende rechten.
4. Toon live op de Strava-tegel de fase, verwerkte en resterende ritten waar bekend, pauzes door API-limieten en fouten. Toon ook de eindstatus. Houd detailverwerking gescheiden van de gewone ritindex.
5. Test accountisolatie, ontbrekende velden, limieten, onderbreken en hervatten, en de tegel tijdens synchronisatie. Controleer de relevante tests en de Netlify-build. Gebruik geen privégegevens of geheimen in commits.

## Aanknopingspunten

Bekijk `assets/strava-sync.mjs`, `assets/strava-map-feed.mjs`, `assets/strava-stream-analysis-manager.mjs`, `assets/training-insights-details.mjs`, `netlify/functions/strava/sync.mjs` en de Strava-tegel in `ride.html`. Lees ook `docs/strava-detail-enrichment.md` voor de vastgelegde opslagbeperkingen. De oudere `docs/strava-sync-builder-handoff.md` beschrijft de eerdere owner-sync.

## Afronden

Volg `AGENTS.md`. Voer voor een afgeronde gebruikerswijziging eenmaal `node tools/bump-version.cjs` uit voordat je de eindcontroles en commit doet. Controleer de diff, push de eigen branch en deel branch, commit, versie, tests en eventuele beperkingen. Stem integratie af met de andere builder. Controleer na geautoriseerde integratie ook de Netlify-build en de daadwerkelijk gepubliceerde versie.
