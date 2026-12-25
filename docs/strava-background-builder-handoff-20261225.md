# Vride — Strava-sync, ritdetails en analyses

Zelfstandige overdracht voor de bouwer. Dit document bundelt de gewenste werking, de huidige beperkingen, de benodigde gegevens en de redenen om ze te gebruiken. De opdracht is een eenvoudige ervaring voor de gebruiker met controleerbare berekeningen op eigen ritten.

## 1. Basis en samenwerking

- Repository `EdwinCycling/Vride`. Gebruik `origin/main` als enige gedeelde integratie- en testbasis. Deze overdracht hoort bij de analysecode met zichtbare versie `1.20261225.24`, codecommit `e5a99958857bccb7ead382b0c41b79cc6e6214cc`.
- Eddy werkt aan routes en terrein. De analyse-, training- en Strava-bouwer gebruikt dezelfde basis. Haal de actuele remote refs op, controleer actieve worktrees en wijzigingen en stem overlappende bestanden af. Gebruik tijdelijke werkbranches en integreer gecontroleerd in `main`.
- De eerdere `feature/intervals-insights-20261225` was de aanleverbranch voor deze code. De gecontroleerde vorige `main` was `02fae91dfba96c382874815c02ac319ffad7e7dd` met Netlify `1.20261225.23`. Controleer de huidige GitHub- en Netlify-versies na integratie.
- Volg `AGENTS.md`. Verhoog bij een afgeronde gebruikerswijziging eenmaal de versie met `node tools/bump-version.cjs`. Controleer de service-worker-cache en de zichtbare versie.

## 2. Gewenste gebruikerservaring

Na koppelen en inschakelen van Strava-sync hoeft de gebruiker geen bestanden, GPX of losse ritdetails te importeren. Controleer bij het aanmelden en opstarten op nieuwe ritten. Verwerk toegestane ontbrekende gegevens waar nodig en houd bestaande ritten, wijzigingen en verwijderingen correct bij. Gebruik één gedeelde ritdetailpagina voor vRide- en Strava-ritten, met beschikbare profielen, records en verdiepingen.

De Strava-tegel toont tijdens verwerking de fase, het aantal verwerkte ritten, het resterende aantal als dat bekend is, een eventuele wachttijd en een eindstatus. Maak duidelijk onderscheid tussen indexeren, details ophalen en berekenen. Geef een foutmelding met een bruikbare vervolgstap als iets stopt. Toon geen fictief totaal en markeer ontbrekende gegevens als onbekend.

Laat toegestane verwerking doorgaan als de gebruiker binnen de open app naar een andere pagina gaat. Beschrijf eerlijk wat gebeurt bij uitloggen, herladen en sluiten. Als verwerking na sluiten nodig blijkt, onderzoek dan een bevoegde servertaak met eigenaarschap, hervatbare checkpoints en limieten. De huidige browsertaken blijven dan niet vanzelf draaien.

## 3. Wat er al is

| Onderdeel | Huidige werking en grens |
|---|---|
| Ritindex | Bij opstarten één incrementele controle als sync aanstaat en het eigen account gereed is. Nieuwe samenvattingen worden opgeslagen. Bestaande ritten worden niet zomaar overschreven; wijzigingen kunnen ter controle worden gemarkeerd. Handmatige jaar- en volledige scans bestaan. |
| Periodieke controle | Een timer van 15 minuten hangt nu aan de afzonderlijke kaarttoestemming en een open app. Ontkoppel de reguliere sync hiervan. |
| Ritdetails | De gekozen eigen rit kan met aparte detailtoestemming beschikbare meetreeksen opvragen. De trainingweergave kan onder aanvullende voorwaarden automatisch laden. Veel uitgebreide resultaten bestaan alleen in het geheugen. |
| Analysebatch | Een aparte taak verwerkt na bevestiging maximaal 25 ritten per batch. De taak kan doorlopen buiten het analysevenster zolang de app open blijft. Resultaten zijn sessiegebonden. |
| Plaatsen en weer | Voor een gekozen eigen buitenrit worden beschikbare start-, midden- en eindpunten gebruikt. Plaatslabels en weer worden waar mogelijk lokaal bepaald. Een station kan ontbreken. |
| Tegel | Toont syncstatus en nieuwe ritten. Een doorlopende gedetailleerde voortgang voor alle detailfasen ontbreekt. |

