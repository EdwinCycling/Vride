# Strava-ritdetails, plaatsen en weer

## Gebruik

1. Koppel Strava en synchroniseer je eigen ritten via de bestaande Strava-koppeling.
2. Open **Analyse → Zoek een rit** en kies een rit. De detailpagina vraagt beschikbare meetreeksen op. De eerste keer vraagt vRide toestemming voor de extra gegevens.
3. Via **Analyse → Geografie & plaatsen** of **Ritweer & plaatsen** kun je een eigen buitenrit kiezen. De app zoekt automatisch plaatsen en nabijgelegen stationsmetingen voor start, midden en einde. Een middenpunt wordt alleen gebruikt als Strava een passend tijdgebonden meetpunt teruggeeft.
4. Open **Bekijk berekende en ruwe kolommen** voor de afzonderlijke waarden. Intrekken van toestemming kan via **Analyse → Data & privacy**. De extra gegevens verdwijnen uit de weergave wanneer je de rit verlaat.

De weergave gebruikt de aangemelde eigenaar en de beschikbare Strava-permissies. Strava kan meetreeksen, locaties of velden weglaten. Er is geen GPX-upload nodig voor deze weergave. Een ontbrekende meting blijft leeg. De app verstuurt de opgehaalde locaties niet naar een externe geocoder of weerprovider.

De eenvoudige lokale server `node server.cjs` biedt geen Strava Netlify Functions. Gebruik voor een echte lokale Strava-test Netlify Dev met de bevoegde projectconfiguratie. De statische pagina en Firebase-ritindex kunnen ook zonder die functies laden.

## Bron en dekking

- Start, midden en einde komen uit de gekozen eigen rit. De locatie van het midden is het gemeten punt dichtst bij het verstreken tijdsmidden.
- Plaatsnamen komen uit de vastgelegde openbare BAG-, GeoNames- en Natural Earth-bestanden. Buiten een betrouwbare grens kan een nabijgelegen plaats worden gebruikt. Plaats- en landgrenzen zijn actuele bronmomentopnamen.
- De browser laadt vaste openbare KNMI- en DWD-archieven en zoekt lokaal een passende stationsmeting. De gebundelde stations en jaren dekken niet de hele wereld of alle ritten. De selectie vereist standaard een station binnen 60 km en een meting binnen 60 minuten. Station, meettijd en afstand worden getoond.
- Een stationsmeting is geen meting op de fiets. Neerslag betreft de meetperiode van het station. De drie waarden worden niet opgeteld tot een ritneerslagtotaal.
- Bft en gevoelstemperatuur worden lokaal berekend. De OrangeStats-formules staan apart naast de standaardberekeningen, omdat de afkapping en afronding kunnen verschillen. De OrangeStats-formule gebruikt onder meer de constante 13,2 voor gevoelstemperatuur.
- Het stationarchief levert in deze weergave geen windstoten, luchtdruk, zonminuten of weercode. County/gebied is evenmin vastgesteld. Die velden blijven leeg.
- Beschikbare aanvullende Strava-velden omvatten materiaal-ID en eventueel naam, apparaat, temperatuur, hoogtebereik, calorieën, records, kudos, suffer score en deelnemersaantal. De API levert ze niet altijd.

## Vergelijking met OrangeStats

Het alleen-lezen gecontroleerde [OrangeStats-werkblad](https://docs.google.com/spreadsheets/d/1fuXLw733yi2yN3dfqPzSeL96HLuFVykPBC6NA6seYV0/edit) bevat in RawData de basisvelden, weerkolommen AG–AX, plaatskolommen AZ–BD, meet- en intervalgegevens BE–BM, Indiana Jones BN–BP, SKC BQ–BS en klimgegevens BT–CD. De precieze kolommen en formules staan in het werkblad. Vride toont de beschikbare weer- en plaatsvelden per meetpunt in de ritweergave en berekent de windformules daar. Andere analyses gebruiken hun eigen gemeten velden en bestaande methoden.

Dit is geen volledige kopie van RawData. Historisch gewicht, persoonlijke GEF-regels, onderhoudshistorie, volledige weersdekking en herkende heuvels over meerdere ritten ontbreken. Zie ook [de bredere vergelijking](orangestats-vride-audit.md).

## Opslag en achtergrondtaken

De nieuwe uitgebreide Strava-gegevens en berekende kolommen blijven tijdelijk in het geheugen. Ze worden niet aan het blijvende ritarchief toegevoegd. Bestaande achtergrondtaken voor eerder opgeslagen weer- of plaatsgegevens zijn via de betreffende analysepagina te beheren en te stoppen.

De [Strava API-policy](https://www.strava.com/legal/api_policy), van kracht sinds 1 juni 2026, beperkt onder meer analytics, bulkextractie, permanente indexen en caching. Zie secties 5.4, 5.5, 5.7 en 6.2. Een permanente RawData-achtige Strava-backfill is daarom niet toegevoegd. De al bestaande archief- en analysefunctionaliteit moet eveneens op deze voorwaarden worden beoordeeld voordat die wordt uitgebracht. Toestemming van een gebruiker alleen heft de API-voorwaarden niet op.
