# Wegkruisingen en virtuele verbindingen · 1.20261217.03

Voor de getekende wereldkaart. De basis is de live versie `13518b9b`, niet een kopie van een andere omgeving. De officiële routes, GPX-bronnen, afstanden, hoogtes, trainer en wedstrijdlogica zijn geen onderdeel van deze wijziging.

## Kruisingen

- Bay, Alpine en Hill: de armen waaieren uit, markering houdt vóór het knooppunt op en de buitenranden lopen terug naar de juiste weg. Waar armen op gelijke hoogte samenkomen, ligt er één asfalttoplaag: dezelfde grenzen worden gebruikt voor de tekening en de banden. Op 17 m vanaf de kern is de kleinste hartlijnafstand bij Bay 2,50 → 10,45 m; bij Alpine 5,80 → 7,99 m en bij Hill 4,59 → 11,72 m. De oorspronkelijke afslagen, rijrichtingen en keuzeknoppen blijven beschikbaar.
- Pine, Coast, twee Vlaamse knooppunten en Pienza: korte, gelijkvloerse overgangen naar grind, zand of asfalt waar die wegen werkelijk bij elkaar horen. Het hoogtecorrectievlak verandert niet de GPX-simulatie of weerstand. Onder meer de bijna boven elkaar liggende wegvlakken aan de Pienza-aanloop zijn lokaal uit het rijvlak gehaald. Voor de korte linkerschouder voorbij de aansluitplaat is de bestaande GPX-weg het laag-eigendom en daardoor ook het echte contactvlak.
- Pienza–Leuven gaat buiten de Stelvio-lus om. De twee kruisvlakken waarbij de niet-opgenomen verbinding over de Stelvio-terugweg lag, zijn verdwenen. Getekende lengte 7,06 → 6,68 km, **meetafstand blijft 7,056 km**. Bij m115286 van Grand Tour Total liep de oude fiets 27/37 cm onder het kruisende asfalt; na de wijziging raakten de banden alleen het bestemde wegdek (+8 mm geometrische renderafstand).
- De echte hoge Borderlands-kruising (~12,19 m tussen de getekende bronwegen) en de twee houten dekken van Pine Hollow blijven onaangetast. Apart daarvan blijft in de laatste circa 20 m van de synthetische Borderlands-sluiting één al bestaand hoogtegescheiden kruisvlak (~4,8 m tussen de wegdekken). Dat is geen samenvallend asfalt op bandhoogte. Het vrije hertraceringsgebied gaf daar geen oplossing zonder het opgenomen tracé, eindpunt of de helling sterk aan te tasten. De bovenste weg leest hier nu als een korte brug, met zichtbaar dek, leuningen en twee landhoofden buiten de lagere weg. De gemeten onderdoor-exemplaren bleven vrij, met minimaal 4,03 m berekende doorrijhoogte onder het nieuwe dek en ruim 6 m van ieder landhoofd tot de lagere middenlijn.

## Langste vrijwel rechte span per gemeten verbinding

Gebaseerd op het getekende tracé: afstanden langs de weg, gehele span binnen 2,5 m van zijn koorde en de heading over ca. 10 m binnen 4°. Alleen aangewezen synthetische stukken krijgen bochten. Een bronnenrit mag recht blijven waar dat bij de werkelijke weg hoort.

| Verbinding | Live vóór | Kandidaat |
| --- | ---: | ---: |
| Sluitstuk Borderlands | 3.648 m | 999 m |
| Sluitstuk Vlaanderens Mooiste | 1.771 m | 418 m |
| Bay–Alpine | 1.569 m | 300 m |
| Alpine–Stelvio | 1.407 m | 209 m |
| Pienza–Leuven | 809 m | 679 m |
| Hill–Bay | 778 m | 240 m |
| Alpine–Track | 654 m | 170 m |
| Bay–Coast | 620 m | 260 m |
| Stelvio–Hill | 539 m | 289 m |
| Pine–Hill | 360 m | 270 m |
| Bay–Pine | 299 m | 219 m |
| Sluitstuk Leuven | 58 m | 39 m |

## Hoe gecontroleerd

- `node tools/audit-ride-surface.mjs`: alle 27 circuits plus 14 tijdritten, 1.744,74 routekilometer en 299.518 posities. 1.266.474 combinaties van positie en rijstrook: nul ontbrekende rijvlakken, nul ontbrekende twee-wielsteun. Maximale berekende hoogteafwijking 4,56 cm in Grand Tour Total; de grootste stap op 1 cm vóór/na een knooppunt is 2,20 cm, inclusief afgelegde afstand. Numerieke kaarttest, niet een browseropname van elke meter.
- `node tools/audit-world-crossings.mjs`: de uiteindelijke fysiek getekende driehoeken, ~1,18 miljoen posities × strooktoetsen over het netwerk. Rapporteert vreemd wegdek op 0,10–1,65 m boven de rijlijn. Een gedocumenteerde aansluiting kan lokaal maximaal 0,24 m verschillen. Niet bedoeld om legitieme hogere viaducten af te keuren. Gemeten 12 plekken/47 signalen → nul.
- Logische vergelijking met live: alle 41 routeafstanden, GPX- en rijhoogteprofielen, wedstrijdinvoer, virtuele FTMS-opdrachten en routekeuzes exact gelijk. De onafhankelijke vergelijking gebruikte 628.336 hoogte- en hellingproeven, 1.323 aanvullende rijstappen en zeven afslag-/omkeerproeven. Geen echte trainer gebruikt.
- Chrome/WebGL2 met lokale testtrainer: op dezelfde posities de vroegere en nieuwe beelden en fysiek bandcontact vergeleken in Bay, Pienza–Leuven, Alpine/Stelvio, Bay–Alpine en Borderlands. Bij de laatste lastige aansluiting in Pienza: 77 AI-posities en 154 echte bandstralen, inclusief de eerder foutieve linkerbaan; in Borderlands: 88 AI-posities en 176 echte bandstralen, aan beide kanten en onder de brug. Geen vreemde laag binnen rijderhoogte op de geteste banden. De beelden zijn plaatsproeven, geen continue menselijke rit of Windows-/trainertest.
- `node tools/audit-world-roadbed.mjs`: 1.419.705 controles op het vrije netwerk, nul terreinpenetraties (kleinste marge 0,597 m).
- `node --test tools/*.test.mjs tools/*.test.cjs`: 262 geslaagd; de bestaande Firestore-regeltest heeft een lokale emulator op 127.0.0.1:9099 nodig en kon hier niet starten.
- Build: `node tools/build-netlify.cjs`, versiebestand `1.20261217.03`. De vrijgave naar GitHub/Netlify hoort afzonderlijk gecontroleerd te worden.