Controleer deze beschrijving tegen de actuele code. Een opgeslagen samenvatting bevat geen volledige meetreeks. Bestaande originele vRide- of eigen geïmporteerde bestanden kunnen een andere herkomst en andere rechten hebben.

## 4. Welke gegevens zijn nodig en waarom

Gebruik de kleinste gegevensset die de concrete functie nodig heeft. Leg herkomst, eenheid, geldigheid en dekking vast. Vraag gevoelige gegevens alleen op als de functie en toestemming dit rechtvaardigen.

| Gegevens | Waarom en waar gebruikt | Als ze ontbreken |
|---|---|---|
| Eigen Strava-activiteit-ID en eigenaar | Koppeling aan het juiste account, deduplicatie met bestaande export, wijzigingen en verwijderingen. Bewaar lange ID's als exacte decimale tekst. | Niet importeren als de identiteit niet betrouwbaar vaststaat. |
| Sporttype, trainer-indicatie, naam, starttijd en tijdzone | Indeling buiten, indoor en vRide; zoekfunctie, kalender, jaren, maand- en weekfilters en ritlinks. Gebruik een expliciete kalenderzone. | Onbekende indeling niet raden. Houd UTC en lokale kalenderdatum uit elkaar. |
| Afstand, beweegtijd, verstreken tijd, stijging | Totalen, ritrecords, Eddington, SKC, prognoses en tempovergelijkingen. Verstreken tijd is nodig voor stilstand en vergelijkingen met beweegtijd. | Laat ontbrekende waarden leeg. Tel ze niet als nul. |
| Gemiddelde en maximale snelheid, cadans en hartslag | Ritoverzichten, filters, sensorverdelingen en vergelijking van gemeten ritten. | Toon dekking. Een gemiddelde levert geen tijd-in-zone op. |
| Gemiddeld, maximaal en gewogen vermogen plus `device_watts` | Vermogensoverzicht, belasting en records. Maak onderscheid tussen bevestigde sensormeting, schatting en onbekend. | Gebruik geschat vermogen niet als gemeten record. Zonder relevante FTP geen FTP-afhankelijke score. |
| Arbeid, calorieën en eventuele Strava-belastingsscore | Ritdetail, werk per uur en vergelijking van beschikbare belastingsscores. Verschillende scoremethoden hebben verschillende schalen. | Bereken alleen afgeleiden met voldoende invoer en vermeld de methode. Geen calorieën afleiden alsof ze gemeten zijn. |
| Tijd-, afstands- en hoogtereeksen | Ritprofiel, snelste aaneengesloten deelafstanden, klimmen en helling. Tijd koppelt de meetpunten en maakt onderbrekingen zichtbaar. | Een totaalcijfer is onvoldoende voor een segmentrecord. Geen intervallen over gaten heen. |
| Hartslag-, vermogens-, snelheid- en cadansreeksen | Tijd in zones, vermogensduurcurve, diepgaande ritvergelijking en tijdgewogen waarden binnen klimmen. | Laat een ontbrekend kanaal onbekend. Zonder bruikbare reeks geen tijd-in-zone of best gemeten interval. |
| GPS en tijdgebonden locaties | Kaart, Indiana Jones, bezochte tegels en plaats- en weerselectie bij start, midden en einde. | Geen GPS voor een indoorrit of een door privacy afgeschermde route verzinnen. Een polyline is vereenvoudigd en geen volledige meetreeks. |
| Materiaal-ID en eventueel naam en apparaat | Materiaaloverzicht, afstand per fiets en herkomst van metingen. | Gebruik een onbekende materiaalcategorie als naam of koppeling ontbreekt. |
| PR-aantal, onderscheidingen, kudos en groepsgrootte | Beschikbare aanvullende ritvelden en ranglijsten zoals Max en Indiana Jones. Groepsgrootte is nodig voor de gekozen puntenregel. | Niet nul invullen als de API geen waarde geeft. Geen groepsgrootte uit namen afleiden. |
| Persoonlijke FTP met ingangsdatum, ingestelde hartslagzones en eventueel historisch gewicht | Trainingsbelasting, zones, W/kg en persoonlijke analyses. Dit zijn afzonderlijke vRide-instellingen wanneer ze niet betrouwbaar uit Strava komen. | Gebruik de instelling die op de ritdatum gold. Geen huidig gewicht toepassen op alle historische ritten. |

