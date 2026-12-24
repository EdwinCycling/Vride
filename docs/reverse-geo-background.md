# Geografie en uitgebreide Strava-analyse

## Gebruik

- Open **Analyse → Geografie & plaatsen**. Kies de periode en rittypefilters bovenaan. **Bereken plaatsen** verwerkt de beschikbare gekoppelde originele GPS-ritten. De pagina toont ritten, landen, regio’s en plaatsen, met zoekveld en paginering.
- De automatische optie start ontbrekende berekeningen bij het openen van een selectie. De taak loopt lokaal door zolang de app in het actieve account open is. Stoppen, uitloggen of het sluiten van het browsertabblad beëindigt de taak. Opgeslagen labels blijven beschikbaar. **Wis lokale plaatsgegevens** schakelt de automatische optie uit en verwijdert de labels voor dit account op dit apparaat.
- Koppel eigen originele GPX-, TCX- of FIT-bestanden via **Ontdekken → GPS-archief beheren**. De batchcontrole kan bestanden ook eenduidig koppelen aan gesynchroniseerde Strava-samenvattingen. Alleen het lokale originele bestand levert GPS. Bevestig afzonderlijk wanneer je de gekoppelde bestanden in het eigen account wilt bewaren.
- Open een Strava-buitenrit zonder lokaal plaatslabel en kies **Laad plaatsen van deze Strava-rit**. De app vraagt de beschikbare start- en eindlocatie voor die ene eigen rit op bij Strava. Het resultaat is tijdelijk en wordt gewist wanneer je de rit verlaat. Strava kan locaties weglaten.
- Open **Analyse → Uitgebreide Strava-analyse** voor vermogensrecords, afstandsrecords en klimoverzichten. Geef toestemming en start een reeks van maximaal 25 ritten. De verwerking loopt op de achtergrond zolang de app open blijft. Resultaten blijven alleen in de huidige sessie. Start zelf de volgende reeks. De app stopt bij een Strava-limiet of ontbrekende toestemming.

## Gegevens en grenzen

Bij opgeslagen originele GPS selecteert de app echte meetpunten bij start, midden en einde. Alleen de afgeleide plaatslabels en een controlewaarde van de bron worden per account in IndexedDB opgeslagen. Bij een gewijzigde bron wordt opnieuw gerekend. De locatie zelf wordt niet naar een geocoder gestuurd.

De tijdelijke Strava-weergave gebruikt uitsluitend de start- en eindcoördinaten uit het geauthenticeerde detail van de gekozen eigen rit. De server controleert de eigenaar en synchronisatietoestemming. De app slaat deze locaties en labels niet op en voegt ze niet samen in een geografisch archief. Ze worden ook niet gebruikt voor weeropvragen of originele GPS-kaarten.

De uitgebreide analyse vraagt tijd, afstand, hoogte, snelheid, hartslag, cadans en bevestigd gemeten vermogen op. De berekening gebruikt aaneengesloten meetpunten. Klimoverzichten tonen de beschikbare tijdgewogen sensormetingen per klim. Geschat Strava-vermogen en ontbrekende meetpunten tellen niet mee. De app bewaart geen ruwe meetreeksen of GPS in deze sessieresultaten.

De OrangeStats-code gebruikt voor OrangeHill ook helling en coördinaten en kan nabije stukken samenvoegen. Vride gebruikt de bestaande methode voor aaneengesloten klimsegmenten. Het koppelen van dezelfde heuvel over meerdere ritten en het samenvoegen van losse segmenten zijn nog niet geïmplementeerd. De resultaten kunnen daardoor verschillen.

De scheiding tussen tijdelijke Strava-gegevens en opgeslagen eigen originele bestanden volgt de [Strava API-policy](https://www.strava.com/legal/api_policy). Achtergrondverwerking gebeurt met toestemming en houdt rekening met de door Strava gerapporteerde limieten. Een tijdelijk Strava-resultaat is geen bewijs van een oorspronkelijk GPS-bestand.

## Openbare plaatsbronnen

- [GeoNames](https://www.geonames.org/) levert de wereldwijde plaatscatalogus onder [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). De vastgezette selectie van 24 december 2026 bevat 237.769 plaatsen. De dichtstbijzijnde plaats binnen 30 km is een benadering.
- [BAG / Kadaster / PDOK](https://api.pdok.nl/kadaster/bag/ogc/v2/collections/woonplaats?f=html) levert de Nederlandse woonplaatsgrenzen. De gebruikte openbare momentopname is vereenvoudigd. Binnen 100 m van een grens kan de plaats onbekend blijven.
- [Natural Earth](https://www.naturalearthdata.com/) levert openbare landgrenzen. Grenzen en kustlijnen zijn gegeneraliseerd. Onzekere landen blijven onbekend.

De huidige catalogi beschrijven de vastgelegde bronmomentopnamen. Historische plaats- en landsgrenzen kunnen afwijken. De bestanden worden pas bij gebruik geladen en op SHA-256 gecontroleerd. De zoekopdracht blijft op het apparaat.

De GeoNames-catalogus is reproduceerbaar met `node tools/build-reverse-geo-gazetteer.cjs <bronmap>`. De map moet de in het script vastgezette bronbestanden bevatten. De openbare bestanden en controlewaarden staan in `assets/geo-public/geonames-cities500-20261224.json`.

## Controle

Voer de gerichte tests uit met `node --test tools/history-reverse-geo.test.mjs tools/history-strava-geo.test.mjs tools/strava-stream-analysis.test.mjs`. De synthetische browsertest staat in `tools/fixtures/history-enrichment-browser.html` en is uitgesloten van de publieke build. Live Strava- en accountgegevens worden met deze tests niet opgevraagd.
