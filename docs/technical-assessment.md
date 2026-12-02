> **Historische momentopname — 25 november 2026.** Deze statische beoordeling is gebaseerd op een oudere bronversie. De huidige repository bevat inmiddels tests, Firebase-account- en opslagintegratie, Netlify Functions en een Netlify-build. Claims hieronder zoals “geen tests”, “geen backend” en “geen build” beschrijven alleen de toen onderzochte snapshot. Gebruik [de actuele architectuur](architecture.md), [functionele beschrijving](functional-specification.md) en [ontwikkelhandleiding](development.md) voor de huidige repository. Dit rapport is geen actuele security-, browser-, hardware- of productieacceptatie.

# Vride — technische beoordeling en benodigd vervolgwerk

## 1. Samenvatting

De bron is een rijke browserproof-of-concept met implementaties voor 3D-rijden, routes, lokale opslag en apparaatprotocollen. De eenvoudigste manier om de ervaring te itereren is ook de grootste onderhoudsgrens: vrijwel alle logica zit in een inline script van circa 2.650 regels in `index.html`. Deze beoordeling is statisch; er is geen browser-, hardware- of performanceacceptatie uitgevoerd.

## 2. Wat sterk is in de huidige opzet

- Statische hosting houdt serverbeheer en accountgegevens buiten scope.
- Route-, terrain-, OSM- en interfacebestanden zijn in de repository terug te vinden.
- GPX-hoogtes worden op afstand gefilterd voordat ze als weghelling en trainerinput worden gebruikt.
- Settings en devicebeschikbaarheid worden expliciet in UI verwerkt.
- Externe kaartdiensten vereisen een expliciete toestemming voordat Leaflet wordt geladen.
- Licentie- en bronvermelding voor code, LiDAR, OSM en Poly Haven zijn in README opgenomen.
- Three.js scenery gebruikt instancing/geometry batches op meerdere plekken om renderkosten te beheersen.

## 3. Bevindingen en risico's

### P1 — Monolithische applicatie zonder geautomatiseerde verificatie

De inline ES-module combineert rendering, simulatiefysica, DOM, GPX, Web Bluetooth, opslag, privacy, audio en spraak. Er zijn geen tests, package manifest, linter, CI-workflow of buildvalidatie aangetroffen. Een wijziging in gedeelde state kan UI, route, trainer en scenery tegelijk beïnvloeden.

**Aanbevolen:** leg kernregels vast en voeg kleine tests toe voor GPX parsing/smoothing, route stats, hoogtefactoren, telemetry en persistence voordat grote module-extractie start.

### P1 — Externe afhankelijkheden en foutpaden

Three.js is vereist via jsDelivr; Leaflet en kaarttegels komen van andere providers. Geen package lock of lokaal dependency bundle aangetroffen. CDN-uitval of netwerkbeperkingen kunnen ritstart of routepreview breken.

**Aanbevolen:** beslis welke assets extern mogen blijven, toon een duidelijke herstelbare foutmelding wanneer 3D-modules ontbreken en documenteer netwerk/privacy-impact per provider.

### P1 — Operationeel risico in deployscript

`deploy.sh` verwijdert alles op topniveau binnen `dist/` behalve `.spacefast` en publiceert daarna. Dit is een bewuste distributie-reset, maar vereist dat het target exact de verwachte repo-map is en dat niets in `dist/` handmatig bewaard wordt.

**Aanbevolen:** valideer repository-root en verwachtte doelmap vóór verwijdering, gebruik bij voorkeur een expliciete staging-output-directory en test deploys eerst met een dry-run als Spacefast die ondersteunt. Dit document voert geen deployment uit.

### P2 — GPX-validatie en begrenzing

De parser accepteert trackpunten als numerieke latitude/longitude en vult ontbrekende elevatie met 0. Aangetroffen code checkt geen geografische bereiken, bestandsgrootte, maximaal aantal punten of segment-/trackselectie. Een groot of defect bestand kan geheugen en preview vertragen; hoogte nul kan route-statistieken vertekenen.

**Aanbevolen:** valideer lat/lon bereik, GPX track/segmentkeuze, datalimieten en ontbrekende hoogte expliciet; toon parsefouten direct in de UI.

### P2 — Lokale opslag zonder versie-/quota-afhandeling op alle paden

Voorkeuren en custom route worden in localStorage bewaard. Sommige writes zijn in try/catch, maar `saveSettings` en GPX import schrijven zonder lokale foutmelding af te vangen. Browserquota/private mode kunnen opslaan blokkeren.

**Aanbevolen:** één opslagadapter met schema-versie, validatie, migratie en zichtbare quota-/savefouten. Stel retentie/export van GPX en ritlog vast.

### P2 — Metingen en afgeleide trainingsmetrics

De UI bevat FTP, NP, TSS, calorie- en FTP-schattingen. De README vermeldt formules en de broncode rekent tijdgesamplede waarden uit. Er zijn geen testvectors of sportwetenschappelijke acceptatiecriteria aangetroffen; gebruiker kan deze cijfers als schattingen ervaren als definities niet transparant zijn.

