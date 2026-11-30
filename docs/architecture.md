# Vride — architectuur en codekaart

## 1. Systeemoverzicht

Vride is een client-side indoor-fietsrit in de browser. De openbare app is een statische webpagina: `index.html` bevat de HTML, CSS, Three.js-applicatie, routeverwerking, trainer- en hartslagcommunicatie, instellingen, statistieken en audio. Er is geen eigen server-API, database of accountlaag in deze bronversie.

```mermaid
flowchart LR
  User[Gebruiker] --> UI[HTML/CSS in index.html]
  UI --> App[Inline ES-module]
  App --> Three[Three.js renderer en scène]
  App --> Course[assets/leckhampton.js en OSM-laag]
  App --> Store[localStorage en sessionStorage]
  App --> BLE[Web Bluetooth trainer en hartslag]
  App --> Browser[Web Audio en Speech Recognition]
  UI --> Maps[Leaflet + externe kaarttegels na toestemming]
  Build[tools/*.py] --> Course
  Build --> Deploy[deploy.sh -> Spacefast]
```

De tekening beschrijft aangetroffen koppelingen. De repository bevat geen afzonderlijke backend of build pipeline.

## 2. Runtime-opbouw

### Pagina en presentatie

- `index.html:1-308`: document, een groot inline stylesheet, routekeuzescherm, instellingen-overlay, metrics, bediening, toestemmingsbanner en canvas.
- De interface is in donkere, warme tinten opgebouwd met goud/oker als accent. De 3D-scène vult het viewport; controls en metrics liggen als overlays erboven.
- CSS bevat mobiele breakpoints bij 760 px. De launch- en settingspanelen krijgen één kolom op smalle schermen; metrics veranderen naar twee kolommen.

### Applicatiemodule

`index.html:309-2965` is één ES-module. De code importeert Three.js `0.160.0` en add-ons via een inline import map die naar jsDelivr wijst.

De module bevat herkenbare secties, maar geen aparte modulegrenzen:

1. Instellingen, metricdefinities en telemetrie (`:321-393`).
2. Random/noise-, terrein- en texturehelpers (`:395` e.v.).
3. Three.js renderer, camera, sky, course-data en terreinmesh.
4. Vegetatie, rotsen, bebouwing, weg, weersystemen en wegoppervlakken.
5. Ritsimulatie: vermogen, helling, snelheid, afstand, weer en animatie.
6. Launcher, route-details, GPX-import, Leaflet-kaart en hoogteprofiel.
7. Settings, lokaal opgeslagen voorkeuren, device-inventaris en metrics.
8. FTMS, Tacx-uitbreiding, Bluetooth-connectie, trainer- en hartslagparsing.
9. Ritlog, spraakbediening en Web Audio.

De functies zijn intern benoemd, maar delen grotendeels globale variabelen en DOM-elementen binnen dezelfde lexical scope. Er is geen publieke module- of service-interface.

## 3. Kaart van bestanden

| Pad | Rol |
|---|---|
| `index.html` | Applicatie en complete browserinterface. |
| `assets/leckhampton.js` | Gegenereerde Leckhampton-weg, hoogtemodel en bronvermelding. |
| `assets/leckhampton_osm.js` | Gegenereerde OSM-gebouwen, bosmasker, bomen, heggen en muren. |
| `assets/*.jpg` | Poly Haven texturen voor asfalt, gras, rots en grind. |
| `assets/textures.js` | Base64-kopie van texturen als `file://` fallback. |
| `tools/build_leckhampton.py` | Haalt route/terrain-invoer op en bouwt Leckhampton-data. |
| `tools/build_leckhampton_osm.py` | Zet gecachte Overpass/OSM-data om naar renderbare objecten. |
| `deploy.sh` | Kopieert publicatie-assets naar `dist/` en roept `sf publish` aan. |
| `.claude/launch.json` | Lokale Python HTTP-serverconfiguratie. |
| `README.md`, `LICENSE` | Productuitleg, credits en MIT-code-licentie. |

Er zijn geen package-manifesten, formele buildconfiguratie, testmap, CI-workflows of afzonderlijke architectuurdocs aangetroffen.

## 4. Belangrijkste gegevensstromen

### Route en terrein

De URL-parameter `course` kiest valley, Leckhampton, custom, surface-lab of live. Leckhampton-data wordt als globale `window.RIDE_COURSES` geladen. De gecomprimeerde DEM wordt door de app gedecodeerd en gebruikt voor terrein- en wegmesh. De OSM-export levert aanvullende decorobjecten. GPX-punten worden in de browser geparsed, op afstand gladgestreken en opgeslagen als `vride-custom-route` in localStorage.

