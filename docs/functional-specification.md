# Vride — functionele specificatie

## Doel, versie en bewijsgrens

Deze specificatie legt het waarneembare productgedrag vast dat in de huidige bronbestanden is gevonden. Zij is op 2 december 2026 gecontroleerd tegen de broncode in de werkmap. Dit is geen functionele acceptatietest: een aanwezige codeflow bewijst niet dat iedere browser, trainer, accountconfiguratie of productie-instelling end-to-end werkt.

De hoofdpagina, ride-studio en accountpagina zijn de actuele gedragsbronnen. Historische evaluaties en QA-rapporten staan apart in de [documentatie-index](README.md). De gebruiker kan de volledige bedieningsstappen vinden in de [gebruikershandleiding](user-guide.md).

## Gebruikers en rechten

| Rol | Gedrag |
|---|---|
| Anonieme bezoeker | Kan de openbare startpagina en bronrepository bekijken. Voor de openbare ritstudio meldt de bezoeker aan met Google. |
| Aangemelde rijder | Kan de ritstudio gebruiken, een Bluetooth-trainer verbinden, persoonlijke instellingen en ritdata gebruiken, en optionele accountfuncties instellen. |
| Companion | Een aangemelde telefoon die via een eenmalige QR-claim gekoppeld is aan één desktoprit. De companion krijgt alleen toegestane actuele waarden en commando's. |
| Bijdrager | Kan in een fork of branch wijzigingen voorstellen via een pull request. Samenvoegen naar main blijft aan repositorybeheerders. |

De Google-authenticatie en Firebase-instellingen moeten de betreffende origin toestaan. De browser/accountstart kan bij ontbreken van een geldige sessie terugsturen naar de openbare startpagina.

## Functionele requirements

### FR-01 — Product- en route-ingang

- De startpagina beschrijft de gratis browserervaring, bevat de installatie-/feature-informatie, verwijst naar de ritstudio en accountpagina, en biedt Google-aanmelding.
- De ritstudio toont de gebruikersversie naast de routekeuze. Deze komt uit **version.js**.
- De gebruiker kan routekaart en hoogteprofiel openen voordat een rit start.
- De ingebouwde routes zijn Alpine Valley, World Map, Time Trials, Leckhampton, NEO Surface Lab, Terrain Profile Route, 1 km Athletics Track en een geïmporteerde GPX-route.
- World Map-catalogus en tijdritcatalogus staan in **assets/world-circuits.js** en **assets/world-time-trials.js**; de gebruikershandleiding beschrijft de bediening.

### FR-02 — Trainer, sensoren en start

- Een compatibele Bluetooth-smarttrainer is noodzakelijk voor een rit. De huidige productie-UI start geen rit met handmatige vermogensinvoer als vervanging voor een trainer.
- Een browser met Web Bluetooth en een secure context (HTTPS of localhost) is vereist om een trainer te koppelen.
- FTMS-telemetrie kan vermogen, cadans en snelheid aanleveren. Wheel circumference wordt gebruikt wanneer een apparaat snelheid uit wielomwentelingen meldt.
- Trainerweerstand/gradiëntcontrole is afhankelijk van de trainer en ondersteunde FTMS-control-point-functies.
- Automatische herverbinding onthoudt de laatst gebruikte trainer en gebruikt reeds verleende browsermachtigingen. Beschikbaarheid na een paginaherlading is browserafhankelijk; wanneer het browserprofiel eerdere apparaten niet kan opvragen, kan opnieuw koppelen nodig zijn.
- Een Bluetooth-hartslagsensor is optioneel. Ontbrekende metingen worden niet als gemeten waarde weergegeven.
- Met de startdrempeloptie begint de opname na twee seconden boven de ingestelde vermogensgrens. De gebruiker kan tijdens het wachten handmatig op **Start now** drukken. Zonder die optie begint de opname direct na Start.
- De instelling voor automatisch verbinden geldt alleen zolang de ritpagina actief is en kan door tab-/browserstatus worden beperkt.
- Tacx NEO Road Feel is experimenteel, opt-in en apparaatgebonden.

