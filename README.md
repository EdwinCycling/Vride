# Vride

Vride is een browserapp voor indoor fietsen: kies een route, rijd met een compatibele Bluetooth-smarttrainer en bekijk je ritgegevens. Een smarttrainer is nodig om te kunnen rijden; handmatige vermogensinvoer vervangt de trainer niet. De openbare repository bevat de webapp, broncode, tests en documentatie.

## Probeer Vride

- [Open de huidige versie van de ritstudio](https://vride-cycling.netlify.app/ride.html)
- [Open de Vride startpagina](https://vride-cycling.netlify.app/)
- [Bekijk de openbare GitHub-repository](https://github.com/EdwinCycling/Vride)

De ritstudio toont het versienummer bij de routekeuze. Noteer dat nummer bij feedback. De gecontroleerde Netlify-publicatie komt van GitHub-tak main; dit is de live productie-URL, geen afgescheiden testomgeving. Na publicatie van nieuwe wijzigingen op main toont dezelfde URL de nieuwere versie.

## Wat je kunt doen

- Rijden op vaste en World Map-routes, circuits en routeprofielen.
- Een eigen GPX-route importeren en ritten exporteren.
- Een compatibele Bluetooth FTMS-trainer en optionele hartslagsensor verbinden.
- Instellingen, routes en voltooide ritten met je Google-account synchroniseren.
- Optioneel je positie delen met andere rijders op dezelfde route.
- Een telefoon als companion-controller gebruiken voor een rit op de desktop.
- Een opgeslagen rit handmatig of automatisch naar Strava uploaden wanneer Strava is ingericht.

De beschikbaarheid van Bluetooth, Google-aanmelding, kaarten en online functies hangt af van browserrechten, netwerk en de configuratie van Firebase en Netlify. De companion en trainerbediening vereisen compatibele browsers en apparaten.

## Gebruikershandleiding

- [Volledige Vride-gebruikershandleiding](docs/user-guide.md) — routes kiezen, GPX importeren, trainer starten, instellingen, metrics, export, Strava, live rijders en telefoonbediening.

## Lokaal starten

Vereist: Node.js 22 aanbevolen en een moderne browser. De hoofdmap heeft geen npm-installatie nodig.

~~~powershell
git clone https://github.com/EdwinCycling/Vride.git
cd Vride
node server.cjs
~~~

Open daarna http://localhost:8791/ voor de startpagina of http://localhost:8791/ride.html voor de ritstudio. De lokale server luistert alleen op deze computer. Google-aanmelding en Firebase-synchronisatie werken alleen als localhost voor het Firebase-project is toegestaan.

## Testen en bijdragen

Wil je alleen testen? Open de live ritstudio en stuur je collega de versie die je daar ziet. Wil je code of documentatie aanpassen? Begin op een eigen branch of fork en stel daarna een pull request voor. Werk nooit rechtstreeks op main.

- [Bijdragen, testen en pull requests](CONTRIBUTING.md)
- [Installatie, ontwikkelcommando's en verificatie](docs/development.md)
- [Documentatie-index en status](docs/README.md)

## Technische documentatie

- [Functionele beschrijving](docs/functional-specification.md)
- [Architectuur, componenten en gegevensstromen](docs/architecture.md)
- [Installatie, ontwikkeling en verificatie](docs/development.md)
- [Netlify-functies en Strava-configuratie](netlify/functions/README.md)
- [Mobile Companion-besluit](docs/architecture/ADR-001-mobile-companion-controller.md)

De bronboom bevat daarnaast historische test- en onderzoeksrapporten. De datum en reikwijdte daarvan staan in de documentatie-index. Een beschreven feature is niet automatisch end-to-end getest op alle browsers of apparaten.

## Privacy en veilige bijdragen

Je accountgegevens en opgeslagen ritten zijn persoonlijk. Deel geen wachtwoorden, tokens, Strava-gegevens, service-accountbestanden of privéritgegevens in GitHub Issues of pull requests. Voeg geen .vride-local, .env, lokale output of gegenereerde testdata toe. De Netlify-build gebruikt een expliciete bestandsallowlist.

## Licentie en credits

De applicatiecode valt onder MIT; route- en mediabronnen kunnen eigen licentievoorwaarden hebben. Zie [LICENSE](LICENSE) en de bronvermeldingen in de app en documentatie.
