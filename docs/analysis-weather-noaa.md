# Historisch ritweer

De analyse gebruikt voor Nederland en enkele Duitse locaties de vaste KNMI- en DWD-archieven. Met afzonderlijke toestemming zoekt zij voor ontbrekende meetpunten ook in NOAA GHCNh. De NOAA-bron bevat historische metingen van vaste stations wereldwijd, met uiteenlopende dekking per plaats, periode en meetwaarde.

## Werking en privacy

- De gebruiker kiest een buitenrit en geeft toestemming voor lokaal gebruik van de locaties. Zonder bewaard GPS-bestand kiest de gebruiker een eigen origineel GPX-, TCX- of FIT-bestand. De app controleert starttijd en duur tegen de gekozen rit. Het bestand en de GPS-punten worden voor deze zoekopdracht niet geüpload of bewaard.
- Een Strava-samenvatting kan de gekozen rit identificeren. Coördinaten uit de Strava-API worden niet gebruikt. De lokale bestandskeuze werkt ook voor gesynchroniseerde buitenritten.
- De optionele NOAA-keuze staat los van toestemming voor ERA5-modelschattingen. Voor NOAA worden openbare stations-ID's en jaartallen opgevraagd bij NCEI. Daardoor kan de aanbieder de gekozen stationsregio en het jaar afleiden. De GPS-coördinaten worden voor deze aanvragen niet verstuurd.
- De lokale stationscatalogus bevat 38.772 bruikbare ID's. Per start-, midden- en eindpunt worden maximaal drie nabijgelegen kandidaten onderzocht, binnen 60 km. Waarnemingen moeten binnen 60 minuten liggen. Als hoogte bekend is, geldt een maximaal hoogteverschil van 500 m.
- De locatie in het jaarlijkse meetbestand wordt gecontroleerd tegen de catalogus. Verplaatste of tegenstrijdige locaties worden overgeslagen. De bestanden worden gestreamd met een grens van 32 MiB per bestand en niet in de rit opgeslagen.
- Temperatuur en wind worden alleen overgenomen bij ondersteunde bron- en kwaliteitscodes. Neerslag uit tussenrapporten wordt overgeslagen. Een spoorhoeveelheid blijft een spoorhoeveelheid. Ontbrekende waarden blijven onbekend.
- Bij onvoldoende stationsdata kan de gebruiker afzonderlijk toestemming geven voor ERA5. Dat is een modelschatting op basis van een grove regionale locatie, met de bijbehorende privacyuitleg. De uitkomst wordt als schatting getoond.

## Bronnen en onderhoud

- [NOAA GHCNh](https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly), [documentatie en kwaliteitscodes](https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/doc/ghcnh_DOCUMENTATION.pdf), [stationslijst](https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/doc/ghcnh-station-list.csv).
- [NOAA NODD en CC0-licentie](https://registry.opendata.aws/noaa-ghcnh/). De getoonde selectie en normalisatie zijn door vRide uitgevoerd.
- De catalogus is te vernieuwen met `node tools/build-noaa-station-index.cjs <pad-naar-stationslijst.csv>`. Het bestand bewaart de bronhash.

De wereldwijde dekking is onvolledig en de bestanden kunnen groot zijn. NOAA meldt vertragingen tijdens de migratie van zijn archieven. Een geslaagde zoekopdracht voor een station garandeert geen meting voor iedere rit.