### FR-03 — Routegedrag

- Alpine Valley rendert een virtuele route en terrein in 3D.
- Leckhampton gebruikt een vaste virtuele route met terrein-/hoogtebrondata.
- NEO Surface Lab toont een route-/ondergrondtestomgeving; Road Feel blijft een afzonderlijke experimentele optie.
- Terrain Profile Route genereert een nieuwe virtuele lus van 3 km uit het gekozen vlakke, glooiende, klim- of daalprofiel. Het is geen geografische GPX-route.
- De 1 km Athletics Track is een ovaal met nulhelling, zeven banen en een rondetimer voor huidige, vorige en beste ronde.
- World Map is een verbonden routegraaf van wegen, trails, virtuele klimmen, kustdelen, Sahara, baan en GPX-regio’s.
- Vrije World Map-ritten kiezen een startpunt en richting en kunnen op beschikbare kruisingen een routevertakking selecteren. Vooraf samengestelde circuits en tijdritten volgen hun geplande segmenten.
- Het omkeerpunt is beschikbaar bij vrije World Map-navigatie; geplande circuits/tijdritten verbergen de vrije omkeeractie.
- GPX-routes worden als eigen route geladen. De route volgt de GPS-punten; hoogtes worden op gekozen afstand gesmoothd.
- De externe route-/kaarttegels zijn optioneel. Bij weigeren blijven lokale profielgegevens beschikbaar; externe kaartachtergronden kunnen ontbreken.

### FR-04 — World Map-browser, vergelijken en wedstrijd

- De routebrowser ondersteunt zoeken op routenaam/gebied en categorieën.
- Kaarten kunnen afstand, hoogtewinst, oppervlaktecategorie en voor Grand Tours een moeilijkheidsscore tonen.
- De Grand Tour filter biedt 1–2, 2,5–3,5, 4–4,5 en 5 sterren.
- Vergelijken filtert op routegroep, afstand, klimwerk, ondergrond en, voor Grand Tours, sterwaardering.
- Maximaal drie routes worden tegelijk als vergelijkingsprofielen geselecteerd. Selecteren voor vergelijking verandert de hoofdroute niet; **Make primary route** wijzigt de primaire keuze.
- De vrije routeconfiguratie bewaart startpunt, richting, route en racevoorkeur in browser-/accountdata.
- Wedstrijdmodus werkt alleen op geschikte gesloten wegcircuits; trails en zand sluiten wedstrijdmodus uit.
- Een race toont een virtueel deelnemersveld, korte inrijperiode, slipstreamgedrag en uitslag. De sterkte van het veld wordt ten opzichte van de FTP van de gebruiker gekozen en is geen target voor de trainer.
- Instelbaar peloton: 5–30 rijders inclusief gebruiker, voorspelbaarheid, typeverdeling (gemengd/klimmer/sprinter/rouleur/puncheur), slipstreamsterkte en aanvalintensiteit. De waarden worden lokaal/accountgebonden bewaard en gelden vanaf de volgende race.

### FR-05 — Tijdritten

- Er zijn veertien vooraf ingestelde World Map-tijdritten: Coast Sprint; Coastline Tempo; Crosswind Coast; Leuven · City & Short Climbs; Flanders Classic; Pienza Hills; Borderlands Epic; Greenfell Summit; Stelvio Pass; Coast to Stelvio; Flanders to Borderlands; Coast to Stelvio · Greenfell; Coast to Stelvio · Valley Finish; Flanders, Borderlands & Pienza.
- Een tijdrit heeft start en finish, geen rondes. De UI kan afstand, stijging, ondergrond, profiel en persoonlijke beste tijd tonen.
- Een persoonlijke route kan een afstand van 5–120 km en een klimdoel van 0–4.000 meter vragen. De afstand is exact; klimwerk wordt zo dicht mogelijk benaderd op basis van verbonden kaartsegmenten.
- Tijdens de tijdrit worden tijd, voortgang, afstand/restafstand, snelheid, vermogen, cadans, hartslag, helling, hoogte, stijging, kilometer-splits en finishtijdschatting getoond waar data beschikbaar is.
- Finishstatus, finishduur en splits worden aan de rit gekoppeld. Een persoonlijke beste tijd wordt pas geregistreerd bij finish én opslaan.

