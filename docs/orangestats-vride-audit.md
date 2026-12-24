# OrangeStats en Vride

Bron is het alleen-lezen gecontroleerde [OrangeStats](https://docs.google.com/spreadsheets/d/1fuXLw733yi2yN3dfqPzSeL96HLuFVykPBC6NA6seYV0/edit), versie zichtbaar op 24 december 2026. De tabbladen en hun koppen/voorbeeldrijen zijn bekeken.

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
| SKC | Scoringmodel aanwezig | Niet alle benodigde stop-/verstreken tijden zijn beschikbaar voor alle ritten. |
| Indiana Jones | Explorer en kaartfuncties | Vereist originele GPS-geometrie; raster- en slangscore uit het sheet zijn niet automatisch equivalent. |
| Weather, Find Ride, Speedy100 | Weerpagina, zoekfunctie, records | KNMI/DWD en optionele NOAA GHCNh-stationsmetingen. ERA5-waarden zijn schattingen. Volledige wind-, regen- en luchtdrukhistorie per rit ontbreekt. |
| Gear | Materiaaloverzicht | Alleen expliciete materiaal-ID's; namen, onderhoud en historische koppelingen kunnen ontbreken. |
| Geo, Map | Explorer, plaatsinformatie | GPS en locatiebronnen nodig; plaatsgrenzen zijn actuele snapshots. Geen volledige wereldwijde historische plaatscatalogus. |
| RDF, Siblings | Zoeken en Explorer | Routevergelijking op echte geometrie en eigen RDF-definitie zijn niet volledig gelijk aan het sheet. |
| Goals, Mountains | Jaarprognose en klimanalyses | Persoonlijke doelen, voortgang tegen doelen en aparte indoor-/outdoordoelen ontbreken. |
| Heart beat, Watt | Hartslag, vermogen, verdelingen | Eigen configureerbare zones en historische zonegrenzen ontbreken in de analyse. Ritsamenvattingen geven geen tijd-in-zone. |
| Top 10, Max | Samenvattingsrecords en verdeling | Niet alle sheetcategorieën of weersrecords zijn geïmplementeerd. |
| Compare | Periodevergelijking | Vergelijking van drie individuele ritten met eigen KOM-referenties ontbreekt. |
| Sorted data indoor, Sorted data outdoor | Records per type en metriek | Eigen ranglijsten per metriek beschikbaar; niet alle extra sheetvelden beschikbaar. |

## Nog te onderzoeken of aan te vullen

- Controleer de 15 ontbrekende ID's tegen de oorspronkelijke Strava-export of een bevoegde synchronisatie voordat je ze toevoegt. Controleer ook de afzonderlijke meetvelden wanneer die vergelijking nodig is.
- Bewaar alleen benodigde aanvullende bronvelden na expliciete schema- en importkeuze, bijvoorbeeld PR's, score, materiaalnamen en weerbron. Oude samenvattingen kunnen die velden missen.
- Voor gemeten klim- en intervalrecords zijn originele hoogte-, afstand- en tijdreeksen nodig. Voor GPS-kaarten en weerlocaties is een afzonderlijk bewaarde originele GPS-route nodig.
- Voor persoonlijke zones, GEF, doelen en onderhoud zijn gebruikersinstellingen en historische wijzigingen nodig. Gebruik geen geschat gewicht of ongedocumenteerde zones als gemeten data.
- De optionele [NOAA-stationszoeker](analysis-weather-noaa.md) heeft wereldwijde maar onvolledige dekking. ERA5 biedt aanvullende modelwaarden wanneer een geschikte stationsmeting ontbreekt.
