# Darrowby rond 1940

Deze uitbreiding combineert de [kruising van 30 december](james-herriot-darrowby-crossroads-handoff-20261230.md) op 05f46322 met de bibliotheek op db06b060. De afzonderlijke testbranch heet `feature/darrowby-village-life-20261231`. De releasebeheerder houdt versie, cache en publicatie bij de integratie op main.

## Werkgebied voor de routebouwer

Bewerk de kruising in [het plaatsingsplan](../assets/james-herriot-darrowby-crossroads-plan.mjs). Gebruik de centrale [bibliotheek](../assets/landscape-objects/herriot/manifest.json) en de [regels voor Yorkshire](AI-james-herriot.md). De tien bestaande gebouwplekken, twee groepen en vier stukken muur krijgen 40 extra plaatsingen. De 52 catalogusplaatsen gebruiken samen 36 verschillende object- en scènetypen. De vier aanvullende muurlijnen volgen het terrein.

| Straat | Inrichting |
|---|---|
| Market Road | Bakker, groentewinkel en hoekhuis rond een plein met kraam, postbus, winkelpubliek, lantaarns en fietsen. Een bestelwagen en goederen staan op een zijerf. |
| Dales Road | Woningen, haag en berk met vrije doorgang naar de bestaande Drovers, markt en praktijk. |
| Askrigg Road | Paard en wagen, melkboer, bussen, collie en tuinen. |
| Toegangsweg | Boerderijhuis, kruiwagen, boer, weide, schaap en lam. |

## Plaatsingsregels

- Hou segment-ID, station en anker vast. Richtingen zijn fysiek en onafhankelijk van de rijrichting. De vier straten en alle twaalf bewegingen blijven behouden.
- Gebruik voor losse objecten de tabel `dressing`. Posities zijn in meters ten opzichte van de gevel of het midden van het plein. Positieve v wijst naar de straat. De relatieve draaihoek staat in radialen. Geef een passend habitat op als het object buiten de categorie village valt.
- Gebruik geen extra fundering per klein object. De vier zijerven en de gevels bepalen samen met het plein de ondergrond. Laat de toegang tot de winkels en de zichtdriehoek vrij. Controleer bij bomen zowel de kruin boven de weg als de stam aan de grond.
- Laat de gedeelde planner de objecten reserveren, controleren en laden. Corrigeer bij afwijzing de positie of het terrein. Behoud alle metingen. Vermijd moderne koersreclame en losstaande objecten die een bevestiging aan een gebouw nodig hebben.
- De planner beoordeelt het hele dorp. De camera toont alleen de objecten die op dat moment in beeld en binnen bereik zijn. De Grand Tour rijdt langs drie van de vier armen. Controleer de toegangsweg ook in de vrije rit.

## Controle

Voer in de projectmap `node --test tools/*herriot*.test.mjs` en `node tools/build-netlify.cjs` uit. Gebruik daarna een apart Chrome-profiel via de bestaande test. Maak voor iedere combinatie een eigen bewijsmap.

```powershell
$env:HERRIOT_CROSSROADS='1'
$env:HERRIOT_NATIVE_GPU='1'
$env:HERRIOT_SKIP_CHOOSER='1'
$env:HERRIOT_DIRECTION='forward'
$env:HERRIOT_DETAIL='60'
$env:HERRIOT_EVIDENCE=(New-Item -ItemType Directory -Force 'output/darrowby-forward-60').FullName
node tools/herriot-native-check.mjs
```

Herhaal met reverse en detail 45. Deze modus vereist acceptatie van alle 56 ankers, controleert de weghoogte en bemonstert zichtbare modellen. Hij gebruikt sprongen langs de route. Voor een volledige ritcontrole blijven de twaalf bewegingen in de rijdende camera, een tweede ronde, wielcontact, prestaties en de cachecontrole bij de release apart nodig. Verwijder HERRIOT_CROSSROADS uit de omgeving voor de algemene routetest.

