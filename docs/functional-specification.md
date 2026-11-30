# Vride — functionele specificatie

## 1. Productdoel

Een gebruiker kan in een browser een visuele indoor-fietsrit rijden op een procedurele route, een Leckhampton-route of een zelf geïmporteerde GPX. Vermogen kan handmatig worden gekozen of worden gemeten met een compatibele fietstrainer. De app toont ritmetrics en houdt lokaal een ritlog bij.

Dit beschrijft de aangetroffen eerste bronversie en is geen acceptatietestresultaat.

## 2. Gebruikers en voorwaarden

- Recreatieve fietser op desktopbrowser met toetsenbord, muis of trainer.
- Optioneel een Bluetooth smart trainer en hartslagsensor.
- Compatibele Chromium-browser op geschikte secure origin nodig voor Web Bluetooth; lokaal via HTTP-server starten is de gedocumenteerde ontwikkelroute.
- Een werkende WebGL-implementatie en toegang tot CDN zijn vereist voor de volledige 3D-ervaring.

## 3. Hoofdflow

1. Open de pagina. De gebruiker ziet de launcher, tenzij een course-parameter of opgeslagen launcherstatus de ritweergave direct opent.
2. Kies een route en inspecteer waar beschikbaar kaart, afstand, stijging, hoogtebereik en profiel.
3. Stel vermogen, trainer, hellingfactor en weer in; optioneel hartslag, geluid en metrics via instellingen.
4. Start de rit. Afstand, snelheid, hoogte/helling, weer en telemetrie bewegen mee met de simulatie.
5. Gebruik ritbediening of toetsen/spraak; open instellingen of ritlog indien gewenst.
6. De ritlog wordt periodiek lokaal opgeslagen zodra de rit minstens 100 m heeft bereikt.

## 4. Functionele eisen per onderdeel

### Routekeuze en launcher

- **FR-01** De launcher biedt de procedurele vallei, Leckhampton, Surface Lab, Live Route Lab en een custom GPX-route.
- **FR-02** Routekaarten geven de geselecteerde route aan. De routepreview toont routebeschrijving en hoogteprofiel; echte geografische routes tonen een kaart als externe kaarttoegang is toegestaan.
- **FR-03** De gebruiker kan voor de rit handmatig vermogen instellen tussen 0 en 600 W in stappen van 5 W.
- **FR-03a** Handmatig vermogen start op 0 W; echte trainerdata vervangt dit zodra de sensorwaarden binnenkomen.
- **FR-03b** De gebruiker kan de rijpositie kiezen: links, midden of rechts. De keuze geldt voor launcher en instellingen, blijft lokaal bewaard en kan tijdens de rit worden gewijzigd.
- **FR-04** De gebruiker kan de trainerhellingfactor in stappen wijzigen; 0% betekent vlak en standaard is 50%.
- **FR-05** Weer, optionele devices en wind kunnen voor start worden gekozen.
- **FR-05a** Wind staat standaard uit. De gebruiker kan Beaufort 1–7 instellen en headwind, tailwind, crosswind van links/rechts of willekeurige richting kiezen. Willekeurige richting wisselt tijdens de rit.

### Live Route Lab

- **FR-06** Live-profielen bevatten vlakke, rollende, korte klim, steile muur, 3/5/7/9%-klim en bijpassende afdaling (exacte opties staan in de selectielijst van `index.html`).
- **FR-07** Een profielwijziging tijdens de rit past de weg, hoogteveld en omliggende tint/fog aan zonder paginareload.
- **FR-08** De preview toont het berekende routeprofiel, stijging en afstand van 3,0 km.

### GPX-routecreator

- **FR-09** De gebruiker kan `.gpx` importeren. De parser leest trackpunten met latitude, longitude en elevation; ontbrekende hoogte wordt als nul behandeld.
- **FR-10** De route vereist minstens twee geldige trackpunten. Hoogtes worden mediaan-gefilterd en op afstand gladgestreken voor het gereden profiel.
- **FR-11** De launcher toont afstand, beklimming, afdaling en aantal punten, en routekaart plus hoogtegrafiek wanneer externe kaartdiensten zijn toegestaan.
- **FR-12** De custom route wordt in browser-localStorage opgeslagen en beschikbaar als `?course=custom`.

### Rit en besturing

- **FR-13** De 3D-scène toont een route, landschap en wisselende atmosferische omstandigheden.
- **FR-14** Vermogen stuurt de snelheidssimulatie via helling, weerstand, luchtweerstand en remgedrag; de ritafstand telt ook door wanneer de weergave-route als lus terugloopt.
- **FR-15** Pijltjestoetsen verplaatsen de positie 250 m voor- of achteruit; 1–4 selecteren Golden, Overcast, Rain en Mist; H schakelt de schone weergave aan/uit.
- **FR-16** Optionele spraakbediening ondersteunt weer, skip/back, hide/show en trainerweerstandcommando's waar de browser die API aanbiedt.
- **FR-17** De clean mode verbergt de hoofd-HUD, controls, ritlog en credits. Een ingeschakelde metrics-zijbalk blijft zichtbaar.

