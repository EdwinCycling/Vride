# Dales Classic · overdracht historische tijdritplaatsing

## Status

Zelfstandige CPU-planner voor `tt-herriot-dales-classic`. De planner is nog nergens geactiveerd. Geen wijzigingen aan graaf, terrein, `ride.html`, loader, versie, service worker, Strava of analyse. Er is geen GPU- of Chrome-test uitgevoerd.

De basis is GitHub `main` op `5339dfe41da955bfa493ee59e335ee6b73a2fac9` (.05). De zes nieuwe kitbestanden zijn afkomstig van `46596c059d2f287f19d7dda4c7c57d3a40f0028e`. Het periodemanifest is opnieuw uit de centrale geometrie gegenereerd. De bewoners op .05 hebben andere meshes dan bij het maken van de kit. De bijbehorende kostentabel is bijgewerkt. De kitcode en de centrale bewoners zijn ongewijzigd.

De gecompileerde tijdrit op deze basis is **21.291,340579327014 m**. De sleutel is `tt-herriot-dales-classic@herriot-dales-classic-r1-da745fb0a6fccb4c`. Start is `herriot-buttertubs` en finish is `herriot-reeth`. Lengte, finishstation en sleutel worden bij iedere nieuwe compilatie opnieuw afgeleid. Er staat geen vaste tijdritafstand in de planner.

## Plaatsingsbeleid

- Een afzonderlijk start- en finishbord bij de werkelijke timinglijn, een tijdwaarnemer uit de centrale bewoners en korte touwstukken langs de berm. Maximaal drie toeschouwers per lijn staan achter goedgekeurd touw. Bewoners bewegen ter plaatse met de gedeelde kleding en vaste zaden.
- Een clubnotice vereist een aantoonbaar particulier terrein. Zonder verificatie verschijnt geen notice. De tijdwaarnemer is een stilstaande bewoner bij de lijn, zonder afzonderlijk stopwatchmodel.
- Geen moderne raceobjecten, kilometersponsors, mijlborden, vlaggenlijn of finishoverspanning. Voor een eventuele expliciet fictieve gesloten clubwedstrijd is een afzonderlijke span-eigenaar nodig. Deze planner ondersteunt die wedstrijd niet.
- Alle kandidaten worden op de fysieke berm, andere wegen en kruispunten gemeten. Bij onzekere bodem, water, zicht, deuren, toegang, reserveringen of te steile grond wordt de kandidaat overgeslagen. De timinglijn verschuift nooit om plaats te maken.

## Integratie door de route-eigenaar

Importeer `assets/landscape-objects/herriot/period-race-placement.mjs` alleen voor deze goedgekeurde tijdrit. Voer de planner uit nadat de andere fysieke eigenaren hun reserveringen in dezelfde `ObjectIndex` hebben gezet. Geef hem geen losse index of verzonnen vrije ruimte. De actuele `createPlacementPlan` bezit de index intern, dus de integratie hoort op die plek bij de eigenaar van de coördinator.

```js
import {
  planHerriotDalesClassicPeriod, herriotPeriodRaceLod, makeHerriotPeriodRaceModel
} from './herriot/period-race-placement.mjs';

const plan = planHerriotDalesClassicPeriod({
  trial: compiledTimeTrial,            // compileWorldTimeTrial, inclusief profileLegs
  frameAt: placementFrame,            // actuele bereden contactoppervlakte
  eventApproved: true,               // uitsluitend na expliciete goedkeuring
  season,
  env: {
    index: sharedObjectIndex,
    manifest: periodRaceManifest,
    ground: meshH,                   // dezelfde zichtbare grond als de fietser
    roadDistance,                     // afstand tot alle wegkanten en kruispuntvlakken
    water,                            // false uitsluitend voor gecontroleerd droog terrein
    obstacleAt,                       // false uitsluitend als het volume vrij is
    protectedAt,                      // false uitsluitend bij vrije deuren, paden en kruispunten
    privatePremisesAt                  // optioneel, true alleen op geverifieerd privéterrein
  }
});
```

`frameAt(station)` levert `{x,y,z,yaw,halfWidth,segmentId}` in wereldmeters en gebruikt de werkelijke fysieke weg. `yaw` volgt de bestaande `placementFrame`-conventie. De planner controleert de edge tegen de gecompileerde tijdrit. `obstacleAt(x,z,lo,hi,ignore)` moet bestaande soliden controleren. `protectedAt(x,z,lo,hi,meta)` moet ook vrije toegang en kruispunten bewijzen. Onbekend betekent afwijzen. `privatePremisesAt(x,z,event)` moet voor de hele noticevoetafdruk `true` zijn.

Voeg in de stream een expliciete dispatch voor `kind === 'herriot-period-race'` toe. Kies `herriotPeriodRaceLod(item, distance, previousLod, detail)`. Een `null`-resultaat blijft uitgeladen. Gebruik bij `near` en `far` dezelfde `item`, ID en zaden. `makeHerriotPeriodRaceModel(item, periodKit, lod)` retourneert een lokaal model met identiteit en finish-ID. De stream-eigenaar zet positie, yaw en eventuele `tilt` volgens de bestaande streamconventie. Werk `model.userData.update?.(seconds)` bij. Maak `periodKit` met `createHerriotPeriodRaceKit({herriotKit: existingHerriotKit})` en laat beide levensduren bij hun eigenaar. De periodkit disposeert de gedeelde bewonerskit niet.

Neem `courseKey` op in de plaatsingscache-identiteit en herplan bij gewijzigde fysieke revisie, terrein, reserveringen of eventgoedkeuring. Laat de bestaande tijdwaarneming, finishlogica en ritdata ongemoeid. Controleer `decisions` en `items` vóór het vrijgeven.

## CPU-bewijs en open punt

```text
node --test tools/herriot-dales-classic-period-placement.test.mjs tools/herriot-period-race.test.mjs
node tools/build-herriot-period-race-manifest.mjs --check
```

De tests controleren echte gecompileerde .05-geometrie, veranderende tijdafstanden, omgekeerde testgeometrie, vrije doorgang, zicht, water, helling, bestaande reserveringen, privaat terrein, determinisme, beide LOD's en gedeelde bewoners. Op een vlakke testondergrond zijn borden, tijdwaarnemer, touw en bewegend publiek aantoonbaar plaatsbaar. Die ondergrond is uitsluitend een testfixture.

De CPU-proef met de bestaande Herriot-bronhoogte, bestaande padhoogtes, weginsnijding, beekbescherming en fysieke wegen levert op deze basis **nul goedgekeurde locaties**. De kandidaten vallen af op terreinhelling of weg-/loopruimte. Dit is een bronproef en geen meting van de volledige gerenderde `meshH` met alle scène-eigenaren. De privégrond is in deze proef niet bevestigd. Controleer daarom de echte native terrein- en objectprobes op start en finish vóór activering. Als daar geen veilige plek is, behoud de afwijzing en stem een geschikte locatie af met de terreineigenaar. Plaats niets geforceerd en verplaats de timinglijn niet.

Na toestemming voor GPU-controle volgen echte beelden van start, finish, beide bermen en de tijdritweergave. Controleer ook de herbouw na een route- of revisiewijziging en behoud van `finishId`. Geen publieke activering of deployment in deze overdracht.
