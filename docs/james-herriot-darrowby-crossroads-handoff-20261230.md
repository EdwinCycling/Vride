# Darrowby crossroads – overdracht 30 december 2026

## Status

Private reviewbranch `feature/herriot-village-layout-20261230`, gebaseerd op
`eb901c6df69ff81d5e3580eaffebd8e363bc5948` (`1.20261230.22`). Bij controle stond
GitHub `main` op `4de565c71d3f62b44e94ff710a941b3cef7100da`. Die nieuwere
wijzigingen raken onder meer plaatsing en race/bergroutes. Ze zijn in deze
branch niet overgenomen. Controleer de actuele main en bespreek eventuele
overlap vóór integratie. Geen versieaanpassing, main-push of deployment.

## Locatie en fysieke graaf

Darrowby is een fictief dorp. De gekozen plek is het bestaande vRide-knooppunt
`herriot-darrowby` op `(-15000, -13200)` in de virtuele wereld. Het is geen
landmeetkundige reconstructie van Askrigg. De vier bestaande wegen blijven
verbonden en behouden hun ID's. Dales Road sluit aan op Reeth, Askrigg Road op
Askrigg, Market Road op Park Rash en de toegangsweg op Snowridge. Er is geen
nieuwe schijnafslag of extra route toegevoegd. Buttertubs South is ongemoeid.

De richtingen hieronder zijn vanuit de naderende fietser gezien. Elke kolom
verwijst naar een bestaande, fysiek aangesloten weg.

| Aanrijden via | Links | Rechtdoor | Rechts |
| --- | --- | --- | --- |
| Dales Road | Askrigg Road | Market Road | Toegangsweg |
| Askrigg Road | Market Road | Toegangsweg | Dales Road |
| Market Road | Toegangsweg | Dales Road | Askrigg Road |
| Toegangsweg | Dales Road | Askrigg Road | Market Road |

Drie armen zijn in de eerste 150 m geleidelijk naar de kruising gericht.
Dales Road is fysiek behouden. Een gedeeld, vlak wegdek verbindt de vier
armen. De rijlijn over het kruispunt volgt een vloeiende bocht met aansluitende
raaklijnen. De oorspronkelijke afstand, hoogtelijn en weg blijven buiten het
lokale aansluitgebied leidend. De kaart is een ontworpen vRide-netwerk en
volgt geen ingemeten Engelse rijlijn.

## Dorpskern en bronnen

De kern krijgt tien nieuwe gebouwplaatsen aan beide zijden van de wegen,
een bereikbaar verhard plein met winkelgevels, twee historische bewonerstafels
en vier korte muurtrajecten. De bestaande Drovers, marktplaats en Skeldale
langs Dales Road blijven bestaan. De centrale Yorkshire-library levert de
objecten en varianten. Er zijn geen nieuwe modellen of losse decorfamilies
gemaakt. Plaatsing blijft afhankelijk van terrein, wegvrijheid, zicht en
reserveringen. Het plein en de toegang volgen dezelfde terreinhoogtes als de
plaatsingsplanner.

- [Historic England, Grassington Square en winkelgevels, 1927](https://historicengland.org.uk/images-books/photos/item/WSA01/01/04628)
- [Yorkshire Dales National Park, Askrigg](https://www.yorkshiredales.org.uk/points-of-interest/askrigg)
- [Yorkshire Dales, onderzoek naar nederzettingen](https://www.yorkshiredales.org.uk/documents/lsa-part-2-settlement-analysis/html)
- Bestaande lokale ontwerpen in `docs/james-herriot-darrowby-pilot.md` en
  `docs/james-herriot-secondary-villages.md`.

De bronnen onderbouwen de vorm en tijdsindruk. De afstanden, gevelindeling en
hoogtes zijn ontworpen voor de bestaande virtuele graaf. Er zijn geen
historische foto's in de runtime opgenomen.

## CPU-controle

- `node --test tools/herriot-darrowby-crossroads.test.mjs tools/james-herriot-world.test.mjs tools/herriot-placement.test.mjs tools/herriot-nonregression.test.mjs`
  slaagde met 49 van 49 tests. De nieuwe tests controleren alle twaalf keuzes,
  beide rijrichtingen, aansluiting en raaklijnen op de fysieke wegdekmesh,
  symmetrie, helling, terreinaansluiting, vrije zichtlijnen en reserveringen.
- De getrianguleerde terreintests gebruiken beide bestaande grofmazige
  detailstanden van 58 en 125 m. Alle nieuwe plaatsen en muren werden in deze
  CPU-omgeving geaccepteerd. De plaatsing blijft fail-closed in de echte scène.
- `node tools/build-netlify.cjs` bouwde lokaal met succes. De twee nieuwe
  runtime-modules en de ongewijzigde `version.js` staan in de publieke build.
  Er is niets gepubliceerd.

## Beeldcontrole met Eddy

De GPU was voor Eddy's QA gereserveerd. Er is geen Chrome/GPU-test uitgevoerd.
Het doel van 9/10 is daarom nog niet visueel bevestigd. Stem eerst een
GPU-moment af en controleer daarna vanaf alle vier aanrijden links,
rechtdoor en rechts, inclusief de omgekeerde bewegingen. Bekijk de gevels en
het plein vanuit de rijdende camera, controleer Drovers, bewoners, muren,
groen, contact met het terrein en zicht op kruisend verkeer. Herhaal op lage
en hoge detailstand en in een tweede ronde. Controleer werkelijke
objectacceptatie, stabiele ID's, contact van beide wielen, framebelasting en
cacheherladen. Leg screenshots en afwijkingen vast voordat deze branch wordt
geïntegreerd. Versie en cache worden pas bij de afgesproken integratie bijgewerkt.
