# Eddy • Bomen en routeobjecten • 27 december 2026

## Eerste opdracht — boomhoogtes en soorten op alle routes

Openstaand voor Eddy. Werk vanaf GitHub main met minimaal Vride 1.20261227.04. Controleer eerst git fetch origin main en behoud wijzigingen van andere bouwers. Een bestaande route kan al eigen handgemaakte bomen hebben.

1. Inventariseer per route de gebruikte laag, soorten, hoogtes en herkomst. Begin met World Map plus zijpaden en de gesimuleerde routes, daarna de native routes, klimritten en gedeelde standaardscènes. Noteer uitzonderingen en behandel privé- en HOLD-routes apart.
2. Gebruik de hoogte uit de bron waar beschikbaar. Voeg anders stabiele variatie per plantplek toe, bijvoorbeeld jong 3–6 m, middelgroot 7–12 m en volwassen 13–22 m. Dit zijn startwaarden. Stem ze af op soort en regio. Gebruik een vaste seed van segment en wereldpositie. Houd boomhoogte en breedte gelijk bij het wisselen van detail en rijrichting.
3. Maak aparte silhouetten voor spar, den, lariks, eik, berk, populier en cipres. Kies per streek, hoogte en bodem. Vermijd één schaal voor alle bomen, willekeur per frame, dubbele stammen en bomen boven de lokale boomgrens. Behoud brongebonden bossen en bestaande uitsluitingszones.
4. Registreer elke geplaatste boom eenmaal bij nearTreeLOD.addEntry met mesh, index, worldPosition, width, height, rotation en sourceKind. Geef bij tegels wereldcoördinaten door, geen lokale matrixpositie. De bestaande soorten zijn exact-pine, exact-broadleaf en exact-cypress. Breid bij nieuwe soorten ook geometrie, materiaal, voorladen en tests uit in assets/near-tree-lod.mjs. Geef tijdelijke lagen een owner en roep removeOwner aan bij verwijderen.
5. Controleer per route in beide richtingen de stamvoet, de volledige kroon en de afstand tot weg, brug, tunnel, water, huizen en zichtlijnen. Test detail 30 → 55 → 85 → 90 → 100 → 30, inclusief wisselen tijdens het laden. Bewaar per route dezelfde camera voor en na, de hoogteverdeling, soorten, aantallen, frametijd en driehoeken. Behoud het bestaande budget van 180.000 driehoeken voor de nabije bomen. Gebruik geen tweede bos boven op bestaande bomen.

## Overige objecten toepassen

- Voor vaste groepen in ride.html registreer je eenmalig roadsideDetail.add(mesh,kind). Kies rock, cluster, shrub, flower, post of reflector. Voor de generieke gesimuleerde routes zijn stone en scrub gekoppeld aan hun eigen basiskleuren. Niet opnieuw registreren in de renderlus.
- Gebruik voor gras en schors roadsideDetail.bind(material,'grass') en roadsideDetail.bind(material,'bark') met bestaande basisteksturen. Gebruik verschillende materialen voor verschillende functies. De nieuwe fototexturen laden vanaf 90. Zie [bronnen en Blender-recept](verge-materials.md).
- Hergebruik createRoadsideLife en bestaande trajecten voor publiek en dieren. Houd kruisingen, timing, watercontroles en wegafstand intact. De eenvoudige modellen blijven nodig wanneer een geanimeerd model nog laadt.
- Controleer na aanpassingen de toepasselijke routeproeven en node --test tools/near-tree-lod.test.mjs tools/roadside-detail.test.mjs tools/ride-roadside-life.test.mjs tools/simulated-france-forest.test.mjs. Bouw met node tools/build-netlify.cjs. Lever het routeoverzicht en bewijs per route bij je wijziging.
