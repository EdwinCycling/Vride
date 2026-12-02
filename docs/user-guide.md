# Vride-gebruikershandleiding

Deze handleiding beschrijft de functies die de huidige broncode aanbiedt. De beschikbaarheid van een functie op een bepaald apparaat hangt af van browserrechten, hardware, accountstatus en externe dienstconfiguratie. Een beschreven functie is geen bewijs dat zij op elk apparaat is getest.

## 1. Beginnen

1. Open de [Vride-startpagina](https://vride-cycling.netlify.app/).
2. Meld je met Google aan. De openbare website vraagt een account voordat je een route kunt kiezen en rijden.
3. Open de ritstudio en noteer het versienummer dat naast de routekeuze staat.
4. Gebruik een compatibele Bluetooth-smarttrainer. Web Bluetooth werkt in recente Chrome- of Edge-versies op een ondersteunde computer, via HTTPS of localhost.
5. Kies **Connect trainer**, selecteer je trainer in het browservenster en accepteer de Bluetooth-aanvraag.
6. Kies een route en druk op **Start ride**.

Een Bluetooth-hartslagsensor is optioneel. Zonder smarttrainer kan de rit niet worden gestart. De app heeft geen handmatige vermogensinvoer als vervanging voor een trainer.

De openbare ritstudio-URL volgt de gepubliceerde versie op GitHub-branch main. Die URL verandert na een nieuwe publicatie. Noteer voor reproduceerbare feedback altijd het versienummer, de browser, het besturingssysteem, de route en de stappen. Een pull-requestlink is alleen een afgescheiden testversie als Netlify bij die pull request een geslaagde Deploy Preview toont.

## 2. Routes kiezen

De routekiezer toont voor de geselecteerde route waar beschikbaar een kaart, afstand, hoogtewinst, hoogtebereik en hoogteprofiel.

| Route | Wat je krijgt |
|---|---|
| Alpine Valley | Een vrije rit door het standaard, procedureel opgebouwde 3D-landschap. |
| World Map | Een verbonden virtueel wegennet met vrije startpunten, routes, circuits, kruispunten en routekeuze tijdens de rit. |
| Time Trials | Veertien vaste start-tot-finishritten en een bouwer voor een persoonlijke tijdrit. Tijdritten hebben geen rondes. |
| Leckhampton | Een route van circa 11,9 km in Engeland, gebaseerd op terrein- en hoogtegegevens. |
| NEO Surface Lab | Een testomgeving met Leckhampton-routegegevens en experimentele Tacx NEO Road Feel-integratie. |
| Terrain Profile Route | Een nieuwe lus van 3 km met een te kiezen hoogteprofiel. De gegenereerde route verandert bij opnieuw laden. |
| 1 km Athletics Track | Een vlakke ovaal van 1.000 meter met zeven banen en rondetiming. |
| Eigen GPX-route | Een geïmporteerde GPS-track uit je lokale routebibliotheek. |

### World Map

Open de World Map-kaart en kies een routecategorie of zoek op route/gebied. De routekaart toont waar beschikbaar de afstand, klimmeters, ondergrond en moeilijkheid. ISCA Grand Tours kunnen op sterwaardering worden gefilterd. In **Compare routes** kun je maximaal drie hoogteprofielen naast elkaar zetten. Vergelijkingsfilters omvatten routegroep, afstand, klimmeters, ondergrond en voor Grand Tours de sterwaardering. Een route in de vergelijking wordt pas hoofdroute nadat je **Make primary route** kiest en de routekeuze bevestigt.

Je kunt ook een startpunt en rijrichting kiezen voor een vrije rit. Bij een vrije World Map-rit volg je de wegwijzers. De standaardkeuze op vertakkingen is de aangegeven doorgaande/standaardroute; de routeaanwijzing legt uit welke handeling nodig is om van die keuze af te wijken. Tijdens ondersteunde ritten kun je omkeren en dezelfde weg terug volgen. Vooraf samengestelde circuits en tijdritten volgen hun geplande segmenten.

World Map bevat onder meer kust- en verbindingswegen, Greenfell, Stelvio, Pine Hollow MTB, Sahara Dunes, een atletiekbaan en vier GPX-regio’s. De bibliotheek bevat korte ritten, klimmen en combinaties zoals Leuven, Vlaanderen, Borderlands en Pienza, plus langere ISCA Grand Tours. De namen en routegegevens in de routekiezer zijn de actuele catalogus.

De huidige catalogus met samengestelde circuits bevat:

- **Kust en korte routes:** Track · eigen tempo; Korte kustronde; Kust & binnenland; Windy Ride; Kust & Greenfell; Windkloof & Greenfell.
- **Trail, zand en heuvels:** Pine Hollow MTB; Sahara Dunes; Sahara & kust; Bos & Greenfell; Greenfell ronde; Baai & Greenfell.
- **Alpen en langere kernroutes:** Stelvio ronde; Stelvio × 2; Stelvio × 3; Alle bergen; Stelvio & Toscane XL; Total Medium.
- **GPX-regio’s en combinaties:** Leuven · Bochtenwerk & Korte Klimmen; Vlaanderens Mooiste; Borderlands · Epische Grensrit; Pienza · Toscaanse Heuvels; Lowlands Duo · Leuven & Vlaanderen; Borderlands & Toscane · Duo; Vier GPX-regio’s · Grand Tour; Total Big; Total All.

**Wedstrijdmodus** verschijnt bij geschikte gesloten wegcircuits. Wedstrijden zijn niet beschikbaar op routes met trails of zand. De routekaart toont een virtueel deelnemersveld, 400 meter inrijden en slipstreaming. De veldsterkte wordt ten opzichte van je FTP gekozen; dit legt geen wattdoel op. De aparte Peloton-instellingen bepalen het aantal virtuele rijders (5–30 inclusief jou), voorspelbaarheid, type rijders, slipstreamsterkte en aanvalsgedrag. Die instellingen gelden vanaf de volgende race.

### Time Trials

Kies een vaste tijdrit om start, finish, afstand, klimwerk, ondergrond, hoogteprofiel en een eventuele persoonlijke beste tijd te bekijken. Tijdens de rit toont de tijdritbalk verstreken tijd, afstand, resterende afstand, voortgang, actuele waarden, kilometer-splits en een finishtijdschatting.

Met **Your personal time trial** stel je een afstand van 5–120 km en een klimdoel van 0–4.000 meter in. De generator bouwt een route uit verbonden kaartsegmenten. De afstand is exact; de route benadert het klimdoel zo goed mogelijk. Een persoonlijke beste tijd wordt pas vastgelegd wanneer je de finish bereikt en de rit opslaat.

### Hoogteprofiel kiezen

Voor **Terrain Profile Route** kun je kiezen uit vlak, glooiend, korte klimmen, een korte steile muur, oplopende profielen en afdalende profielen. Het is een gegenereerde virtuele route, geen GPS-route.

## 3. Een GPX-route importeren

1. Kies **Import GPX**.
2. Sleep één GPX-bestand naar het venster of kies het via de bestandskiezer.
3. Geef de route desgewenst een naam.
4. Bekijk afstand, stijging, daling, aantal trackpunten en het ruwe en afgevlakte hoogteprofiel.
5. Stel **Elevation smoothing** in tussen 5 en 120 meter. Een grotere afstand dempt kleine GPS-hoogtevariaties sterker.
6. Als begin- en eindpunt maximaal 50 meter uit elkaar liggen, kan de route als doorlopende lus worden opgeslagen.
7. Kies **Save route**. Selecteer de route daarna in de routebibliotheek om ermee te rijden.

De importer accepteert GPX-tracks met minstens twee punten en geldige latitude- en longitudewaarden. Bestanden groter dan 15 MB, ongeldige XML en ontbrekende/ongeldige coördinaten worden geweigerd. De lokale bibliotheek bevat maximaal 12 routes. Een route kan later worden geselecteerd of verwijderd. Een GPX-bestand zelf is niet automatisch als losse downloadback-up bewaard.

De routebibliotheek is gekoppeld aan je account via Vride-sync, maar staat ook in browseropslag. Bewaar belangrijke oorspronkelijke GPX-bestanden daarom zelf. De kaartpreview gebruikt alleen externe kaarttegels na toestemming; het lokale hoogteprofiel en de ritroute kunnen zonder die tegels worden gebruikt.

## 4. Trainer en ritstart

### Smarttrainer verbinden

Gebruik **Connect trainer** en kies een apparaat dat het Bluetooth Fitness Machine Service-profiel ondersteunt. De browser toont de apparaten en permissies. De trainer kan live vermogen, cadans en snelheid leveren. Vride vraagt gradiënt-/weerstandscontrole aan wanneer de trainer de daarvoor gebruikte FTMS-functie ondersteunt.

Vride kan de laatst gebruikte trainer onthouden. **Automatically reconnect to last trainer** probeert tijdens een open en zichtbare tab opnieuw verbinding te maken met een eerder goedgekeurd apparaat. Browsers verschillen: na herladen kan deze functie de browserfunctie om eerder toegestane apparaten op te vragen nodig hebben. Als die ontbreekt, moet de trainer opnieuw worden verbonden; in sommige browsers werkt opnieuw verbinden alleen totdat de tab wordt gesloten.

De aparte **Tacx Road Feel**-schakelaar is experimenteel en werkt alleen met ondersteunde Tacx NEO-apparaten. De functie staat standaard uit.

### Starten en warmrijden

Druk op **Start ride**. Als **Start when power reaches a threshold** aanstaat, begint de opname wanneer het trainervermogen twee seconden boven de ingestelde grens blijft. De standaardgrens is 175 W. Je kunt tijdens het wachten **Start now** gebruiken. Zet de optie uit als de opname direct na Start moet beginnen.

### Hartslagmeter

**Connect heart-rate sensor** koppelt een Bluetooth-hartslagsensor. Hartslagvelden en hartslagzones blijven leeg als er geen geldige sensorwaarde is.

## 5. Tijdens de rit

- **Pause / Resume** pauzeert of hervat de ritklok en virtuele voortgang.
- **End ride** opent een bevestiging. Je kunt doorrijden, beëindigen zonder bewaren of beëindigen en bewaren.
- **Camera** wisselt tussen POV met stuur, achteruitkijk, hoge volgcamera en helikopteraanzicht.
- **Hide info** of de H-toets verbergt de meeste rithud. Druk opnieuw op H om die te tonen. De gekozen stuurdisplaymetrics blijven zichtbaar.
- **All metrics** opent een uitgebreid metricscherm.
- Een tijdrit toont een aparte voortgangs- en splitbalk. De atletiekbaan toont actuele, laatste en beste rondetijden. World Map toont wegwijzers/afslagkeuzes en waar beschikbaar klim- of race-informatie.
- De **Live riders**-kaart toont de verbindingsstatus en andere rijders wanneer zij op een ondersteunde route rijden en delen hebben ingeschakeld.

### Live rijders delen

In de **Live riders**-kaart kun je **Share my virtual route position during a ride** aan- of uitzetten. Delen is alleen actief tijdens een rit op een ondersteunde ingebouwde route of World Map-segment. De app deelt een virtuele routepositie; je echte GPS-locatie wordt niet gedeeld. Een tweede, aparte keuze deelt optioneel je voornaam en afgerond livevermogen. Zonder die keuze blijft de naam anoniem en wordt vermogen niet meegestuurd.

Live rijders vereisen een werkende account- en Realtime Database-verbinding. Je ziet alleen andere actieve deelnemers die ook delen; een lege lijst betekent niet dat de koppeling defect is. Geïmporteerde GPX- en willekeurige profielroutes leveren geen vergelijkbare gedeelde routepositie.

### Metrics en trainingsprofiel

Onder **Settings → Athlete profile** kun je FTP, lichaamsgewicht, wielomtrek, maximumhartslag en trainingszones instellen. De maximumhartslag kan als ruwe schatting worden berekend met 220 − leeftijd; pas die waarde aan als je een gemeten waarde hebt. Standaard vermogenszones volgen FTP en worden bij een FTP-wijziging opnieuw berekend. Aangepaste wattgrenzen kunnen handmatig worden aangepast. **Show heart-rate and power zones** toont de gekleurde zonebalken.

Onder **Settings → Metrics** kies je per vermogens-, snelheids-, cadans- en hartslagmetric livewaarde, ritmaximum, ritgemiddelde en voortschrijdend gemiddelde over 5 seconden, 20 seconden, 1, 5 of 10 minuten. Andere beschikbare metrics zijn afhankelijk van Basic/Advanced/Pro detailniveau:

- afstand, verstreken/pauzetijd, kloktijd, huidige en gemiddelde helling;
- hoogte, maximumhoogte, stijging/daling en waarden per kilometer;
- huidige, gemiddelde, maximale en beste vermogensblokken (5 s, 20 s, 1 min, 5 min, 20 min);
- FTP-verhouding, W/kg, geschatte FTP, normalized power, IF, TSS en variability index;
- hartslag- en vermogenszonetijd, RMSSD/HRV, linker/rechterbalans, apparaatenergie, werk en geschatte calorieën;
- FPS en kilometer-splits met tijd, vermogen, snelheid en hartslag.

Sommige trainingswaarden zijn berekend uit de beschikbare samples en instellingen. Ze zijn geen fysiologische meting. Ontbrekende sensorsamples blijven leeg. De **Handlebar display** toont één tot vier gekozen waarden en blijft staan als de rest van de hud verborgen is.

### Pacers, weerstand, wind en weer

**Settings → Pacers** beheert maximaal vijf virtuele pacers. Per pacer kun je naam, aan/uit, basisvermogen van 50–800 W en visuele grootte instellen. De grootte verandert alleen de weergave; helling, bochten, afdaling, opwarmfase en verkeer beïnvloeden hun werkelijke vermogen en snelheid.

**Gradient realism** bepaalt hoe sterk de trainer de routehelling volgt. 100% volgt de klimhelling volledig; afdalingen worden op halve schaal toegepast. De waarde is instelbaar van 0 tot 100% in stappen van 10%.

Optionele wind heeft Beaufort 0–7 en een kompasrichting noord/oost/zuid/west of willekeurig. Windrichting wordt met de routeheading vergeleken. De canyon heeft vaste tegenwind. Weer kan Golden, Overcast, Rain, Mist, Starry, Random once of Changing every 1–10 min zijn. Geluid staat standaard uit en kan omgevingsgeluid voor wind, banden en regen afspelen.

### Spraakbediening

De knop **Voice** vraagt de browser om spraakherkenning. In ondersteunde Chrome-/Edge-versies kun je woorden voor weer (regen, mist, bewolkt of zonnig) en voor het verbergen/tonen van informatie gebruiken. De browser kan microfoontoestemming vragen. Sneeuw en sterrennacht zijn alleen beschikbaar in de daarvoor ingerichte thema-/testweergaven. De spraakfunctie kan ontbreken als browserdienst of toestemming niet beschikbaar is.

## 6. Een rit bewaren en analyseren

Bij beëindigen:

- **End and save** bewaart de rit op het account, actualiseert de geschiedenis en opent de analyse.
- **End without saving** opent een tijdelijke analyse, maar voegt de rit niet aan geschiedenis toe en voert geen automatische export of Strava-upload uit. De tijdelijke analyse verdwijnt wanneer je haar sluit.

De analyse toont datum, route, tijd, afstand, gemiddelde/maximale vermogens- en snelheidswaarden, cadans, hartslag, klimwerk, arbeid en geschatte calorieën. Afhankelijk van de route worden ook tijdrituitslag en splits, wedstrijdpositie, 1 km-rondetijden en klimresultaten opgenomen. De ritgrafiek toont gemeten vermogen, snelheid en hartslag waar samples beschikbaar zijn. Oudere gemigreerde ritten kunnen alleen afstand en duur bevatten.

**Ride history** opent eerder bewaarde ritten in omgekeerd chronologische volgorde. Maximaal de laatste 100 ritten blijven in de activiteitenlijst.

## 7. Bestanden en Strava

### TCX en GPX exporteren

- **Export TCX for Strava** maakt een TCX met tijd, afstand, vermogen, cadans en hartslag.
- **Export GPX** verschijnt alleen voor ritten op een geïmporteerde route. Het bestand bevat het aan de GPS-route gekoppelde spoor met tijd en beschikbare hoogte-/sensoruitbreidingen.
- **Choose export folder** vraagt in ondersteunde browsers toegang tot een map. Als de toestemming ontbreekt of de browser dit niet ondersteunt, downloadt Vride het bestand via de browser.
- **Automatically export after each ride** exporteert TCX na iedere opgeslagen rit en ook GPX voor een geïmporteerde route.

De maptoestemming blijft op het apparaat. Bestandsnamen beginnen met ICSA, datum en routenaam.

### Strava verbinden

Verbind Strava vanuit de account-/live-riderssectie of de instellingen. Vride vraagt toestemming om activiteiten te schrijven. Upload een bewaarde rit handmatig vanuit de analyse of schakel **Automatically upload saved rides to Strava** in. Uploadstatus wordt na verzending gecontroleerd terwijl Strava de activiteit verwerkt.

De browser ontvangt status, geen Strava-token. Netlify Functions voeren OAuth en upload uit. De functie werkt alleen als Firebase, Netlify secrets, Strava-appregistratie en callback-URL correct zijn ingericht. Bij **Disconnect Strava** verwijdert Vride de eigen serverkoppeling; trek daarnaast Vride-toegang in Strava zelf in als je die volledig wilt intrekken.

## 8. Account en synchronisatie

De accountpagina biedt Google-aanmelding, doorgaan naar de ritstudio, afmelden en een expliciete import van lokale browserdata. Instellingen, routekeuze, GPX-routebibliotheek, bewaarde ritten en taal worden per account gesynchroniseerd. De persoonlijke eerste naam en profielwaarden komen uit de privéaccountinstellingen.

Een rit die nog bezig is, Bluetooth-apparaatkeuzes en maptoestemming voor export zijn apparaatgebonden. De browsercache is niet versleuteld tegen andere mensen die hetzelfde browserprofiel gebruiken. Gebruik aparte besturingssysteem- of browserprofielen voor verschillende personen. De Google-sessie kan na maximaal 14 dagen opnieuw aanmelden vereisen.

Bij eerste sync vult clouddata lege lokale waarden aan. Als lokale en cloudkopieën allebei bestaan maar verschillen, vraagt Vride om een keuze. Je kunt de lokale kopie of cloudkopie behouden; **Close without syncing** laat de conflictkeuze open en de lokale gegevens staan. In de accountpagina kun je lokale gegevens van oudere browseropslag of een andere accountcache expliciet importeren. Een bestaande cloudkopie wordt overgeslagen en behouden.

## 9. Mobiele companion

1. Start een rit op de computer en kies **Mobiel verbinden**.
2. Scan de eenmalige QR-code met de telefoon of open de aangeboden mobiele link.
3. Meld zo nodig op de telefoon aan met Google en wacht tot de controller verbonden is.
4. Gebruik de telefoon voor live ritduur, snelheid, vermogen, hartslag, cadans en afstand; pauzeer/hervat of beëindig de rit.
5. Bij een aangekondigde World Map-kruising kun je een aangeboden links-, rechtdoor- of rechtskeuze selecteren.
6. Bij beëindigen kies je op de telefoon of de rit op de computer bewaard wordt.

De desktop blijft eigenaar van route, trainer en ritstatus. Eén telefoon kan tegelijk gekoppeld zijn. De QR-claim verloopt na 90 seconden; een gekoppelde sessie verloopt na maximaal zes uur of wanneer een deelnemer haar intrekt. De telefoon kan **Scherm actief houden** aanvragen na een tik. Een verbroken telefoonverbinding stopt de desktoprit niet.

## 10. Kaarttegels, installatie en gegevens

Je kunt externe kaarttegels en routebibliotheken aan- of uitzetten onder **Settings → Athlete profile → Privacy**. Als je dit uitzet, blijven lokale route- en hoogteprofielen beschikbaar, maar sommige kaartachtergronden niet. Als dit aanstaat, verstuurt de browser normale netwerkverzoeken naar de kaartproviders; die zien bijvoorbeeld het IP-adres van de verbinding.

De startpagina en de ritapp kunnen als PWA worden geïnstalleerd als de browser dat ondersteunt. De service worker cachet een deel van de app-shell. Dit is geen volledige offline-ritmodus: externe scripts, accountdiensten, sensoren en netwerkfuncties kunnen internet of browserondersteuning vereisen.

Er zijn geen analytics- of advertentiecookies volgens de huidige appcopy. Deel geen privéritbestanden, e-mailadres, OAuth-code, tokens of screenshots met persoonlijke accountgegevens in openbare GitHub Issues.

## 11. Feedback geven

Gebruik de [GitHub Issues-pagina](https://github.com/EdwinCycling/Vride/issues) voor een fout of voorstel. Voeg toe:

- versienummer uit de routekiezer;
- browser en besturingssysteem;
- route en gebruikte trainer/sensor (merk en model is genoeg);
- korte stappen om het gedrag te zien;
- verwacht gedrag en werkelijk gedrag;
- een screenshot zonder privégegevens, als dat helpt.

Voor codewijzigingen: lees [Bijdragen en testen](../CONTRIBUTING.md). Werk op een eigen branch of fork en stel een pull request naar main voor. Een Netlify-preview is pas een testversie nadat de previewlink voor die pull request verschijnt.
