# Ontwikkelen en installeren

Deze gids beschrijft de broncode-checkout en lokale ontwikkellus. Voor het installeren van de publieke PWA en het gebruik van routes, account, trainer en export, zie de [gebruikershandleiding](user-guide.md).

## Vereisten

- Git.
- Node.js 22 aanbevolen. De Netlify Functions-package vereist Node.js 22 of hoger.
- Een recente Chrome- of Edge-browser voor Web Bluetooth op een ondersteunde computer.
- Een HTTPS-origin of localhost voor Bluetooth-API’s.
- Een compatibele Bluetooth-smarttrainer om een daadwerkelijke rit te starten.
- Firebase-toegang/configuratie voor Google-authenticatie, accountdata, live aanwezigheid en companiongebruik.
- Netwerktoegang voor het ophalen van accounts, externe kaarttegels, Strava, en waar de bron dat gebruikt, CDN-/font-assets.

De hoofdmap heeft geen package.json en voor de lokale statische server hoeft geen root-npm-installatie uitgevoerd te worden.

## Repository ophalen en starten

~~~powershell
git clone https://github.com/EdwinCycling/Vride.git
cd Vride
node server.cjs
~~~

De lokale server luistert standaard op **http://localhost:8791** en bindt aan 127.0.0.1. Open **/** voor de startpagina, **/ride.html** voor de ritstudio, **/account.html** voor accountacties of **/remote** alleen wanneer de redirect lokaal is nagebootst. De eenvoudige Node-server hoeft geen assets te bundelen.

**server.cjs** bevat oudere lokale account-, aanwezigheid- en Strava-prototype-endpoints en lokale state onder **.vride-local/** (of de map in VRIDE_DATA_DIR). Het is niet de Netlify-productiebackend, gebruikt een andere auth-/opslagroute en mag niet op een publiek netwerk worden gezet. De huidige browseraccountflow gebruikt Firebase. Commit nooit de lokale data.

Google-aanmelding en Firebase-sync werken lokaal alleen wanneer Firebase localhost als toegestane origin accepteert en de projectregels/configuratie beschikbaar zijn. Web Bluetooth vraagt in de browser expliciet permissie en vereist compatibele hardware. Een lokale route-/3D-weergave kan verder werken zonder Strava of kaarttegels, maar is geen volledige productieconfiguratietest.

## Repositorykaart

| Pad | Doel |
|---|---|
| **index.html**, **ride.html**, **account.html**, **remote.html** | Statische browserpagina’s. |
| **assets/** | Route-, terrein-, renderer-, fysica-, race-, UI- en companionmodules. |
| **firebase/** | Client auth/sync, rules tests, realtime presence en companiontransport. |
| **netlify/functions/** | Serverless Strava- en QR-functies; eigen package.json en lockfile. |
| **tools/** | Buildscript en pure Node-regressietests. |
| **docs/** | Gebruikers-, functionele, architectuur-, installatie- en historische documenten. |
| **firestore.rules**, **firebase/database.rules.json** | Firebase clienttoegangsregels; deze deployen niet met de statische Netlify-site. |
| **netlify.toml** | Netlify-build- en hostingconfiguratie. |
| **version.js** | Enige bron van waarheid voor zichtbare appversie. |
| **server.cjs** | Lokale prototype-server; niet de productiebackend. |

Meer detail staat in de [architectuurkaart](architecture.md).

## Installeren als gebruiker

De gehoste app kan in browsers met PWA-ondersteuning via de browserinstallatieoptie aan het apparaat worden toegevoegd. De exacte tekst/plek van die browseractie verschilt per browser en besturingssysteem. Een geïnstalleerde PWA is nog steeds een webapp. Trainer, account, externe kaarten en synchronisatie blijven afhankelijk van de browsermachtigingen, hardware en diensten. De service worker biedt gedeeltelijke shellcache, geen volledig offline fietsen.

## Lokale controles

### Pure Node-tests

~~~powershell
node --test tools/*.test.mjs tools/*.test.cjs
~~~

Dit draait de bestaande Node-testbestanden in tools, zoals route-, opslag-, i18n- en UI-contracttests. Het is geen browser-, Bluetooth- of hardwaretest.

### Netlify Function-tests

~~~powershell
npm ci --prefix netlify/functions
npm test --prefix netlify/functions
~~~

De Netlify suite voert handler-tests uit met de daarvoor ingerichte testopslag. Zij bewijst geen Strava-appregistratie, Netlify secrets, Firebase Admin-productietoegang of live OAuth.

### Firestore Security Rules-tests

~~~powershell
npm ci --prefix firebase/tests
npm test --prefix firebase/tests
~~~

Het npm-script start een lokale Firestore Emulator voor het testbestand. Dit controleert de genoemde rule-scenario’s tegen die emulator. Het publiceert de regels niet en test niet de live Firebase-configuratie. De emulatorinstellingen staan in **firebase.json**.

### Netlify-publicatie lokaal bouwen

~~~powershell
npm ci --prefix netlify/functions
node tools/build-netlify.cjs
~~~

De statische allowlist-build schrijft **output/netlify-public/**. Hij ruimt die doelmap opnieuw op en vult alleen expliciet gekozen webbestanden, assets en browserbestanden uit firebase/ aan. Netlify Functions blijven daarnaast in **netlify/functions/** en worden door Netlify apart geladen. Bekijk vóór lokaal uitvoeren de buildscriptbestemming en werkmap.

De Netlify-configuratie voert de locked Functions-installatie uit, daarna het buildscript, publiceert **output/netlify-public** en gebruikt **netlify/functions** voor de Functions. De rewrite voor **/remote** staat in **netlify.toml**.

