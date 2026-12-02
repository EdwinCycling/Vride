# Bijdragen en testen

Deze handleiding is voor testers en voor iedereen die een wijziging in Vride wil voorstellen.

## Alleen de huidige versie testen

1. Open [de Vride-ritstudio](https://vride-cycling.netlify.app/ride.html).
2. Noteer het versienummer dat bij de routekeuze staat.
3. Test de route, instelling of apparaatverbinding die je wilt beoordelen.
4. Deel je bevinding met het versienummer, browser en besturingssysteem, gekozen route, stappen om het probleem te zien en wat je verwachtte versus wat er gebeurde. Voeg alleen schermafbeeldingen toe zonder account- of privéritgegevens.

De huidige URL volgt de gepubliceerde productie-uitrol vanaf main. Een wijziging op main kan dus ook de versie op deze URL veranderen. Netlify Deploy Previews gebruiken per pull request een aparte URL, maar de instelling voor Deploy Previews is buiten deze repository geregeld en is tijdens deze documentatiecontrole niet bevestigd. Behandel een pull request-preview pas als testomgeving nadat Netlify bij die pull request een geslaagde previewlink toont.

## Een probleem of idee melden

Gebruik de Issues-tab van [de openbare repository](https://github.com/EdwinCycling/Vride/issues) als die beschikbaar is. Voeg de informatie uit de checklist hierboven toe. Zet geen tokens, wachtwoorden, e-mailadressen, Strava-bestanden of privéritten in een openbare melding.

Als Issues is uitgeschakeld, stuur de melding dan aan de projectbeheerder. Een melding is nog geen wijziging in de broncode; bespreek eerst de gewenste uitkomst.

## Een codewijziging voorstellen

De repository is openbaar. Iedereen kan de code lezen en een eigen fork maken; alleen mensen met schrijftoegang kunnen rechtstreeks een branch in de oorspronkelijke repository pushen. Gebruik nooit main als werkbranch.

### Als je schrijftoegang hebt

~~~powershell
git clone https://github.com/EdwinCycling/Vride.git
cd Vride
git switch -c fix/korte-omschrijving
~~~

### Als je geen schrijftoegang hebt

Maak eerst [een fork van Vride op GitHub](https://github.com/EdwinCycling/Vride/fork) en clone daarna jouw fork:

~~~powershell
git clone https://github.com/JOUW-GEBRUIKERSNAAM/Vride.git
cd Vride
git remote add upstream https://github.com/EdwinCycling/Vride.git
git switch -c fix/korte-omschrijving
~~~

Pas de code op die branch aan. Start de app lokaal met de stappen in [de ontwikkelhandleiding](docs/development.md) en voer de passende checks uit. Schrijf kleine commits met een korte uitleg en push de branch naar jouw fork of de gedeelde repository.

Voeg alleen de bestanden toe die je bewust hebt aangepast; gebruik geen `git add .`. Controleer daarna de staged wijzigingen voordat je commit:

~~~powershell
git add pad/naar/gewijzigd-bestand
git diff --cached --check
git diff --cached --stat
git commit -m "Fix korte omschrijving"
git push -u origin fix/korte-omschrijving
~~~

Open op GitHub een pull request van jouw branch naar main van EdwinCycling/Vride. Beschrijf het probleem, de wijziging, hoe je die zelf hebt gecontroleerd en eventuele beperkingen. Een pull request laat de wijziging bespreken en beoordelen voordat die in main terechtkomt. De projectbeheerder beslist over samenvoegen.

Als Netlify voor de repository Deploy Previews heeft ingeschakeld, verschijnt na een geslaagde build een previewlink in de pull request. Er staat geen GitHub Actions-workflow in deze repository; ga er dus niet van uit dat GitHub automatisch de tests uitvoert. Een Netlify-build is ook geen vervanging voor de tests of een browser- en apparaattest.

## Lokale controle

- Start de ontwikkelserver met **node server.cjs** en open **/ride.html**.
- Voer de JavaScript-regressietests uit met **node --test tools/*.test.mjs tools/*.test.cjs**.
- Voor wijzigingen in Netlify Functions: **npm ci --prefix netlify/functions**, daarna **npm test --prefix netlify/functions**.
- Voor Firestore-regels: zie de emulatorstappen in [docs/development.md](docs/development.md).

Tests kunnen specifieke emulator- of browserinstellingen nodig hebben. Beschrijf in de pull request welke checks daadwerkelijk zijn uitgevoerd; markeer een niet-uitgevoerde check niet als geslaagd.

## Versie en inhoud van commits

Voor een voltooide wijziging die de zichtbare app verandert, verhoog je de appversie één keer met **node tools/bump-version.cjs** voordat je de definitieve controle en commit doet. Documentatiewijzigingen zonder zichtbare appwijziging krijgen geen nieuwe appversie.

Controleer voor pushen met **git status** en de diff dat je alleen bedoelde bestanden toevoegt. Commit nooit .vride-local, .env, credentials, Firebase-service-accountgegevens, Strava-tokens, persoonlijke ritgegevens of buildoutput. Deel secrets ook niet in Issues of pull requests.
