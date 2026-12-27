# Audit bidons en toeschouwers — 27 december 2026

## Uitvoering

`node --test tools/supporter-route-audit.test.mjs`

Drie CPU-tests geslaagd. De eerste gebruikt de wereldgeometrie, route-runtime, getrianguleerde wegoppervlakken en plaatsingscode. Alle 54 zichtbare wereldcircuits zijn in beide richtingen onderzocht. Per richting worden maximaal de eerste drie geplande bidongroepen en drie toeschouwersgroepen bemonsterd op detail 30 en 100. De richting wordt ook gecontroleerd aan de hand van de uitgestoken arm en de positie van de bidon bij de procedurele figuur. De langshelling wordt op 20 cm rondom het geplaatste anker gemeten.

- 632 geslaagde bidoncontroles en 0 controles zonder bidonanker.
- 3.039 gecontroleerde toeschouwerankers en 12 groepscontroles zonder figuren.
- Hoogste gemeten langshelling bij een bidon 14,4%.
- Voor aansluiting van de helper ontbraken 60 bidonankers op onder meer Pine Hollow MTB en Sahara. De 12 lege publieksgroepen liggen in de Sahara.

De tweede test bouwt de native Valley- en Leckhampton-terreinmeshes en controleert de geplande toeschouwersgroepen op beide circuitvarianten. Er zijn 124 ankers in 20 controles met figuren gevonden. De hoogste lokale terreinhelling was 36,3%. Geen gemeten anker overschreed 50%. De buitenrand van de meshes gebruikt een synthetisch grof terrein als randvoorwaarde.

## Grenzen

De eerste test gebruikt voor de grond naast de weg een weggerelateerde benadering. Die controleert de plaatsingslogica en wegafstand, maar bewijst de grondhoogte buiten de twee native terreinen niet. De wegtest gebruikt de echte wegstrips zonder de volledige runtime-inrichting van kruispuntvlakken, watermaskers of GPU-scène. De test controleert procedurele armen, geen gerenderde GLB-animaties. De aantallen zijn controles en kunnen dezelfde locatie op beide detailniveaus bevatten. De audit dekt wereldcircuits en geen losse France QA-route of lokale GPX-ritten. De steekproef omvat niet elke geplande plaats op lange circuits.

Voor vrijgave blijven visuele controle van de gedetailleerde handen, schoenen en terreincontacten en de volledige water- en kruispuntcontext nodig. Er is geen browser- of GPU-controle uitgevoerd.

## Aanvulling voor zand en smalle trails

`assets/feed-edge.mjs` bemonstert voor zand de werkelijke zandhoogte en zoekt voor smalle trails de rand van de wegdriehoeken. Het trailanker staat 25 cm buiten die rand op de grond. Een hoogteverschil van meer dan 1,35 m of een lokaal hoogteverschil van meer dan 18 cm binnen 12 cm leidt tot afwijzing. Watercontrole blijft bij de plaatsingscode.

De aanvullende CPU-test controleerde 20 trail- en 20 zandankers, met beide rijrichtingen en zijden. Ook 40 ongeschikte trail-grondmetingen werden afgewezen. De drie tests slagen. De wereldroutes gebruiken de helper met meshH voor de terreinhoogte.
