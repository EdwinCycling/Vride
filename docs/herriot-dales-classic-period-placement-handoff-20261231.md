# Dales Classic historische tijdrit

## Status

Zelfstandige plaatsingsmodule op main `d5d2d119` (.07). De gecompileerde
tijdrit `tt-herriot-dales-classic` loopt van Buttertubs naar Reeth en meet
**22.702,310944 m**. De recordsleutel is
`tt-herriot-dales-classic@herriot-dales-classic-r1-e85b5afeaf702d32`.
Start, finish, afstand en sleutel komen uit de compilatie. Er is geen
verplaatsing van timinglijnen of wijziging aan de fysieke graaf.

De CPU-bronproef vindt op detail 0 met `sceneQuality=.45` drie korte
touwstukken en twee historische toeschouwers bij de start, op 54, 62 en
70 m in de aanloop. De toeschouwers staan op 54 en 62 m achter het touw.
Op detail 35, 60 en 100 worden in de geteste rasters geen objecten
goedgekeurd. Op geen van de vier profielen is een tijdwaarnemer of bord
op de echte timinglijn veilig bevonden. Er is geen clubnotice zonder
bevestigde private locatie en passend clubgebruik. Deze resultaten zijn
geen toestemming voor publieke activering.

## Bronproef

De proef gebruikt de gecompileerde fysieke wegen, de oorspronkelijke
Herriot-relief- en padhoogten, de lokale wegbedpassing, beekbescherming
en de triangulatie van de fijne Herriot-terreinpatches. Het raster volgt
de betreffende grafische instellingen. De bronproef vergelijkt de fijne
hoogten ook rechtstreeks met `buildHerriotWaterTerrain` op drie echte
locaties. Voor aparte microverfijningen weigert de proef te meten.
De rest van de wereld is niet gereconstrueerd. De volledige native
scèneprobes van alle eigenaren zijn nog nodig voor vrijgave.

De bronproef houdt de bestaande Herriot-reserveringen en toegangen vrij.
De genoemde eigenaar is de fysieke broneigenaar in de scène, geen
bevestiging van privaat gebruik. De open oppervlaktes van Darrowby en de
omgeving van de Reeth-veldmuur zijn afzonderlijk gemeten. De Reeth-
referenties liggen circa 302–315 m vóór de finish. De bruikbare
Darrowby-binnenplaats ligt circa 1.594 m vóór de finish. Ze zijn geen
alternatieve timinglijnen. Een veldmuur of gebouw is geen bewijs van
toestemming om een club te huisvesten.

Exacte posities, hellingen, wegafstanden, eigenaars en afwijzingen staan in
`docs/herriot-dales-classic-source-survey-20261231.json`. Herhaal alle
metingen met de volgende opdrachten.

```text
node tools/herriot-dales-period-source-audit.mjs --profiles
node tools/herriot-dales-period-source-audit.mjs --all --detail=60 --quality=1
node --test tools/herriot-dales-classic-period-placement.test.mjs tools/herriot-period-race.test.mjs tools/herriot-dales-period-source-audit.test.mjs
```

`--all` geeft één JSON-record per werkelijk beproefde kandidaat, inclusief
voetafdruk, plaats, terreincontact, helling, dichtstbijzijnde weg, afstand
tot de timinglijn, eigenaars, beschermde monsters en reden. De opgeslagen
samenvatting bevat de beste kandidaat per rol en zijde, alle goedgekeurde
kandidaten en de genoemde locaties. `valid` bij een genoemde locatie
betekent uitsluitend dat de gemeten fysieke voetafdruk vrij was.

## Integratie

De planner vereist de gecompileerde `trial`, `frameAt`, gedeelde
`ObjectIndex`, manifest en echte `ground`, `roadDistance`, `water`,
`obstacleAt`, `protectedAt` en `ownerAt`-probes. Onbekende waarden
wijzen de plaats af. `privatePremisesAt` bevestigt het hele bordvlak.
Een bestaand clubterrein mag uitsluitend worden hergebruikt met een
expliciet goedgekeurde `clubFacilities`-vermelding met eigenaar,
locatie, afmetingen en routegebonden station. Een dergelijk bord heeft
geen timingstation of finish-ID en toont alleen de clubmelding.

Voor de stream gebruik `herriotPeriodRaceLod` en
`makeHerriotPeriodRaceModel` met de gedeelde periodkit en bewonerskit.
Behoud de object-ID, het animatiezaad en de finish-ID in beide LOD's.
Herplan bij een gewijzigde recordsleutel, terreinbron, reserveringen of
eventgoedkeuring. Laat alle niet bewezen locaties leeg.

Geen wijzigingen aan `ride.html`, de coordinator, graaf, versie, service
worker, Strava of analyse. Geen GPU- of Chrome-test uitgevoerd. Stem een
native controle van beide bermen en de echte timinglijnen af met de
eigenaar vóór enige activering.
