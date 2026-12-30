# Native controle van James Herriot Country

## Uitvoering

De controle opent de gewone routekiezer, kiest de Grand Tour en start de
rijmodus met de testtrainer. Na het eerste stuk daadwerkelijk rijden gebruikt
de lokale testserver een vooruitspoelbediening om locaties in volgorde te
bezoeken. De beelden komen uit de WebGL-scène. De terugrit bezoekt iedere
fysieke locatie vanaf de tegenovergestelde aanrijrichting, ook wanneer een
ronde dezelfde weg twee keer gebruikt.

De volledige Grand Tour is in versie `1.20261230.07` in beide richtingen
gecontroleerd. De Yorkshire-code is in de gecombineerde versie
`1.20261230.09` gelijk gebleven. Op die versie zijn de aanvullende locaties
en de Swaledale-ronde afzonderlijk gecontroleerd.

## Terrein en plaatsing

- De Grand Tour bevat 34 geplande fysieke locaties. De volledige en
  aanvullende controles vinden alle 34 vanuit beide aanrijrichtingen met
  geldig grondcontact. Voor de twaalf hoofdlocaties en zeven aanvullende
  locaties zijn zowel de nabije als de verre detailstand gemeten.
- Voor de hoofdlocaties worden nabij- en verre detailstanden gecontroleerd.
  Een model telt pas mee als er meshes zijn en de gemeten grondafstand
  maximaal 0,5 m bedraagt. Bij bruggen worden beide landhoofden gemeten met
  een tolerantie van 2,5 m.
- De wegcontrole meet het midden en beide randen van de rijoppervlakken.
  In beide Grand Tour-richtingen werd geen terrein boven het wegdek
  aangetroffen bij de grens van 0,15 m. De grootste gemeten afwijking
  (terrein minus wegdek) was ongeveer −0,108 m.
- De scène bevat twee beekovergangen en acht terreinaanpassingen. De vijf
  vervangende terreinvlakken bevatten samen 157.381 punten.
- De afzonderlijke Swaledale-controle bestrijkt onder meer de Buttertubs,
  de stenen muur en de heide. De route gebruikt dezelfde fysieke object-ID's
  als de Grand Tour waar de wegen samenvallen. De vijf extra locaties zijn
  in beide richtingen op beide detailniveaus gemeten.

## Beeldbeoordeling

De WebGL-beelden zijn bekeken voor de Drovers, het plein van Darrowby,
Skeldale, de boerderij, de beek en de herberg bij Tan Hill. De herberg en
boerderijen hebben bredere terreinovergangen bij hun erven. De beelden
tonen het ontworpen landschap vanaf de fiets. De lage heuvels en de
verre horizon blijven vereenvoudigd.

De routes zijn virtueel ontworpen. Afstanden, hoogtes en gebouwen zijn
geen landmeetkundige reconstructie van Yorkshire. De test gebruikt een
softwarematige Chrome-renderer en een testtrainer. Een volledige rit met
fysieke trainer is hiermee niet gecontroleerd.

## Cache en regressies

De cachecontrole gebruikt één Chrome-profiel voor de overgang van
`1.20261230.05` met service worker 520 naar `1.20261230.09` met 524. De
nieuwe worker nam de tab over en de routecatalogus bevatte de Grand Tour.
De allowlist-build is uitgevoerd. Alle 68 gerichte tests slaagden.

De bredere vergelijking omvatte 92 testbestanden. Daarin waren 69
foutmeldingen aanwezig. Dezelfde combinaties van testnaam en bestand
kwamen voor in de vergeleken basis `b434`. De brede suite is dus niet
foutloos. Build-tests die de publieke uitvoermap verwijderen zijn buiten
deze vergelijking gehouden.

## Herhalen

Na `node tools/build-netlify.cjs` kan men vanuit
`output/netlify-public` `node ../../tools/herriot-native-check.mjs`
uitvoeren. Stel `HERRIOT_EVIDENCE` in op een bestaande lokale map om
beelden en het rapport vast te leggen. Met `HERRIOT_ROUTE=swaledale`
wordt de andere ronde gecontroleerd. `HERRIOT_SITE_FILTER` beperkt de
locaties en `HERRIOT_REQUIRE_SITES` vereist voor die locaties beide
detailstanden. De objectdekking staat in
[`james-herriot-coverage.md`](james-herriot-coverage.md).

Het overzicht kan uit meerdere afgeronde rapporten worden opgebouwd met
`node tools/herriot-coverage.mjs <grand-tour.json> docs/james-herriot-coverage.md <aanvullend.json> <swaledale.json> <buttertubs.json>`.
De ruwe rapporten en beelden worden niet in de repository opgenomen.