## 5. Strava-aanvragen en grenzen

- Gebruik de geauthenticeerde eigenaar en diens verleende scopes. De huidige synchronisatie controleert `activity:read_all`. Vraag geen schrijfrechten voor uitsluitend lezen. Behoud apart bestaande rechten voor uploadfuncties waar die nodig zijn.
- De activiteitenlijst via `GET /athlete/activities` levert samenvattingen en paginering. Gebruik tijdvensters en checkpoints voor nieuwe ritten. Controleer hoe wijzigingen en verwijderingen worden gesignaleerd. Een recente scan vindt niet vanzelf alle historische wijzigingen.
- `GET /activities/{id}` kan aanvullende details geven, bijvoorbeeld materiaal, calorieën en beschikbare prestaties. Gebruik de detailaanvraag alleen als de functie die velden nodig heeft. Een veld kan ontbreken door het sporttype, privacy of de beschikbare brondata.
- `GET /activities/{id}/streams` biedt onder meer tijd, afstand, hoogte, snelheid, hartslag, cadans en vermogen waar beschikbaar. Vraag alleen de benodigde kanalen op. Locaties vragen extra zorg en toestemming. Controleer identiteit, tijdsvolgorde, dekking en overeenstemming met de geselecteerde rit.
- Zones en materiaal kunnen afhankelijk van de verleende rechten via de daarvoor bedoelde Strava-endpoints beschikbaar zijn. Controleer de actuele API-referentie. Een actuele zone-instelling bewijst geen historische zonegrenzen.
- Lees de werkelijk teruggegeven limietheaders. Respecteer zowel de korte als dagelijkse limiet en `429`. Vermijd dubbele verzoeken, leg een hervatbaar checkpoint vast waar toegestaan en plan een toegestane hervatting na het aangegeven venster. Een ontbrekend veld veroorzaakt geen eindeloze herhaling.
- Beheer OAuth-tokens uitsluitend aan de serverkant. Houd refresh, intrekken, uitloggen en accountwissel veilig. Log geen tokens, volledige GPS, ruwe responses of persoonlijke ritinhoud.

## 6. Analyses en berekeningen

