# James Herriot routeoverdracht

## Status

De vijf korte routeparen zijn verlengd op de bestaande Yorkshire-graaf. De route-ID’s blijven gelijk. Alle zeven paren behouden hun eigen identiteit. De recordsleutel krijgt per richting een revisie die afhangt van de gebruikte fysieke wegdelen en hoogteprofielen. Grand Tour en Snowridge behouden hun bestaande baanindeling.

- Begonnen op GitHub `main` `db06b060` en bijgewerkt naar `742c8266`, met de wijzigingen van Astra en Eddy behouden.
- Werkbranch `feature/herriot-luna-routes-20261231`.
- Deze branch erft de zichtbare versie `1.20261231.03` van `main`. De routewijzigingen zijn nog niet gepubliceerd. Verhoog bij integratie de gezamenlijke versie en vernieuw de serviceworkercache als `main` intussen verder is gegaan.
- Eddy’s Darrowby-werk en andere vrijgegeven wijzigingen blijven aan hun eigen eigenaar. Deze branch wijzigt de dorpsgeometrie, objectenbibliotheek en raceplaatsing niet.

## Afstanden

De afstanden zijn uit de uitvoerbare wegdelen berekend en op meters afgerond. Beide richtingen gebruiken dezelfde wegdelen in tegengestelde volgorde.

| Routepaar | Heen basis | Terug basis | Herhaald op basis | Kandidaat 51e17a98, beide richtingen |
| --- | ---: | ---: | ---: | ---: |
| Swaledale | 15,606 km | 15,606 km | 1,205 km | 16,373 km |
| Tan Hill | 19,574 km | 19,574 km | 3,188 km | 20,341 km |
| High Dales | 18,210 km | 18,210 km | 2,190 km | 18,977 km |
| Wensleydale | 21,350 km | 21,350 km | 3,760 km | 22,117 km |
| Park Rash | 16,370 km | 16,370 km | 3,188 km | 17,136 km |
| Grand Tour | 16,970 km | 16,970 km | 1,570 km | 17,737 km |
| Snowridge | 26,235 km | 26,235 km | 2,167 km | 26,235 km |

De korte bestaande graaf vereist op een aantal ronden een terugkerend wegdeel. Er zijn geen lengtes opgerekt en de gewijzigde rondes hebben geen directe omkeerbeweging op hetzelfde wegdeel. De vijf nieuwe rondes hebben elk een eigen combinatie van wegdelen.

De kandidaatkolom is afzonderlijk in het geheugen doorgerekend met de fysieke bronnen uit `51e17a98`, inclusief de voorafgaande Darrowby-wijziging. Deze kandidaat is niet in deze branch geïntegreerd. Park Rash en Buttertubs North worden door de fysieke eigenaar apart gesynchroniseerd. Andere profiel- en geometriewijzigingen kunnen de afstanden opnieuw wijzigen. Controleer alle afstanden en beide richtingen na de uiteindelijke integratie. De recordsleutel verandert automatisch met gebruikte geometrie of hoogteprofielen. De tijdrit heeft dezelfde bescherming.

Wensleydale biedt de langere dalronde. High Dales en Park Rash hebben een kortere bergindeling. De huidige basis bevat nog lange stukken boven 10% en passages boven 15%. Beoordeel de verhouding tussen gematigd en steil opnieuw na de afzonderlijke profielwijzigingen met de audit van de fysieke eigenaar.

## Tijdrit

`tt-herriot-dales-classic` loopt over bestaande wegdelen van Buttertubs via de gemodelleerde routes bij Tan Hill, Hawes, Fleet Moss en Park Rash naar het bestaande knooppunt Reeth. De volledige 15,347 km wordt getimed. Voor kandidaat `51e17a98` is dit 16,114 km. Er is geen gedeeltelijk wegdeel of kunstmatig ingevoegde finish nodig. De eerder genoemde finish op bronafstand 1315 is daarom niet gebruikt.

De oude Moorland-klim en -afdaling van circa 1,856 km blijven intern beschikbaar. Hun kaarten zijn uit de hoofdselectie en de tijdritlijst gehaald en hun regio is Yorkshire Dales, GB. De nieuwe tijdrit heeft revisiebasis `herriot-dales-classic-r1` en houdt records gescheiden van oudere banen.

De wegen zijn volgens `assets/james-herriot-world.mjs` virtueel ontworpen. De namen en omgeving verwijzen naar Yorkshire, de geometrie is geen ingemeten Britse weg en Dales Classic is een ontworpen tijdrit zonder claim op een werkelijk verreden historische wedstrijd. De historische aankleding van de koerskit volgt na afzonderlijke controle.

## Bronnen voor de omgeving

De volgende bronnen van de Yorkshire Dales National Park Authority dienen als landschappelijke en historische referentie. Ze bewijzen geen exacte ligging van de virtuele baan.

- [Buttertubs Pass](https://www.yorkshiredales.org.uk/points-of-interest/buttertubs-pass) beschrijft de pas tussen Wensleydale en Swaledale.
- [Landscape Character Assessment](https://www.yorkshiredales.org.uk/uploads/documents/YDNP-LCA-Overview-Report-lo-res-2.pdf) beschrijft onder meer de stenen veldmuren, boerderijen en oudere handelsroutes.

## Controles en integratie

- `tools/herriot-luna-routes.test.mjs` controleert alle 14 richtingen, verbonden wegdelen, afstand, unieke combinaties, de runtime, de complete tijdrit en de gescheiden records.
- `node tools/report-herriot-routes.mjs --json` berekent alle afstanden en recordsleutels opnieuw uit de fysieke graaf. Gebruik dit na de afzonderlijke profielintegratie.
- Op `742c8266` plus deze branch slagen 104 gerichte Herriot-, Darrowby-, tijdrit-, catalogus-, preview-, versie- en cachecontroles. De bredere `tools/route-library.test.mjs` slaagt voor 23 van 23 controles.
- De openbare build is lokaal geslaagd. De gegenereerde catalogus is gecontroleerd op alle 14 richtingen, de tijdrit en het ontbreken van de twee oude Moorland-kaarten.
- Voer na het samenvoegen de gerichte tests en de openbare build opnieuw uit. Controleer bij conflicten vooral `ride.html`, `sw.js` en `version.js` en behoud de wijzigingen van alle eigenaren.
- Stem de Chrome/GPU-controle eerst met Eddy af. Controleer in de echte rijomgeving beide richtingen, kruisingen en herhaalde wegdelen, de tijdritstart en -finish, en de aansluiting op Darrowby. De visuele rijtest is nog niet uitgevoerd.
- Geen push naar `main`, geen Netlify-deploy en geen activering van historische koersobjecten. De wijzigingen aan Strava, analyse en training vallen buiten deze branch.
