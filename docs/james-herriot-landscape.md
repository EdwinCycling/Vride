# James Herriot Country

De virtuele Yorkshire-regio bevat tien knooppunten, dertien gedeelde wegen
en zes lokale rondes in beide richtingen. De Snowridge-verbinding heeft
eveneens een heen- en tegenrichting. De routebibliotheek toont de collectie
James Herriot Country. Namen en landschapsvormen zijn geïnspireerd op
Yorkshire. De ligging, afstanden en hoogtes zijn ontworpen voor vRide en
vormen geen ingemeten reconstructie. Darrowby is fictief.

## Landschap en objecten

- `james-herriot-terrain.mjs`, `james-herriot-world.mjs` en
  `james-herriot-itineraries.mjs` delen landschap, aansluitingen, hoogtes,
  bochten en wegafwerking met de bestaande wereldgraaf.
- `james-herriot-water.mjs` maakt de beekbeddingen. De brugmodellen komen
  uit de centrale 1940-bibliotheek. Wegdek en landhoofden sluiten op elkaar aan.
- `james-herriot-pads.mjs` beschrijft de terreinaanpassingen voor
  Darrowby, twee parkeerplaatsen, de boerderijen en de herberg.
- De bibliotheek staat in `assets/landscape-objects/herriot/`. De
  plaatsingsadapter gebruikt de gedeelde index en meetmethoden van Race,
  Village en RouteLife. Fysieke locaties houden dezelfde object-ID in beide
  richtingen en bij herhaalde rondes.
- `placement-stream.mjs` bouwt zichtbare groepen met nabij- en verre
  detailstanden op aanvraag. Vaste zaden bewaren varianten en animaties.
  Een terrein-, toegang- of zichtlijnconflict leidt tot overslaan.
- De objectrechten en gedeelde bestanden staan in het bibliotheekmanifest,
  de wildlife-attributie en de bladtextuurlicentie. Zie ook
  `docs/AI-james-herriot.md`.

## Controle

Zoek in de wereldkaart op **Herriot**. De Grand Tour combineert meerdere dalen.
De route Swaledale toont de dalweg en de Buttertubs-verbinding.

    node --test tools/james-herriot-world.test.mjs tools/herriot-placement.test.mjs
    node --test tools/placement-integration.test.mjs tools/placement-geometry.test.mjs tools/placement-routes.test.mjs tools/placement-stream.test.mjs
    node tools/build-netlify.cjs

Voor de browsercontrole start men vanuit `output/netlify-public`
`node ../../tools/herriot-native-check.mjs`. Chrome moet op de
standaardlocatie staan of via `CHROME_PATH` worden ingesteld. Met
`HERRIOT_EVIDENCE` wijst men een bestaande map aan voor beeldopnamen en
het JSON-rapport. De controle start de Grand Tour via de gewone rijmodus,
controleert terreincontact en detailstanden in beide richtingen en bezoekt
de locaties in volgorde. De testserver voegt alleen voor de controle een
vooruitspoelbediening toe.

Maak daarna het overzicht van daadwerkelijk aangetroffen objecttypen met
`node tools/herriot-coverage.mjs <native-report.json> docs/james-herriot-coverage.md`.
De controle onderscheidt direct geplaatste typen, benoemde onderdelen van
scènes en typen die tijdens deze rit niet zijn aangetoond.

De cachecontrole gebruikt twee gebouwde publieke mappen en één Chrome-profiel
voor de overgang tussen de versies. Start
`node tools/herriot-cache-check.mjs <oude-public-map> <nieuwe-public-map>`.

De uitvoering en beperkingen staan in
[`james-herriot-native-review.md`](james-herriot-native-review.md).

## Integratie

De kandidaat bouwt voort op GitHub `main` bij commit `e5dd0df8` en gebruikt
versie `1.20261230.09` met service worker 524. De gedeelde plaatsingsengine
is gebaseerd op PR #30. De browsercontrole gebruikt ontworpen terreindata.
Gezamenlijke vrijgave en publicatie volgen na beoordeling van de pull request.
