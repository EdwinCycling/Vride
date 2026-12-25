# OrangeStats en Vride

Bron is het alleen-lezen gecontroleerde [OrangeStats](https://docs.google.com/spreadsheets/d/1fuXLw733yi2yN3dfqPzSeL96HLuFVykPBC6NA6seYV0/edit), versie zichtbaar op 24 december 2026. De tabbladen en hun koppen/voorbeeldrijen zijn bekeken.

De tabel beschrijft de eerdere vergelijking. Voor de huidige automatische weergave van Strava-details, plaats- en weerkolommen en formules, zie [Strava-ritdetails, plaatsen en weer](strava-detail-enrichment.md).

## Vergelijking van rit-ID's

De kolom Strava ID in RawData bevat 1.770 unieke fietsritten, 1.100 Ride en 670 VirtualRide. Van de geladen Vride-accountgegevens komen 1.755 Strava-ID's overeen. Er zijn geen extra Strava-ID's in het geladen account gevonden. De 1.757 getoonde Vride-ritten bevatten daarnaast twee vRide-ritten.

| Jaar | Alleen in OrangeStats |
|---|---:|
| 2022 | 1 |
| 2023 | 5 |
| 2024 | 1 |
| 2025 | 2 |
| 2026 | 6 |
| Totaal | 15 |

De vergelijking gebruikte lokaal berekende 64-bits hashes van de Strava-ID's. De lokale lijst met datum, titel en ID staat in `.vride-local/analysis-archive-differences.csv` en wordt niet gepubliceerd. Er zijn geen ritten toegevoegd of verwijderd. De vergelijking bevestigt de aanwezigheid van ID's. Gelijkheid van alle afzonderlijke meetvelden is hiermee niet vastgesteld.

## Functies en velden

| Tabblad(en) | Vride | Verschil of benodigde gegevens |
|---|---|---|
| Intro | Dashboard en navigatie | Sheet bevat een eigen startmenu. |
| RawData | Ritindex, detail, filters | Afstand, tijd, stijging en veel sensorvelden ondersteund. Strava-ID, bron en basis blijven beschikbaar. Kudo's, PR-telling, teamgrootte, suffer score, historische kg en diverse berekende velden worden niet allemaal bewaard. |
| GEF | Energie en gemeten ritgegevens gedeeltelijk | Eigen Green Energy Factor en dagfactor niet geïmplementeerd; definitie en historisch gewicht nodig. |
| OrangeMountain | Klimintensiteit, gemeten klimrecords | Eigen puntensysteem en geverifieerde heuvelsegmenten ontbreken in de samenvattingsdata. |
| RideDetails | Ritprofiel en beste gemeten intervallen | Alleen beschikbaar met originele meetreeksen. Een samenvatting bevat geen profiel. |
| OrangeHill, OrangeHill sessions | Klimrecords voor gemeten segmenten | Geen wereldwijde herkende heuvelcatalogus, unieke segmentkoppeling of historische segmentprestaties. |
| RouvyData, Rouvy | Indoorclassificatie en totalen | Afzonderlijke Rouvy-route- en platformoverzichten zijn beperkt. |
| Configuration | Accountvoorkeuren | Historische gewicht- en configuratiehistorie ontbreken. Geen persoonlijke contactgegevens overnemen. |
| 1 Ride | Ritdetails en profiel | Segmentdetails alleen bij originele meetreeksen; cafe- en plaatsgegevens niet gegarandeerd. |
| TrainingLog, Totals, Year, YearProgress, Month view, Indoor/Outdoor, Last rides | Dashboard, kalender, totalen, trends, jaarvoortgang, prognose | Gegevensdekking kan verschillen. Prognose is een schatting op basis van verstreken kalenderdagen. |
| Eddington | Eigen tab Eddington | Afstand en tijd, ritten of dagen, met expliciete definitie. |
| TimeSpan | Kortste periode | Gebaseerd op gemeten waarden binnen de selectie. |
| SKC | Eigen tab SKC onder Prestaties, met jaar-, maand- en weekdagoverzicht en scoregrenzen | Gebruikt verstreken tijd en beweegtijd voor buitenritten. Ontbrekende of ongeldige tijden krijgen geen score. |
| Indiana Jones | Eigen tab onder Records, met lokale tegelkaart, bezoekhistorie, puntenregels en grootste verbonden gebied | Vereist geverifieerde eigen GPS-indices. Ontbrekende groepsgrootte en gelijktijdige overlappende ritten blijven ongescoord. Zie de scriptvergelijking hieronder. |
| Weather, Find Ride, Speedy100 | Weerpagina, zoekfunctie, records | KNMI/DWD en optionele NOAA GHCNh-stationsmetingen. ERA5-waarden zijn schattingen. Volledige wind-, regen- en luchtdrukhistorie per rit ontbreekt. |
| Gear | Materiaaloverzicht | Alleen expliciete materiaal-ID's; namen, onderhoud en historische koppelingen kunnen ontbreken. |
| Geo, Map | Explorer, plaatsinformatie | GPS en locatiebronnen nodig; plaatsgrenzen zijn actuele snapshots. Geen volledige wereldwijde historische plaatscatalogus. |
| RDF, Siblings | Zoeken en Explorer | Routevergelijking op echte geometrie en eigen RDF-definitie zijn niet volledig gelijk aan het sheet. |
| Goals, Mountains | Jaarprognose en klimanalyses | Persoonlijke doelen, voortgang tegen doelen en aparte indoor-/outdoordoelen ontbreken. |
| Heart beat, Watt | Hartslag, vermogen, verdelingen | Eigen configureerbare zones en historische zonegrenzen ontbreken in de analyse. Ritsamenvattingen geven geen tijd-in-zone. |
| Top 10, Speedy100, Max | Eigen tabs onder Records, met selecteerbare meetwaarden, buitenritten op snelheid en instelbare Max-grenzen | PR's, kudos, suffer en W/kg zijn alleen beschikbaar als de bron ze bevat. Weerrecords staan niet in Speedy 100 en worden via Ritweer & plaatsen opgezocht. |
| Compare | Periodevergelijking | Vergelijking van drie individuele ritten met eigen KOM-referenties ontbreekt. |
| Sorted data indoor, Sorted data outdoor | Records per type en metriek | Eigen ranglijsten per metriek beschikbaar; niet alle extra sheetvelden beschikbaar. |

## Nog te onderzoeken of aan te vullen

- Controleer de 15 ontbrekende ID's tegen de oorspronkelijke Strava-export of een bevoegde synchronisatie voordat je ze toevoegt. Controleer ook de afzonderlijke meetvelden wanneer die vergelijking nodig is.
- Bewaar alleen benodigde aanvullende bronvelden na expliciete schema- en importkeuze, bijvoorbeeld PR's, score, materiaalnamen en weerbron. Oude samenvattingen kunnen die velden missen.
- Voor gemeten klim- en intervalrecords zijn originele hoogte-, afstand- en tijdreeksen nodig. Voor GPS-kaarten en weerlocaties is een afzonderlijk bewaarde originele GPS-route nodig.
- Voor persoonlijke zones, GEF, doelen en onderhoud zijn gebruikersinstellingen en historische wijzigingen nodig. Gebruik geen geschat gewicht of ongedocumenteerde zones als gemeten data.
- De optionele [NOAA-stationszoeker](analysis-weather-noaa.md) heeft wereldwijde maar onvolledige dekking. ERA5 biedt aanvullende modelwaarden wanneer een geschikte stationsmeting ontbreekt.

## Apps Script gecontroleerd op 24 december 2026

De geopende OrangeStats-projecteditor is alleen gelezen. De relevante code in `Code.gs`, `CodeExtra.gs` en de kaartweergave in `IndianaJones.html` zijn vergeleken met de Vride-methoden.

- `getWeatherActivityData` gebruikt een locatie langs de opgeslagen route voor een nabijgelegen station en weer bij de ritdatum. Vride gebruikt start, midden en einde, beschikbare stationsmetingen en optionele NOAA/ERA5-bronnen. Een ERA5-waarde is een modelschatting.
- `FindReverseGeo` gebruikt externe omgekeerde geocodering voor plaats, regio en land. Vride gebruikt lokale BAG-grenzen, GeoNames en Natural Earth. Zie [Geografie en uitgebreide Strava-analyse](reverse-geo-background.md) voor de dekking en privacygrenzen.
- `checkIndianaJones` verwerkt gedecodeerde Strava-polylines van buitenritten, rondt punten naar rastervakmiddens van 0,05° en telt een vak eenmaal per rit. De score gebruikt eerdere bezoeken en de teamindicatie. `setValuesSnake` zoekt verbonden vakken. Vride telt ook vakken die tussen oorspronkelijke GPS-punten worden gekruist en verwerkt bekende ritten chronologisch. De uitkomsten kunnen daardoor afwijken.
- De Apps Script-regel en de werkbladtabel verschillen bij latere solobezoeken. Indiana Jones laat de gekozen puntenregels zien. Het volledige eigen GPS-archief is nog niet live doorgerekend.
- `OrangeHill` vraagt afstand, hoogte, snelheid, hartslag, vermogen, helling en coördinaten op. De code begint bij 3% helling en kan nabije stukken samenvoegen. Vride toont nu gemeten aaneengesloten segmenten volgens eigen minimumgrenzen. Herkenning en koppeling van dezelfde heuvel over meerdere ritten vraagt aanvullend onderzoek.

## Gedeelde ritdetails

Open een rit via Analyse → Zoek een rit → Gegevens in detail. Dezelfde pagina
wordt gebruikt voor vRide- en Strava-ritten. Na toestemming voor uitgebreide
Strava-ritdetails vraagt vRide de beschikbare meetpunten automatisch op voor
de geopende rit. Strava-ritsynchronisatie moet gekoppeld zijn. De meetpunten
worden voor deze weergave gebruikt en niet extra opgeslagen. De oorspronkelijke
samenvatting blijft behouden.

Met voldoende meetpunten toont de pagina profielen, tijd in zones,
vermogensintervallen, snelste afstandsintervallen, kilometertijden en
beklimmingen. De helling voor Strava wordt zo nodig voor de weergave uit
afstand en hoogte berekend. Strava-vermogen zonder bevestigde vermogensmeter
wordt uitgesloten. Ontbrekende metingen en onderbrekingen leveren geen
volledige intervallen op. SKC blijft gebaseerd op de beschikbare tijden.

OrangeStats toont daarnaast weer, plaats en Indiana Jones op de ritpagina.
In Vride staan deze analyses in de aparte tabbladen Ritweer & plaatsen,
Geografie & plaatsen en Indiana Jones. Een geopende Strava-buitenrit toont
automatisch de beschikbare start-, midden- en eindplaats en nabije openbare
stationsmetingen. Een middenpunt verschijnt alleen wanneer een passend
tijdgebonden Strava-punt beschikbaar is. Zie [ritverrijking](strava-detail-enrichment.md)
voor de kolommen, formules, dekking en opslaggrenzen.