### FR-06 — Rithud en instellingen

- De rijder kan pauzeren/hervatten en beëindigen met een bevestiging.
- Beëindigen biedt bewaren of weggooien. Weggooien opent een tijdelijke analyse maar voegt de rit niet aan geschiedenis toe en start geen automatische export/Strava-upload.
- Vier cameraposities: POV/stuur, achteruitkijk, hoge volgcamera en helikopteraanzicht.
- **Hide info** en de H-toets verbergen/tonen de meeste informatie-overlay; het ingestelde stuurdisplay blijft apart beschikbaar.
- Instellingen zijn gegroepeerd in Devices & Strava, Athlete profile, Clothing, Ride setup, Pacers, Peloton, Metrics en Activity export.
- Taal: Engels, Nederlands of Duits. Taalvoorkeur wordt per gebruiker bewaard.
- Schermdetailniveau Basic/Advanced/Pro bepaalt welke metrics kunnen worden gekozen. Graphics detail regelt de balans tussen renderdetail en FPS.
- De gebruiker kiest zichtbare metrics, opties per metric (live/max/gemiddelde) en rolling averages (5 s, 20 s, 1, 5 of 10 min).
- Het stuurdisplay toont één tot vier metrics, onafhankelijk van de rest van de verborgen hud.
- Het athlete-profiel bevat optioneel voornaam/geboortejaar, FTP (standaard 220 W), gewicht (75 kg), wielomtrek (2.100 mm), maximumhartslag en zonegrenzen. Deze beginwaarden worden vervangen door eerder opgeslagen voorkeuren.
- De maximumhartslag kan als ruwe 220 − leeftijd-schatting worden gezet. De gebruiker kan die en de HR-zones daarna aanpassen. Power-zonegrenzen volgen standaard FTP-percentages; handmatig gewijzigde wattgrenzen kunnen worden aangepast.
- De kledingkiezer biedt de in **ride.html** gedefinieerde teamkits. Andere rijders kunnen de gekozen kit zien in netwerkweergaven.
- Gradient realism 0–100% regelt de trainerhelling; bij 100% wordt de klim volledig toegepast en de afdaling op halve schaal.
- Wind is optioneel, schaal Beaufort 0–7, met kompasrichting of random. Canyonwind is vast.
- Weer: Golden, Overcast, Rain, Mist, Starry, Random once en cyclisch veranderende toestand.
- Geluid staat standaard uit. Als ingeschakeld, worden browseraudio-effecten voor wind, banden en regen gebruikt.
- Spraakbediening vereist browser SpeechRecognition en microfoontoestemming; ondersteunde opdrachten wijzigen weer of verbergen/tonen informatie.
- Gebruikersvoorkeuren zijn via Reset preferences te herstellen.

### FR-07 — Metrics en analyse

Beschikbare metrics omvatten:

| Groep | Voorbeelden |
|---|---|
| Vermogen | Live, gemiddelde, maximum, beste 5 s/20 s/1 min/5 min/20 min, FTP-verhouding, W/kg, NP, IF, TSS, VI, apparaatenergie. |
| Snelheid, cadans en hartslag | Live, gemiddelde, maximum; voor de vier hoofdmetrics ook rolling average over 5 s/20 s/1/5/10 min. |
| Afstand en tijd | Afstand, starttijd, verstreken tijd, pauzetijd, lopende/vorige/afgeronde kilometer-split. |
| Terrein | Helling, gemiddelde helling, actuele/maximale hoogte, stijging/daling totaal en per kilometer. |
| Training en systeem | Vermogens-/hartslagzoneverdeling, RMSSD/HRV, arbeid, geschatte calorieën en FPS. |