| Scherm of functie | Benodigde invoer en controle |
|---|---|
| Dashboard, totalen, kalender en voortgang | Samenvattingen per geselecteerde periode en rittype. Vergelijk gelijke kalenderdelen en toon gedeeltelijke perioden en meetdekking. |
| Ritdetail en profielen | Tijd en beschikbare sensorkanalen van dezelfde rit. Deel dezelfde renderer met vRide. Toon een duidelijke melding als er alleen een samenvatting is. |
| Top 10, Max en Speedy 100 | Gemeten waarden per rit en expliciete sortering. Speedy 100 gebruikt gemiddelde snelheid van buitenritten. Laat lege velden buiten de ranglijst en maak de dekking zichtbaar. |
| Vermogensduurcurve en beste prestaties | Aaneengesloten meetpunten voor de vereiste duur of afstand. Controleer onderbrekingen, tijdseenheden en gemeten vermogen. Een gemiddelde per rit bewijst geen piek over een interval. |
| Klimrecords | Tijd, afstand en hoogte, waar mogelijk snelheid, hartslag en vermogen. Gebruik dezelfde segmentregels voor alle bronnen. Markeer beschikbare sensortijd per klim. Herkenning van dezelfde heuvel over meerdere ritten vraagt aanvullende methode. |
| SKC | Beweegtijd en verstreken tijd van buitenritten. Gebruik de vastgelegde scoregrenzen en toon waarom een rit wel of geen score krijgt. |
| Indiana Jones | Betrouwbare eigen GPS-geometrie, ritdatum en waar nodig groepsgrootte. Tel een rastervak per rit eenmaal, verwerk chronologisch en toon regels en dekking. Een vereenvoudigde polyline is geen originele GPS-reeks. |
| Trainingstrends | Belasting per dag, gekozen methode en zo nodig FTP op de ritdatum. Leg de gebruikte korte en lange gemiddelden, ontbrekende dagen en onzekerheid uit. Classificeer alleen met voldoende historie. |
| Wekelijkse belasting en zones | Belastingsscores per rit en een vergelijkbare historische periode. Tijd in zones vereist tijdgebonden sensorwaarden en bekende grenzen. Markeer schattingen en ongedekte tijd. |
| Eddington, SKC en jaarprognose | Eddington gebruikt een expliciete definitie per rit of dag; SKC vraagt geldige tijden; jaarprognose is een schatting met gekozen referentieperiode. |
| Geografie en ritweer | Locaties en tijdstippen, openbare plaatsgrenzen en weerstations of modelgegevens. Toon station, afstand, meettijd en bronsoort. Een weerstation is geen fietssensor. Markeer modelwaarden als schattingen. |

Houd filters bovenaan gedeeld waar dat logisch is. Een periodewijziging mag de gekozen rittypefilters niet ongemerkt resetten. Geef tabellen sorteerbare kolommen, duidelijke eenheden, leesbare grafiekassen en bruikbare lege toestanden. Voorkom dubbele panelen. Controleer mobiele en brede schermen.

## 7. Geo, weer en afgeleide kolommen

- Geocodeer waar mogelijk lokaal met de bestaande openbare plaatscatalogi. Plaats, gemeente, regio en land zijn verschillende niveaus. Geef een benadering of onbekende waarde expliciet aan. Bewaar locatiegegevens alleen wanneer toegestaan.
- Koppel een weerwaarneming aan het dichtstbijzijnde passende tijdstip en station bij start, midden of einde. Een middenpunt moet een werkelijk tijdgebonden punt zijn. Gebruik de dekking en afstand van KNMI, DWD en eventueel NOAA. ERA5 is een modelbron.
- Bewaar voor berekeningen de eenheden en herkomst. Relevante velden zijn temperatuur, windrichting, windsnelheid, neerslag met meetperiode, station-ID, meettijd en afstand. Windstoten, luchtdruk, zonminuten en weercode blijven leeg als de bron ze niet levert.
- Bereken Beaufort en gevoelstemperatuur met de geldige invoer en voorwaarden. De OrangeStats-afronding kan afwijken van de standaardformule. Houd de methoden herkenbaar gescheiden. Tel drie stationswaarnemingen niet op als totale ritneerslag.
- De bestaande OrangeStats-vergelijking staat in `docs/orangestats-vride-audit.md`. Die vergelijking was een momentopname. Controleer verschillen in ID's en velden opnieuw voordat je conclusies trekt. Historische gewicht- en configuratiewaarden, onderhoud en persoonlijke GEF-regels vragen afzonderlijke gegevens.

## 8. Opslag, toestemming en voorwaarden