### Trainers en sensoren

- **FR-18** De gebruiker kan via browserkeuze verbinden met trainer en hartslagsensor.
- **FR-19** Beschikbare trainerdata kan vermogen, cadans, snelheid, balans en energie bevatten; sensordata kan hartslag/RR-interval bevatten. Niet beschikbare velden blijven leeg.
- **FR-20** Als trainerweerstand via FTMS wordt ondersteund, stuurt de app de ingestelde fractie van de routehelling plus de langs-de-route-component van de wind.
- **FR-20a** Wind wijzigt de aerodynamische kracht in de lokale snelheidssimulatie. Bewegende windstrepen en een windlabel tonen kracht en richting tijdens een actieve rit. Dwarswind is visueel en beïnvloedt de trainerweerstand niet.
- **FR-21** Een trainerverbinding wordt waar browserrechten dat toestaan onthouden en opnieuw geprobeerd na wegvallen.
- **FR-22** Surface Lab ondersteunt FTMS-rolweerstandscoëfficiënt als generieke simulatie en optioneel een experimenteel Tacx NEO Road Feel-commando. Dit staat standaard uit en blijft browser- en apparaatgebonden.

### Metrics, instellingen en ritlog

- **FR-23** Metricsets zijn Basic, Advanced en Pro; vensters zijn 3, 5, 10, 30 en 60 seconden.
- **FR-24** Metrics kunnen power, gemiddelden/maxima, snelheid, cadans, hartslag, RMSSD, helling, afstand, tijd, work, geschatte calorieën, FTP, W/kg, NP, IF, TSS, VI, balans en FTP-schattingen omvatten, afhankelijk van instellingen en beschikbare brondata.
- **FR-25** FTP-, gewicht- en wielomtrekprofiel kunnen worden ingesteld. Sommige geavanceerde metrics zijn afgeleid en moeten als schattingen worden behandeld.
- **FR-26** Weer kan vast, eenmaal willekeurig of cyclisch/veranderlijk gekozen worden; geluid kan aan/uit.
- **FR-27** De optionele linkermetrics-zijbalk verbergt rijbediening behalve Settings.
- **FR-28** Ritlog bewaart maximaal 300 ritrecords lokaal; de UI toont totals en maximaal de laatste tien regels. Wissen vereist een bevestiging in de browser.

### Externe diensten en privacykeuze

- **FR-29** Externe kaartdiensten zijn optioneel. De gebruiker kan externe kaarten weigeren of toestaan; zonder toestemming wordt Leaflet niet geladen.
- **FR-30** De app heeft geen serveraccount of synchronisatie in deze bronversie. Trainer-id's, route en voorkeuren blijven lokaal. Kaartproviders ontvangen normale kaartverzoeken wanneer kaarten worden geladen.

## 5. Routes, URL en varianten

| URL-invoer | Huidige betekenis |
|---|---|
| `?course=leckhampton` | Leckhampton-loop. |
| `?course=custom` | Eerder geïmporteerde GPX-route. |
| `?course=surface-lab` | Leckhampton-weg met surface zones en experimentele Road Feel. |
| `?course=live` | Procedurele Live Route Lab. |
| `?course=` of weggelaten | Procedurele vallei/free ride. |
| `?hills=` | Eenmalige trainerhellingfactor voor deze page load; lokale instelling blijft apart. |
| `?theme=christmas` | Seizoensvisualisatie, behalve Leckhampton. |
| `?scenery=...` | Geautomatiseerde scenic-modus voor achtergronden. |

De toegestane/gedocumenteerde waarden voor `scenery` zijn niet als stabiele gebruikersinterface vastgelegd.

## 6. Niet-functionele kwaliteitsdoelen die ontbreken

De code specificeert geen formele targets voor laadtijd, minimale GPU, framerate, foutafhandeling, toegankelijkheidsconformiteit, save-capaciteit of ondersteunde browsermatrix. Deze punten moeten vóór een productieacceptatie worden ingevuld.

## 7. Open beslissingen

1. Is Leckhampton-data een feature of moet elke route via generieke course-data werken?
2. Is GPX-preview zonder externe map acceptabel (bijvoorbeeld een lokale kaartweergave) wanneer externe consent wordt geweigerd?
3. Hoe precies moeten trainerhelling, FTP-estimaties, calories en TSS overeenkomen met een formele sportstandaard?
4. Moeten routes en ritten exporteerbaar/importeerbaar zijn buiten browseropslag?
5. Welke browsers, apparaten en toegankelijkheidseisen gelden als ondersteund product?