De gevoeligheid/smoothing van afgeleide vermogensmetrics is instelbaar op 3/5/10/30/60 samples. Rolling averages hebben daarnaast hun eigen perioden. Analyse gebruikt beschikbare rit-/sensorinformatie en kan voor onbeschikbare sensoren lege waarden tonen. NP, IF, TSS, FTP-schattingen, HRV en calorieën zijn berekende/geschatte uitkomsten, geen onafhankelijk gemeten waarden.

Een bewaarde rit toont grafieken van vermogen, snelheid en hartslag plus samenvattende waarden. Routeafhankelijke aanvullingen zijn tijdritfinish/splits, raceresultaat, baanronden en geregistreerde klimresultaten.

### FR-08 — GPX import, bibliotheek en export

- Import accepteert bestanden met .gpx-extensie of GPX MIME-type, tot 15 MB.
- Het XML-document moet valide zijn, minstens twee trackpunten bevatten en geldige latitude-/longitudewaarden hebben.
- De import gebruikt de eerste tracknaam of bestandsnaam en leest de trackpunten uit het GPX-document. Zij toont route-/hoogtesamenvatting en laat een smoothingafstand van 5–120 m instellen.
- Wanneer start en einde maximaal 50 m uit elkaar liggen, kan de gebruiker de route als lus instellen.
- De lokale bibliotheek accepteert maximaal 12 routes; een identieke route wordt vervangen in plaats van dubbel opgeslagen. De route kan worden geselecteerd of verwijderd.
- Een rit bewaart tot 100 activiteiten in de activiteitenlijst. Er wordt per activiteit een begrensde set tijd-/afstand-/sensorstalen opgeslagen; legacy activiteiten kunnen alleen afstand/duur bevatten.
- TCX-export bevat activiteitstijd en samples met tijd, afstand, vermogen, cadans en hartslag.
- GPX-export wordt alleen aangeboden voor een rit op een GPS-gebaseerde geïmporteerde route; de virtuele voortgang wordt aan de GPS-trackpunten gekoppeld.
- Bestanden worden gedownload via de browser of, indien ondersteund en bevoegd, naar een gekozen map geschreven.
- Automatische export geldt na een opgeslagen rit: TCX voor alle ritten en GPX voor een geïmporteerde route. Onopgeslagen ritten worden niet automatisch geëxporteerd.

### FR-09 — Account, local/cloud sync en import

- Google is de authenticatiemethode in de accountpagina en bootstrap.
- Persoonlijke instellingen, World Map-startkeuze, GPX-bibliotheek, actieve GPX-selectie, ritgeschiedenis, exportvoorkeuren, gradientvoorkeur en live-sharingkeuze zijn cloudsync-items per Firebase UID.
- Taal wordt als gebruikersprofielvoorkeur gesynchroniseerd.
- Een browser-cache wordt apart per account gehouden. Browserapparaatmachtigingen, trainer-/HR-apparaatidentiteit, lopende rit en de gekozen exportmapmachtiging zijn lokaal.
- Bij starten vult de cloud lege lokale waarden aan. Als beide versies bestaan en uiteenlopen, markeert Vride een conflict; de gebruiker kiest lokale of cloudversie of sluit zonder te syncen.
- Accountpagina-import kopieert expliciet selecteerbare oudere browserdata of een lokale accountcache. Een bestaand clouditem blijft behouden en wordt overgeslagen. Import tussen twee accountcaches vereist bevestiging dat de gebruiker beide accounts beheert.
- Cloudupdates gebruiken revision checks zodat een update op een ander apparaat als conflict kan worden herkend.
- Een Google-sessie kan na maximaal 14 dagen vernieuwde aanmelding vereisen.

### FR-10 — Live rijders