Controleer de actuele Strava API Agreement en API Policy voordat je bestaande of nieuwe verwerking vrijgeeft. De op 25 december 2026 geraadpleegde policy noemt onder meer beperkingen op analytics en afgeleide gegevens, bulkextractie, permanente indexen, geografische informatie en caching. Beoordeel ook het huidige archief en de bestaande analyses. Een opt-in van de gebruiker alleen maakt verboden verwerking niet toegestaan.

De policy beschrijft een beperkte cache tot maximaal zeven dagen en vereist dat verwijderingen van Strava binnen 48 uur worden verwerkt. Dit is geen algemene toestemming om een permanent ritarchief of afgeleide index op te bouwen. Onderzoek welke afzonderlijke toestemming of andere rechtmatige gegevensbron voor de gewenste functies nodig is. Leg de uitkomst en eventuele blokkade vast. Zet geen verboden verwerking aan om een teller of grafiek te vullen.

Maak toestemming en intrekken begrijpelijk. Respecteer privacyinstellingen, verwijderverzoeken en accountisolatie. Stuur locaties of andere Strava-gegevens niet zonder geldige grondslag naar externe geocoders of weerproviders. Gebruik waar passend lokaal beschikbare openbare gegevens. Controleer vereiste attributie voor openbare databronnen en Strava. UI-hulpteksten hoeven geen overbodige bronlijst te bevatten.

## 9. Code en uitvoering

- `assets/strava-sync.mjs`, `netlify/functions/strava/sync.mjs` en de tegel in `ride.html` verzorgen de index en voortgang.
- `assets/strava-map-feed.mjs` koppelt de huidige periodieke controle aan de kaartfunctie.
- `assets/strava-stream-analysis-manager.mjs`, `assets/strava-stream-analysis.mjs` en `assets/strava-live-details.mjs` verzorgen sessiegebonden meetreeksanalyse.
- `assets/training-insights-details.mjs`, `assets/training-insights-model.mjs` en `assets/training-insights-ui.mjs` verzorgen trainingsgegevens en weergave.
- `netlify/functions/strava/core.mjs`, `detail-consent.mjs` en `location-streams.mjs` bewaken toegang en aanvullende locaties. Bekijk ook `selected-metadata.mjs` en `assets/strava-enrichment-columns.mjs`.
- `version.js` is de bron voor de zichtbare versie. Gebruik de publieke build-allowlist in `tools/build-netlify.cjs`. Publiceer geen `.vride-local`, fixtures, credentials of privégegevens.

## 10. Acceptatie en overdracht

1. Test opstarten met sync aan en uit, nieuw en bestaand account, gewijzigde en verwijderde ritten, ontbrekende sensoren, dubbele ID's en lange ID's.
2. Test limieten, pauze en hervatting, netwerkuitval, verlopen toegang, uitloggen en accountwissel. Controleer dat de tegel geen voortgang van een ander account toont.
3. Test gekozen ritdetails, meerdere perioden en filters, binnen- en buitenritten, onvolledige GPS en lege meetreeksen. Controleer berekeningen met synthetische testgegevens en vergelijk bekende uitkomsten.
4. Controleer dat toegestane verwerking buiten de analysepagina doorgaat en dat pauzes en einde zichtbaar zijn. Test ook het sluiten en heropenen van de app volgens de gekozen architectuur.
5. Voer relevante tests, typecheck en de Netlify-build uit. Controleer de publieke build op uitgesloten bestanden. Vermeld apart welke controles met een echt Strava-account of op productie nog openstaan.
6. Volg de versie-instructies, controleer de diff en push de eigen branch. Deel branch, commit, versie, tests, beperkingen en de integratie-instructies met de andere bouwer. Controleer na geautoriseerde integratie de Netlify-build en de gepubliceerde versie.

## Technische naslag

- Strava API-referentie https://developers.strava.com/docs/reference/
- Limieten https://developers.strava.com/docs/rate-limits/
- Voorwaarden https://www.strava.com/legal/api_policy
- Projectcontext `docs/strava-detail-enrichment.md`, `docs/orangestats-vride-audit.md` en `docs/reverse-geo-background.md`
