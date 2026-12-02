# Vride-architectuur

Deze kaart beschrijft de repository en runtime op basis van de huidige bronbestanden. Zij is op 2 december 2026 gecontroleerd. De architectuur beschrijft implementatiegrenzen; zij bewijst niet dat iedere externe dienst of live configuratie werkt.

Zie [ontwikkeling en installatie](development.md), [de functionele specificatie](functional-specification.md), [de gebruikershandleiding](user-guide.md) en [bijdragen](../CONTRIBUTING.md) voor de andere invalshoeken.

## Overzicht

Vride is een browserapp met een statische frontend en een klein aantal serverfuncties. De browser bezit de 3D-scène, Bluetooth-verbindingen, route-runtime en activiteitregistratie. Firebase levert identiteit, persoonlijke opslag en realtime communicatie. Netlify serveert de site en voert Strava-/QR-functies uit.

~~~mermaid
flowchart LR
  User[Gebruiker] --> Browser[Browser op HTTPS]
  Browser --> Home[index.html]
  Browser --> Ride[ride.html]
  Browser --> Account[account.html]
  Browser --> Remote[remote.html]
  Ride --> Assets[assets modules en routegegevens]
  Ride --> Bluetooth[Web Bluetooth trainer en HR]
  Ride --> Local[localStorage en IndexedDB]
  Ride --> Auth[Firebase Authentication]
  Ride --> Firestore[Firestore persoonlijke data]
  Ride --> RTDB[Realtime Database presence en companion]
  Ride --> Maps[Optionele kaartproviders]
  Ride --> Functions[Netlify Functions]
  Functions --> Strava[Strava OAuth en upload]
  Functions --> QR[Companion QR-renderer]
  GitHub[GitHub main] --> Netlify[Netlify build en deploy]
  Netlify --> Browser
~~~

Een pijl betekent dat er code voor de verbinding is. Zij is geen bewijs van productieconfiguratie, gepubliceerde regels of end-to-end acceptatie.

## Browserpagina’s en opstart

| Pad/bestand | Functie |
|---|---|
| **/** en **index.html** | Marketing-/startpagina, feature-uitleg, FAQ, installatie-informatie, privacycopy en Google-aanmeldlink. |
| **ride.html** | Ritapp: routekiezer, routevoorbeelden, 3D-renderer, trainer/sensor, rithud, activiteit, exports en instellingen. |
| **account.html** | Google-aanmelding, accountstatus, afmelden en expliciete import van lokale browserdata. |
| **/remote** → **remote.html** | Via Netlify-redirect de mobiele companioncontroller. |
| **version.js** | Enige bron van waarheid voor het zichtbare appversienummer. |
| **i18n.js**, **locales.json** | Taalkeuze en vertalingen Engels, Nederlands en Duits. |
| **sw.js** | PWA-shellcache en netwerk-/fallbackstrategie. |

Op **ride.html** laadt **account-bootstrap.js** vroeg. Het schaalt de appgerelateerde localStorage-keys per Firebase UID, verbergt de app tijdens accountinitialisatie, synchroniseert cloudwaarden en stuurt een uitgelogde gebruiker terug naar de startpagina. **account-ui.js** bouwt de Live riders-/accountwidget in, beheert de opt-in voor aanwezigheid en behandelt de Strava OAuth-terugkeer. **firebase/account-page.js** verzorgt accountpaginaacties.

De app vereist Google-aanmelding op de publieke ritstudio. De rit zelf vereist daarnaast een Web Bluetooth-smarttrainer; een handmatige vermogensbron vervangt die niet.

## Broncode per verantwoordelijkheid