- De Live riders-widget laat de rijder aanwezigheid bekijken en delen aan/uit zetten.
- Delen publiceert alleen tijdens een actieve rit op ondersteunde ingebouwde routes/World Map-segmenten een virtuele voortgangspositie. De echte GPS-locatie wordt niet gepubliceerd.
- De rijder kan apart kiezen om voornaam en afgerond vermogen te delen. Zonder deze extra optie blijft de weergave anoniem en wordt vermogen weggelaten.
- Alleen actieve andere rijders worden getoond; bij een lege lijst kan er eenvoudig niemand anders rijden/delen.
- Geïmporteerde GPX- en random Terrain Profile-routes hebben geen gedeelde vergelijkbare routepositie.
- Deze functie gebruikt Firebase Realtime Database en accounttoestemming; verbindingsuitval kan de lijst uitschakelen zonder de rit te stoppen.

### FR-11 — Companioncontroller

- De desktop genereert een pairing sessie en QR-code. De eenmalige QR-claim verloopt na 90 seconden; de sessie vervalt na zes uur of bij intrekking.
- Eén telefoon kan per sessie gekoppeld worden. Realtime Database wordt voor snapshots, toegestane commando’s, status en intrekking gebruikt; de ritgeschiedenis blijft buiten de RTDB.
- Telefoon toont route, ritduur, snelheid, vermogen, hartslag, cadans en afstand en, waar van toepassing, aangekondigde routevertakkingen.
- De telefoon mag start, pauze, hervat, bevestigd beëindigen met save-keuze en alleen een nu aangeboden routevertakking sturen.
- Oude of dubbel gebruikte commando’s worden verworpen. Stale/disconnected snapshots schakelen bediening uit. De telefoon heeft geen Bluetooth- of route-enginebevoegdheid.
- Een verbroken verbinding of afgesloten telefoon beëindigt de desktoprit niet.
- Wake Lock wordt alleen na een gebruikersactie aangevraagd en heeft geen invloed op de rit als het niet ondersteund is.

### FR-12 — Strava

- Strava-auth en upload verlopen via Netlify Functions. De browser gebruikt een Firebase ID-token en ontvangt geen OAuth-access- of refresh-token.
- Een bewaarde rit kan handmatig als TCX worden geüpload. Optioneel uploadt de app automatisch na het bewaren.
- Uploadstatus kan worden nagevraagd terwijl Strava de activiteit verwerkt.
- Vereist een ingerichte Strava-app, Netlify runtimevariabelen, Firebase service account, juiste app origin/callback en gepubliceerde passende Firestore-/RTDB-regels.
- De Strava API-route, scope en runtimeconfiguratie staan in [de Functions-handleiding](../netlify/functions/README.md).

### FR-13 — App-pagina’s, PWA en externe netwerkfuncties

- / is de marketing-/startpagina, /ride.html de routekiezer en ritapp, /account.html de Google-/accountpagina en /remote leidt naar de telefooncontroller.
- De PWA service worker cachet een deel van de statische shell en assets. Live account, Bluetooth, kaarttegels, Strava en een volledige offline-rit zijn niet gegarandeerd door de cache.
- Externe routekaarten vereisen aparte toestemming. Externe netwerkverzoeken kunnen providergegevens zoals IP-adres bevatten.
- De huidige appcopy meldt geen analytics- of advertentiecookies. Dit is geen onafhankelijke netwerk-/privacy-audit.

## Persistentieoverzicht

| Data | Opslag en bereik |
|---|---|
| Profiel, settings en taal | Firebase-account; lokaal gecachet per account. |
| World Map-setup | Accountgebonden cloudwaarde en lokale cache. |
| GPX-bibliotheek, geselecteerde GPX, ritgeschiedenis | Accountgebonden sync plus lokale cache; accountimport en browserquota zijn relevant. |
| Trainer en hartslagsensor | Browsermachtiging/apparaat; niet overdraagbaar naar een andere browser of computer. |
| Lopende rit | Alleen browser-/apparaatsessie; geen herstelgarantie na tabsluiting/crash. |
| Exportmap-toestemming | IndexedDB/browser op dit apparaat; browser-download blijft fallback. |
| Companion snapshots/commando’s | Tijdelijke, toegangsbeperkte Firebase Realtime Database-sessie; geen ritgeschiedenis. |
| Strava tokens en OAuth-status | Server-side Firestore via Netlify Functions; niet in browseropslag. |

