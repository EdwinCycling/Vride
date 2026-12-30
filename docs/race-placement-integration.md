# Integratie koersobjecten, dorpsobjecten en routeleven

Deze kandidaat combineert de bestaande planners en de nieuwste gecontroleerde main
(c654f92e8bfbfe340ef1c3ef547582a1d68e3760) op één gedeelde plaatsingsengine.

## Werking

- RacePlacement gebruikt de route-, ronde-, klim-, sprint- en finishstations. De
  richting, variant, seizoenscontext en rondekeuze maken deel uit van de plannen.
  Een vrije rit zonder wedstrijddoel krijgt geen finishboog.
- VillagePlacement werkt in bronsegmenten en fysieke coördinaten. Hetzelfde
  dorpsplan blijft bij omkeren en volgende rondes behouden. Een parasol vereist een
  bestaande tafel. Gebouwen en toegangspaden worden gereserveerd.
- RouteLifePlacement gebruikt bevestigde landschapscontext. Lange stukken blijven
  vrij. De speciale juryopstelling met drie teckels komt hoogstens eenmaal per rit
  voor en staat achter het eigen hek.
- De gedeelde index controleert grondcontact, helling, water, zichtlijnen, vrije
  weg- en loopruimte en bestaande geometrie. Ongeschikte plekken worden overgeslagen.
  Hekken volgen de lokale helling. Objecten worden alleen binnen bereik en beeldveld
  opgebouwd. Detailstanden delen object-ID's, animatiezaden en finishId.
- De bestaande spectator- en wildlife-studio's leveren de modellen. Sponsoruitingen
  blijven neutraal met vRide en COURSE. De aangeleverde sponsoratlas blijft buiten
  het openbare buildresultaat zolang de rechten niet zijn bevestigd.
- De verfijnde studio's uit de featurebranch behouden individuele ritmes, vacht- en
  kledingafwerkingen. Routeleven gebruikt gedeelde oppervlaktematerialen met het
  oorspronkelijke finishId-attribuut op de samengevoegde geometrie.
- Besluiten worden per route, richting en variant lokaal bewaard. De serviceworker
  is vernieuwd en laadt de plaatsingsmodules opnieuw.

## Gerichte controle

De tests gebruiken echte routeprofielen met geprojecteerd testterrein voor
Stelvio, Track One en Greenfell heen en terug. De vlakke en gecombineerde routes
worden ook over twee rondes gecontroleerd. De terrein-, bos-, veld-, pas-,
evenement-, dorps-, terras- en zichtlijngevallen hebben aanvullende fixtures.
De streamtests controleren detailstanden, beeldveld, identiteit en opruimen.

    node --test tools/placement-integration.test.mjs tools/placement-geometry.test.mjs tools/placement-routes.test.mjs tools/placement-stream.test.mjs tools/race-placement.test.mjs tools/village-kit.test.mjs tools/route-life.test.mjs tools/roadside-detail.test.mjs tools/spectator-studio.test.mjs tools/wildlife-studio.test.mjs
    node tools/ventoux/verify_runtime.mjs
    node tools/build-netlify.cjs

## Controlebeelden

Dit zijn Blender-renders van de door de planners gekozen objecten op testterrein.
De routes volgen de bestaande profielen. Het landschap en de camerastandpunten
zijn proefopstellingen. De dorps- en terrasondergrond is synthetisch. Deze beelden
zijn geen screenshots van een volledige browserrit.

| Situatie | Beeld |
| --- | --- |
| Bergfinish | [Stelvio](placement-evidence/tt-stelvio-pass.png) |
| Vlak, tweede ronde | [Track One](placement-evidence/track-one.png) |
| Gecombineerd, heen | [Greenfell](placement-evidence/greenfell-alpine-valley.png) |
| Gecombineerd, terug | [Greenfell terug](placement-evidence/greenfell-alpine-valley-reverse.png) |
| Dorp en terras | [Contextproef](placement-evidence/village-terrace.png) |

[Plaatsingsrapport](placement-evidence/placement-report.json) bevat de geselecteerde
object-ID's, stations, zaden en afwijzingsredenen voor de previews.

Herstellen van de proefbeelden vereist Node.js en Blender. De tweede opdracht
gebruikt de geïnstalleerde Blender-executable.

    node tools/render-placement-evidence.mjs C:\workspace\vride-placement-evidence
    blender --background --factory-startup --threads 8 --python-exit-code 1 --python tools/render-placement-evidence.py -- C:\workspace\vride-placement-evidence docs/placement-evidence

## Vrijgave

De kandidaat is gereed voor controle van de geïntegreerde rijbeelden door Eddy.
Controleer beide detailstanden, richting en tweede ronde in de browser. Publicatie
naar main en Netlify volgt na akkoord op die beelden.