| Pad | Verantwoordelijkheid |
|---|---|
| **ride.html** | Grootste browsermodule: routekeuze, Three.js-scène, simulatie, settings, Bluetooth, telemetrie, ritopslag, HUD, import en export. |
| **assets/cycling-physics.js** | Gedeelde inspannings-/fysicamodellen voor route en simulatie. |
| **assets/graphics-settings.js** | Hardwaregerichte graphicsprofielen en rendererinstellingen. |
| **assets/world-map-graph.js** | World Map-netwerk, startpunten, junctions en atlasweergave. |
| **assets/world-route-runtime.js**, **world-route-geometry.js**, **world-road-streaming.js**, **world-terrain-worker.js** | Geplande routes, routegeometrie, weg-/terreinstreaming en terreinberekening. |
| **assets/world-circuits.js**, **world-time-trials.js**, **world-gpx-route-data.js**, **stelvio-route-data.js**, **world-tuesday-loop.js** | Circuits, tijdritten en meegeleverde routegegevens. |
| **assets/world-coast.js**, **world-mountain-terrain.js**, **world-scenery.js**, **world-roadside.js**, **world-windy.js** | Gebiedslandschap, terrein, scenery, wegdetails en weers-/windpresentatie. |
| **assets/race-simulation.js**, **race-hud.js**, **climb-event-ui.js** | Virtuele race en klimgebeurtenissen. |
| **assets/track-lap-engine.js**, **track-lap-ui.js**, **one-km-track-scene.js** | Ovaalbaan en rondetiming. |
| **assets/ride-analysis.js** | Modules voor de uitgebreide ritresultaatanalyse. |
| **assets/companion-controller.js**, **assets/companion-controller.css** | Telefooninterface, metrics, routekeuzes, status en knoppen. |
| **firebase/vride-firebase.js** | Firebase SDK, Google-auth, profiel, geautoriseerde serverfetch en persoonlijke cloudopslag. |
| **account-bootstrap.js**, **firebase/cloud-storage-watcher.mjs**, **firebase/storage-policy.mjs**, **firebase/local-migration.mjs** | Accountgescheiden browseropslag, start-/conflictsync, revisions en migratie. |
| **firebase/realtime-presence.mjs** | Validatie, publicatie en projectie van tijdelijke Live riders-posities. |
| **firebase/companion-protocol.mjs**, **firebase/companion-desktop.js**, **firebase/companion-remote.js** | Pairing, realtime ritstatus, toegestane mobiele commando’s en desktopvalidatie. |
| **firebase/account-page.js**, **account-ui.js** | Accountscherm, gegevensimport, live-sharinginstellingen, Strava-status en OAuth-terugkeer. |
| **netlify/functions/strava.mjs**, **netlify/functions/strava/** | OAuth-, status- en upload-API voor Strava. |
| **netlify/functions/companion-qr.mjs**, **companion-qr-core.mjs** | Server-side QR-afbeelding voor een same-origin pairinglink. |
| **firestore.rules**, **firebase/database.rules.json** | Clienttoegangsregels voor Firestore en Realtime Database; publicatie hiervan gebeurt buiten de statische deploy. |
| **tools/build-netlify.cjs** | Allowlist-build naar **output/netlify-public**. |
| **netlify.toml** | Netlify-build, publishpad, Functions-pad, /remote redirect en basisheaders. |
| **server.cjs** | Oudere lokale server/prototype. Dit is niet de Netlify-productiebackend en hoort niet openbaar te worden gehost. |

## Dataflows

### Identiteit en accountdata

1. De browser meldt aan met Google via Firebase Authentication.
2. De bootstrap wacht op de UID, schakelt naar een per-account browsernamespace en controleert clouddata.
3. Persoonlijke waarden worden per UID in Firestore opgeslagen. Revision checks voorkomen dat een stille oude write nieuwere clouddata overschrijft.
4. Ontbrekende lokale data kan uit de cloud worden geladen. Verschillende bestaande versies worden als conflict gepresenteerd voor een expliciete gebruikerskeuze.
5. De accountpagina kan lokale/legacy-data expliciet importeren. Een bestaande cloudwaarde blijft behouden.

De synckeys omvatten instellingen, World Map-setup, GPX-routebibliotheek en actieve route, activiteiten, exportvoorkeur, gradientinstelling en live-sharingkeuze. Taal wordt als gebruikersprofielvoorkeur bewaard. De actuele browserimplementatie begrenst een cloudwaarde tot 8 MiB en kan grote waarden in stukken opslaan. Accountcache in de browser is geen versleutelde multi-user kluis; gebruik aparte browserprofielen.

Trainer-/hartslagsensorrechten, apparaatkeuze, lopende rit en gekozen exportmapmachtiging zijn browser-/apparaatspecifiek. De exportmaphandle staat in IndexedDB. Een RTDB companion-sessie is tijdelijk en is geen activiteitgeschiedenis.

### Ritten en telemetry

- De browser leest trainer-/sensorwaarden via Web Bluetooth, berekent routebeweging en toont de rithud.
- Activiteitmetingen worden tijdens de rit bijgehouden. Bij beëindigen worden een begrensde reeks samples plus route-, tijd- en resultaatinformatie bewaard.
- De activiteitenlijst heeft een retentieplafond van de laatste 100 entries.
- TCX wordt gegenereerd uit activiteitssamples. GPX wordt alleen gegenereerd als de activiteit een GPS-gebaseerde importroute heeft.
- Ritanalyse wordt client-side opgebouwd door **assets/ride-analysis.js** en lokale activiteitgegevens.
- Berekende/geschatte sportwaarden zijn browserberekeningen; er is geen aparte servercoach of AI-verwerking van de rit.

### Live rijders

De rijder kiest afzonderlijk of virtuele routepositie gedeeld wordt en of voornaam/vermogen mee mogen. Alleen een actieve ondersteunde route levert vergelijkbare posities op. **firebase/realtime-presence.mjs** valideert het kleine publieke record en koppelt de zichtbare lijst los van persoonlijke Firestoredata. Geen route/GPS-coördinaten worden als echte locatie gedeeld.

### Companion

De desktop maakt een willekeurige sessie en kortlevende pairingtoken. **/api/companion/qr** rendert alleen de same-origin link; Firebase-clientregels verzorgen claim, snapshots, commando’s en intrekking. De RTDB-regels koppelen reads aan de controlerende en geclaimde identiteit. De desktop valideert toegestane acties nogmaals. De ritgeschiedenis blijft op de desktop/clientopslag en het verliezen van de telefoon mag de rit niet beëindigen.