De Live Route Lab berekent een hoogteprofiel uit een geselecteerd profiel. De code past routeweg, terrein rondom de weg en de landschapskleur/fog dynamisch aan.

### Vermogen en snelheid

Trainertelemetrie voedt de simulatie. De `tick()`-lus werkt maximaal 50 ms per frame en berekent krachten uit vermogen, helling, rolweerstand, luchtweerstand, optionele wind en een remterm boven 54 km/u. Wind staat standaard uit; bij Beaufort 1–7 verandert de langs-de-route-component de aerodynamische kracht. Richtingen worden relatief aan de route gekozen; willekeurige richting wisselt periodiek. Dezelfde component gaat mee in FTMS-simulatiecommando's wanneer de trainer de functie ondersteunt. De trainerhelling is standaard 50% van de routehelling.

### Apparaten

Web Bluetooth gebruikt browser device chooser en waar beschikbaar `getDevices()` voor herverbinding. FTMS Indoor Bike Data en Cycling Power/Heart Rate gegevens worden geparsed. Trainerweerstand volgt alleen als de trainer FTMS control ondersteunt. Experimentele Road Feel verstuurt daarnaast een Tacx-specifiek BLE-commando; dit is geen standaard FTMS-functionaliteit.

### Opslag

- Instellingen: `vride-settings-v1`.
- GPX-route: `vride-custom-route`.
- Laatste trainer en hartslagsensor: aparte browserkeys.
- Hellingfactor en ritlog: lokale opslag, zonder account of serversynchronisatie.
- Launcherstatus: sessionStorage.

De exacte inhoud en grenzen staan per feature in de functionele specificatie. Gegevens worden op dezelfde browser-origin bewaard.

## 5. Externe runtime-afhankelijkheden

| Afhankelijkheid | Gebruik | Gevolg als niet beschikbaar |
|---|---|---|
| Three.js 0.160.0 via jsDelivr | 3D-rendering en post-processing | Hoofdrit kan niet starten. |
| Leaflet 1.9.4 via unpkg | Kaartpreview in launcher | Kaart blijft onbeschikbaar; kaarttegels zijn apart extern. |
| OSM/CyclOSM/OpenTopoMap/Esri | Kaartlagen | Routepreview vereist netwerk en toestemming voor externe kaartdiensten. |
| Web Bluetooth | Trainer en hartslagsensor | Rit blijft manueel mogelijk; apparaten vragen compatibele browser/secure context. |
| SpeechRecognition | Stemcommando's | Feature ontbreekt op browsers zonder API. |
| Web Audio | Wind-, band- en weersgeluid | Geluid ontbreekt of start pas na user gesture. |

Poly Haven-texturen worden lokaal meegeleverd. Three.js en de kaart-/tegellibraries niet.

## 6. Opbouw van cursus-assets

`build_leckhampton.py` gebruikt externe route- en Environment Agency LiDAR-gegevens om een hoogtegrid en wegpunten te genereren. `build_leckhampton_osm.py` verwerkt OSM-elementen uit vooraf gecachte JSON-bestanden en encodeert bosgebieden als bitmap. De app leest beide resultaten in de browser. De broncode bevat dus de outputdata, maar niet de invoercache van de OSM-verrijking.

## 7. Architectuurgrenzen en groeipad

De huidige monoliet is praktisch voor een proof-of-concept, maar maakt onafhankelijke wijzigingen, unit tests en regressie-isolatie lastig. Bij productisering is een veilige eerste splitsing:

1. `domain/`: routeprofiel, afstand/helling, fysica, telemetrie-statistieken en opslagformaten.
2. `devices/`: Web Bluetooth FTMS, hartslag en Tacx-experiment met expliciete interfacegrenzen.
3. `scene/`: Three.js renderer, course loader, terrein, objecten en weer.
4. `ui/`: launcher, settings, metrics en overlays.
5. `data/`: gegenereerde course-assets en provenance-metadata.

Maak deze splitsing pas na gedragsspecificatie en kleine regressietests; een brede herbouw is niet vereist om de huidige bron te begrijpen.

## Current architecture update — 2026-11-29

This document's original system map is a historical static-app snapshot. The current checkout also has `server.cjs`: a local prototype API for accounts, sessions, presence, and Strava. The Node server binds to loopback and keeps some state in process memory, so it is not the production backend for Netlify. The repository has no configured Netlify or Supabase project. The Companion target decision, including the temporary QR pairing and private Realtime design, is recorded in [ADR-001](architecture/ADR-001-mobile-companion-controller.md). The companion concept page is demo-only and does not connect to a ride.