**Aanbevolen:** definieer tijdsampling, ontbrekende/0-vermogenbehandeling, units en formulebron; label schattingen en valideer edge cases met bekende inputreeksen.

### P2 — Toegankelijkheid en mobiele ergonomie

Markup heeft enkele ARIA-attributen en responsive breakpoints, maar de aangetroffen bron biedt geen gedocumenteerde keyboard-/screenreader-acceptatie, zichtbare focus-standaard of low-motion alternatief.

**Aanbevolen:** voer keyboard-only, screenreader en mobile viewport review uit voordat toegankelijkheid als ondersteund claim wordt gebruikt.

### P3 — Assetgewicht en first-load

De meegeleverde `assets/textures.js` is circa 20,5 MB en is fallback wanneer browser niet door externe JPG's kan lezen of de query `embedded` gebruikt. De Leckhampton DEM/OSM-bestanden zijn ook substantieel. `deploy.sh` sluit `textures.js` bewust uit voor publicatie.

**Aanbevolen:** meet echte koude laadtijd; houd file:// fallback duidelijk gescheiden van webdeployment en overweeg compressie/asset streaming als metingen dat rechtvaardigen.

### P3 — Ad hoc protocolintegraties

FTMS is een standaard Bluetooth-profiel; Tacx Road Feel wordt als niet-officieel protocol en experimentele BLE-feature omschreven. Verbindingen zijn browser- en trainerafhankelijk.

**Aanbevolen:** houd de Tacx-extensie achter opt-in en apparaatfeature-detectie; documenteer veilig stop-/disconnectgedrag en test op compatibele hardware.

## 4. Privacy, data en externe diensten

- Geen account, app-backend of server-side database aangetroffen.
- GPX, metricsvoorkeuren, apparaat-id's, trainerinstellingen en ritlog staan in browseropslag.
- Web Bluetooth-pairing is door browserpermissies gebonden aan origin/browserprofiel.
- Kaartkeuze activeert Leaflet op unpkg en verzoeken naar OSM/CyclOSM/OpenTopoMap/Esri; providers kunnen het routegebied afleiden uit tile requests.
- Three.js wordt vanaf jsDelivr geladen.
- Web Audio en Speech Recognition worden in browser uitgevoerd.
- De README stelt dat Vride geen trackingcookies zet; dit is geen externe privacy- of netwerkverificatie.

## 5. Herkomst en licenties

Volgens README:

- Code: MIT (`LICENSE`).
- Poly Haven-texturen: CC0.
- Environment Agency LiDAR-terrein: Open Government Licence v3.0.
- Leckhampton OSM-data: ODbL en vereiste attributie.
- Three.js: MIT.

Houd credits en bronbestanden bij distributie van route-data. Herpublicatie van OSM-afgeleide data kan aanvullende ODbL-verplichtingen activeren; controleer actuele licentieteksten en distributievorm voor een publieke release.

## 6. Ontbrekende artefacten voor een releasewaardig product

1. Browser- en trainercompatibiliteitsmatrix met fysieke device-testresultaten.
2. Geautomatiseerde unit-/integratietestset voor route, fysica, metrics en opslag.
3. Build-/lint-/CI-configuratie met dependencyversies vastgezet.
4. Herstelbare runtime-foutmeldingen en een release smoke-test.
5. Privacy-/dataverwijderings- en route-exportgedrag.
6. Toegankelijkheids- en mobiele acceptatiecriteria.
7. Deploychecklist, staging/dry-run en bevestigde rollbackprocedure.

## 7. Voorgestelde volgorde

1. **Baselinen:** leg browseruitvoering, startupconsole, laadduur, een rit op manueel vermogen en één hardwareverbinding vast.
2. **Contracten:** definieer route-input, trainerdata, metrics en opslag-schema's; voeg testvectors toe.
3. **Robuustheid:** GPX-limieten, opslagfouten, CDN-failures en Bluetooth disconnect-status behandelen.
4. **Structuur:** verplaats pure domeinfuncties eerst uit `index.html`; houd renderingwijzigingen apart.
5. **Productvalidatie:** browser/device, privacy, keyboard/screenreader, mobiel en deploymentacceptatie.

## 8. Bron en beperkingen van deze beoordeling

- Repository: [EdwinCycling/Vride](https://github.com/EdwinCycling/Vride)
- Geïnspecteerde ref: `main` op 25 november 2026.
- Commit: `a91e57af4f6a958f9ab5beca8fdebc66c942d375`.
- Belangrijkste bestanden: `index.html`, `README.md`, `tools/build_leckhampton.py`, `tools/build_leckhampton_osm.py`, `deploy.sh`, `assets/*`.
- Git-metadata is niet in de Vride-map geïnstalleerd omdat `.git` daar geen schrijfrechten heeft; alleen de werkbestanden zijn gekopieerd. De tijdelijke Git-clone bevatte de exacte commit tijdens ophalen.
- Dit is een code- en documentreview, geen run, hardwaretest, formele security-audit of deploymentreview.