### Strava

De browser stuurt een Firebase ID-token en TCX naar Netlify Functions. De Function controleert de identiteit met de Firebase Admin serviceaccount, bewaart Strava-tokens server-side en vraagt status terug zonder tokens aan de browser te tonen. OAuth-state is éénmalig en UID-gebonden. De benodigde variabelen, routes en regels staan in **netlify/functions/README.md**.

## Runtime-, privacy- en degradatiegrenzen

- **Web Bluetooth:** browser, secure origin, permissie en ondersteund trainerprofiel vereist.
- **Google/Firebase:** account-, sync-, presence- en companionfuncties vereisen netwerk en geldige Firebase-configuratie/-regels.
- **Kaarten:** optionele externe tegelproviders; toestemming kan worden geweigerd. Lokale routes/profielen blijven zonder externe tegels waar mogelijk beschikbaar.
- **Three.js en assets:** renderer-assets worden lokaal geserveerd; externe providers kunnen voor kaartlagen en lettertypen netwerkverzoeken ontvangen.
- **Audio en spraak:** browser-API’s, interactie en soms microfoontoestemming vereist.
- **Strava:** Netlify runtimeconfiguratie, Strava-registratie, Firebase Admin en Firestore-regels nodig.
- **Service worker:** cachet een deel van de shell en succesvolle same-origin responses. /version.js wordt rechtstreeks opgehaald; /api/ en cross-origin requests gaan buiten de cache. De cache garandeert geen volledige offline-rit.
- **Lokale server:** de hoofdmappenserver is voor ontwikkeling. Niet op publiek netwerk zetten; lokale prototype-endpoints zijn geen production service.

## Hosting, build en beveiliging

Netlify voert volgens **netlify.toml** eerst de locked Functions-installatie uit, daarna **tools/build-netlify.cjs**, publiceert **output/netlify-public** en laadt Functions uit **netlify/functions**. Het buildscript wist en vult alleen die specifieke outputmap opnieuw. De rootbestandenlijst is expliciet; daarna worden assets en browser JS/MJS uit **firebase/** gekopieerd. Lokale data, gitmetadata en bron van serverfuncties horen niet in de publieke directory.

De Netlify-configuratie richt de /remote-rewrite in en zet X-Content-Type-Options, Referrer-Policy en X-Frame-Options headers. Dit is geen volledige security-header-audit.

De huidige productieflow is aan GitHub main gekoppeld. Er is geen **.github/workflows** CI-workflow in de repository. Netlify Deploy Preview en branch protection zijn dashboard-/GitHub-instellingen en staan niet in de bronconfiguratie. Een deploy, unit-test, emulatorrun en hardwareacceptatie zijn afzonderlijke bewijzen. Firebase-regels worden apart beheerd van de statische site.

Bewaar secrets alleen als Netlify Functions-runtimevariabelen of in beheerde secretopslag. Commit nooit Firebase Admin serviceaccounts, Strava-secrets/tokens, lokale browserdata, **.vride-local** of **.env**.

## Verificatie en actuele beperkingen

- De repository bevat pure Node-tests onder **tools/**, Firebase Emulator-tests onder **firebase/tests/** en Netlify Function-tests onder **netlify/functions/test/**.
- De commando’s en de beperkte betekenis van iedere suite staan in [ontwikkeling en installatie](development.md).
- Een groene lokale handler-/regeltest bewijst geen gepubliceerde productieconfiguratie.
- Er is geen versiegebonden E2E-bewijs voor elke feature en geen actuele browser-/trainer-/telefoonmatrix.
- De technische beoordeling van 25 november 2026 is historisch en beschrijft niet de huidige codebasis; zie [de index](README.md).