Cloudwaarden zijn revisioned. De clientlimiet in de huidige opslagcode is 8 MiB per waarde; grotere waarden worden in chunks geschreven. Dit is een implementatiegrens, geen gebruikersgarantie over retentie of herstel.

## Foutmeldingen en degradatie

- Geen Web Bluetooth: trainerknoppen leggen uit dat een compatibele browser nodig is; ritstart blijft geblokkeerd.
- Geen HR-sensor: HR-metrics blijven leeg.
- Trainer niet meer bevoegd/beschikbaar: opnieuw verbinden via de browserprompt.
- Geen netwerk/Firebase: account-/livefuncties kunnen niet laden of synchroniseren; lokale caches blijven bestaan waar de browser ze bewaart.
- Sync-conflict: gebruiker kiest expliciet lokale/cloudversie of laat de keuze open.
- Geen externe kaarttoestemming: lokale hoogte-/routeweergave wordt gebruikt; externe kaarten worden niet geladen.
- GPX-fout, te groot bestand, ongeldige coördinaten of volle browseropslag: import toont een fout en bewaart de nieuwe route niet.
- Geen mapbestand-API of verlopen maptoestemming: export valt terug op browserdownload.
- Strava/API-fout: status wordt in de rit-/accountinterface getoond; controleer Strava voordat je bij onbekende status opnieuw probeert.
- Companion offline: snapshot wordt stale en telefoonbediening stopt; desktoprit loopt door.

## Acceptatie- en documentatiegaten

- Er is geen actueel, versiegebonden end-to-end acceptatierapport voor elke openbare uitrol.
- Er is geen bevestigde compatibiliteitsmatrix voor browsers, trainers, sensoren en telefoons.
- Lokale tests, emulatorresultaten, handmatige browser-/hardwaretesten, Netlify-deploys en Firebase-regelpublicatie zijn afzonderlijke bewijzen.
- De configuratie van Netlify Deploy Previews en GitHub-branchbeveiliging staat niet in deze repository.
- Voor elk publiek testrapport horen versie, browser, besturingssysteem, route, apparaat en stappen te worden vastgelegd.

## Implementatieverwijzingen

- Hoofdscherm, routekeuze, instellingen en 3D-rit: **ride.html**.
- Marketing-/installatie-/privacycopy: **index.html**.
- Google-account- en lokale-data-import: **account.html**, **firebase/account-page.js**, **account-bootstrap.js**.
- Account, optionele live-rijderwidget en Strava OAuth-return: **account-ui.js**.
- Bluetooth trainer/sensor, activiteit, exports en ritmetrics: inline modules in **ride.html**.
- World Map: **assets/world-map-graph.js**, **assets/world-route-runtime.js**, **assets/world-route-geometry.js**, **assets/world-road-streaming.js**, **assets/world-circuits.js**, **assets/world-time-trials.js**.
- Companion: **remote.html**, **assets/companion-controller.js**, **firebase/companion-desktop.js**, **firebase/companion-remote.js**, **firebase/companion-protocol.mjs**.
- Realtime aanwezigheid: **firebase/realtime-presence.mjs**.
- Resultaatanalyse: **assets/ride-analysis.js**.
- Strava API en QR-rendering: **netlify/functions/**.
- Hosting/buildallowlist: **netlify.toml**, **tools/build-netlify.cjs**.

Zie [architectuur](architecture.md), [ontwikkeling en installatie](development.md), [gebruikershandleiding](user-guide.md) en [bijdragen](../CONTRIBUTING.md).