## Wat iedere controle aantoont

| Controle | Bewijs | Bewijst niet |
|---|---|---|
| Pure Node-tests | Alleen de genoemde geïsoleerde logica-/UI-contractcases. | Three.js-rendering, layout, browserpermissies of een smarttrainer. |
| Functions-tests | Alleen de geteste handlerscenario’s met testdependencies. | Productie-secrets, OAuth, Strava-API of productie-Firebase. |
| Firestore emulator-tests | De geteste Firestore-rulescenario’s in de emulator. | Gepubliceerde live regels of RTDB-/productiestatus. |
| Netlify-build lokaal | Dat het allowlist-buildscript output kan maken. | Geslaagde deploy, Preview-instelling of werkende siteflows. |
| Browsercontrole | De concrete browser, origin, account, route en handeling. | Andere browsers, hardwaremodellen, service worker-staat of productieaccounts. |
| Trainer-/telefoontest | Alleen de gebruikte apparaten en pairing-/ritstappen. | Algemene hardwarecompatibiliteit of foutloos gedrag op andere combinaties. |

Voer alleen de relevante suite uit en rapporteer exact welke checks zijn uitgevoerd. Een niet-uitgevoerde controle is geen geslaagde controle.

## Firebase en Netlify-configuratie

De browserconfiguratie in **firebase/config.js** is publieke clientmetadata; zij is geen Firebase Admin-credential. Firebase Authentication moet de origin toestaan. Firestore- en Realtime Database-rules staan in de repository, maar moeten expliciet met de emulator worden gecontroleerd en apart worden gepubliceerd.

Strava-runtimevariabelen worden uitsluitend bij de Netlify Functions ingesteld. Namen en functies staan in **netlify/functions/README.md**. Zet nooit serviceaccount-json, Strava-secret, OAuth-token, ID-token of gebruikersdata in een bronbestand, document, commit, Issue of pull request. Voor QR-rendering is geen Firebase Admin-credential nodig; pairingtransport gebruikt de bestaande client-/RTDB-regels.

Netlify Deploy Previews, branch protection en GitHub-rechten staan niet vast in deze repository. Controleer het GitHub- of Netlify-dashboard wanneer je die status nodig hebt. Er staat geen GitHub Actions-workflow in **.github/workflows/**; ga niet uit van automatische GitHub-testuitvoering.

## Meewerken, versies en publicatie

- Gebruik een eigen branch met een korte naam of een fork; werk niet direct op main.
- Bijdragers zonder schrijfrechten maken een fork en stellen een pull request naar main van EdwinCycling/Vride voor.
- Zie [CONTRIBUTING.md](../CONTRIBUTING.md) voor de testerchecklist, Issue-template-informatie en pull-requeststappen.
- Een pull request is reviewbaar voordat de wijziging main bereikt. Een Netlify Deploy Preview is alleen beschikbaar als de externe siteconfiguratie die functie inschakelt en een previewbuild slaagt.
- **version.js** is de enige versiebron. Voor een afgeronde zichtbare appwijziging schrijft de repositoryprocedure één nieuw versienummer vóór eindcontrole/commit. Alleen documentatiewijzigingen krijgen geen appversie.
- De productie-URL volgt main en is dus geen vaste test-snapshot. Voor feedback noteer je de zichtbare appversie; voor een geïsoleerde preview gebruik je alleen de previewlink die GitHub/Netlify voor die pull request toont.

## Gegevens en lokale opruiming

Bewaar browserprofieldata en **.vride-local/** buiten Git. Voeg geen **.env**, outputbuilds, credentials, tokens, lokale activiteiten, private GPX-export of testdata toe. De root build gebruikt een allowlist om niet-openbare bestanden buiten de public output te houden.

Reset je browserdata alleen als je begrijpt dat daarmee lokale caches, actieve routekeuzes, niet-gesynchroniseerde gegevens en Bluetooth-toestemmingen kunnen verdwijnen. Gebruik de ingebouwde accountimport voor expliciet herstel; een browsercache is niet hetzelfde als een onafhankelijke backup.
