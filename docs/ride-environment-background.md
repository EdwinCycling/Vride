# Ritweer en plaatsen

De huidige pagina **Analyse → Ritweer & plaatsen** toont beschikbare plaatsen en weer voor de gekozen eigen rit. De extra gegevens blijven tijdelijk in het geheugen. Eerder ingeschakelde achtergrondtaken zijn op deze pagina te pauzeren of te wissen. Zie [Strava-ritdetails, plaatsen en weer](strava-detail-enrichment.md) voor de huidige werking en grenzen.

## Eerdere achtergrondimplementatie

De onderstaande beschrijving documenteert de eerdere taak en historische invoer.

## Vergelijking met OrangeStats

In het gekoppelde Apps Script zijn de tijdgestuurde triggers `getWeatherActivityData`, `FindReverseGeo`, `getStravaActivityData` en `checkIndianaJones` aanwezig. Bij de controle toonde `FindReverseGeo` 100% fouten en `getWeatherActivityData` 0% voor het getoonde overzicht.

`getStravaActivityData` kiest het middelste punt uit de beschikbare coördinaten. `getWeatherActivityData` zoekt via Meteostat een station en gebruikt een afgerond uur rond de helft van de beweegtijd. De functie schrijft de uurwaarde vanaf kolom AM naar RawData en verwerkt maximaal negen kandidaten per uitvoering. `FindReverseGeo` roept `callCityAPI` op, dat `geo-info.co` gebruikt, en schrijft plaats, stad, gebied en land in afzonderlijke kolommen. De functie beperkt een uitvoering tot elf geslaagde opvragen en roept daarna `DeepDiveRide` aan.

De eerdere achtergrondimplementatie gebruikte het tijdsmidden van een origineel bestand, een lokale plaatsindex en historische ERA5-modelwaarden. De nieuwe geselecteerde Strava-weergave gebruikt openbare stationsmetingen en toont eventuele oudere opgeslagen waarden afzonderlijk.

## Herkomst

- De taak gebruikt uitsluitend geverifieerde, door de eigenaar aangeleverde originele GPS-bestanden uit het GPS-archief. Start, midden en einde zijn werkelijk geregistreerde punten. Het midden is het punt het dichtst bij het verstreken tijdsmidden. Bij een te groot gat wordt geen middenpunt verzonnen. Zonder originele GPS blijft de locatie onbekend.
- Plaatsnamen worden op de server bepaald met de bestaande BAG-, GeoNames- en Natural Earth-bestanden. BAG-grenzen worden waar beschikbaar gebruikt. Buiten die grenzen kan de dichtstbijzijnde plaats binnen 30 km worden vermeld. Landgrenzen uit Natural Earth zijn bij benadering.
- Open-Meteo ERA5 levert historische **models­chattingen** per uur. De aanvraag bevat afgeronde regio’s en datums, geen originele GPS-punten, rit-ID, titel of account-ID. Het model heeft doorgaans circa vijf dagen vertraging. Tussen uurwaarden worden temperatuur en windvectoren geïnterpoleerd. Neerslag betreft het voorafgaande modeluur. Ontbrekende waarden blijven leeg.
- De gratis Open-Meteo-dienst is bedoeld voor niet-commercieel gebruik. Controleer de [voorwaarden](https://open-meteo.com/en/terms) voordat de taak wordt ingeschakeld. Zie ook de [historische API](https://open-meteo.com/en/docs/historical-weather-api). De taak begrenst het gezamenlijke dagelijkse aanvraagbudget en probeert tijdelijke fouten later opnieuw.

## Bestaande OrangeStats-gegevens

Onder **Bestaande OrangeStats-gegevens importeren** kan de eigenaar een CSV-export van het tabblad RawData kiezen. Alleen de Strava-ID en de benoemde plaats- en weerkolommen worden geïmporteerd. De browser verstuurt geen coördinaten, titels of ruwe providerantwoorden. De server accepteert alleen IDs die in het eigen archief bestaan en koppelt de invoer aan de huidige archiefversie.

OrangeStats-waarden blijven afzonderlijk herkenbaar als historische invoer. Hun meetmoment en herkomst worden niet onafhankelijk bevestigd. De import vervangt eerdere OrangeStats-invoer voor dezelfde rit. Het wissen van een originele GPS verwijdert de daaruit berekende resultaten. Los geïmporteerde OrangeStats-invoer blijft bestaan totdat de verrijking of de rit wordt gewist.

De lokale kopie `.vride-local/orangestats-environment-20261224.csv` is een privé-export van de op 24 december 2026 gelezen OrangeStats-kolommen. Dit bestand staat buiten Git en de publieke build. Er zijn geen productiegegevens geïmporteerd.

## Opslag en beheer

De server schrijft per eigenaar onder `vrideEnvironmentJobs/{uid}/rides/{rideId}` de berekende platte `raw`-kolommen. Voor geïmporteerde invoer gebruikt hij `annotations/{rideId}`. Beide worden alleen via de geauthenticeerde eigenaar-API gelezen. Verwijderen van een rit verwijdert beide documenten. Een lease voorkomt gelijktijdige verwerking en een bronhash voorkomt het tonen van verouderde resultaten.

De Netlify-functies gebruiken de bestaande `FIREBASE_SERVICE_ACCOUNT_JSON`-configuratie voor het Vride-project. Geplande functies draaien op een gepubliceerde Netlify-deploy. Een lokale statische server voert ze niet uit. De openbare geo-bestanden worden via `included_files` in de geplande functie opgenomen.

Op `localhost` gebruikt de pagina bij een statische server een herkenbare lokale testmodus. De taak loopt dan zolang de app open is en bewaart de uitkomsten in IndexedDB op dit apparaat. Deze modus schrijft niets naar Firebase. Dezelfde bron- en weerlogica wordt in een webworker uitgevoerd.

Bronnen voor plaatsgegevens zijn [BAG via PDOK](https://www.pdok.nl/), [GeoNames](https://www.geonames.org/) en [Natural Earth](https://www.naturalearthdata.com/). De bron- en licentiegegevens van de bestaande datasets staan bij de betreffende bestanden.
