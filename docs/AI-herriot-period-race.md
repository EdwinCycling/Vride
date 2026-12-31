# Herriot 1940 — historische koersobjecten (bibliotheekuitbreiding)

**Status:** centrale, procedurele objecten; nog geen koppeling aan een rit of plaatsingsplanner. Het bestaande 111-objectenmanifest, de modellen, `ride.html`, routes, cache en versienummer blijven ongewijzigd. De afzonderlijke uitbreiding bevat **8 nieuwe voorwerpen en één adapter naar bestaande bewoners**. Deze mag na onafhankelijke beoordeling, terreinmeting en native beeldcontrole gebruikt worden door de eigenaar van de routeplanner.

## Historisch kader

- British Cycling beschrijft Percy Stallards doorbraak van 1942; vóór die tijd was een openbare massastart op de weg niet de normale Britse koersvorm. De voorganger van Cycling Time Trials organiseerde de individuele rit tegen de klok juist discreet. Zie [British Cycling, formation history](https://www.britishcycling.org.uk/search/article/bc-50th-The-Story-behind-British-Cyclings-formation) en [Cycling Time Trials, geschiedenis](https://www.cyclingtimetrials.org.uk/cms/ctt/history-of-cycling-time-trials). De [City of Wolverhampton/archiefdienst](https://www.wolverhampton.gov.uk/news/cyclists-get-gear-hero-percy-stallard) bevestigt 1942.
- Historic England documenteert de verwijdering/het onleesbaar maken van Britse openbare mijlstenen vanaf 30 mei 1940; zie [Pelynt milestone, historisch verslag](https://historicengland.org.uk/listing/the-list/list-entry/1396213). Een hedendaagse koerskilometerteller, openbare richting- of afstandsborden horen daarom niet standaard in een 1940-dorp. De incidentele bordjes zijn tijdelijke **imperiale** aanduidingen op een besloten clubterrein; de rit-UI mag metrisch blijven.
- Britse fietsadvertenties rond 1930 zijn gedocumenteerd in de [Science Museum Group, affiches rond 1930](https://collection.sciencemuseumgroup.org.uk/objects/co65227/posters-for-bsa-and-vindec-cycles) en [letterpress kaarten en handbills uit de Sunbeam-periode](https://collection.sciencemuseumgroup.org.uk/objects/co440226/two-letterpress-items-for-pay-as-you-ride-sunbeam-cycles). De nieuwe bescheiden club-, reparatie- en theeborden zijn eigen teksten en vormen, geen reproductie van een merk, beeld of affiche. Kleding blijft uit onze al bestaande 1940-bewonersbibliotheek.

De nieuwe vormen (hout, touw, linnen, gedekte verf, letterdrukachtige typografie) zijn een eigen periode-geïnspireerd ontwerp, niet de bewering dat een bepaalde historische Yorkshire-wedstrijd deze borden of finishconstructie werkelijk bezat. De gesloten evenementenscène is **fictief, opt-in**. Nooit op elke historische route een massakoers/finishboog plaatsen. Een echte openbare 1940-rit blijft doorgaans stil en landschappelijk; alleen duidelijk goedgekeurde discrete tijdwaarneming op eigen terrein kan het beeld aanvullen.

## Bestanden en API

- `assets/landscape-objects/herriot/period-race.mjs`: gedeeld objectkit, stable ID's en bron-contextpredicaat.
- `assets/landscape-objects/herriot/period-race-manifest.json`: werkelijk gemeten geometrie, vaste envelope, kosten, LOD, toegestane evenementmodi, veiligheidsvelden en afhankelijkheden. Afzonderlijke uitbreiding; **geen** kunstmatige verhoging van de oude 111-telling.
- `tools/build-herriot-period-race-manifest.mjs`: produceert de manifestgegevens vanuit de echte CPU-meshes. Draai `node tools/build-herriot-period-race-manifest.mjs --check` om te verifiëren.
- `tools/herriot-period-race.test.mjs`: `node --test tools/herriot-period-race.test.mjs`.
- `tools/herriot-period-race-preview.html`: los objectproefbeeld op fictieve vlakke ondergrond (niet runtime). Vanaf lokale server `/tools/herriot-period-race-preview.html?view=closed&t=3`, `?view=timekeeper`, `?view=detail&object=raceFinishCloth`, `?view=detail&object=raceSpectator&variant=2&wardrobe=1`, optioneel `&lod=far`. De testfixture is geen bewezen rit of echte wedstrijd; de browsercontrole is nog open.

```js
import {createHerriotPeriodRaceKit,periodRaceManifestURL,periodRaceAssetAllowed,periodDistanceMarkers} from './period-race.mjs';
// Gebruik de bestaande kitinstantie van hetzelfde regio/route-owner:
const historicalRace = createHerriotPeriodRaceKit({herriotKit: existingHerriotKit});
const catalogue = await fetch(periodRaceManifestURL).then(r=>r.json());
const context = {year:1940,region:'yorkshire-dales',eventApproved:true,eventType:'individual-time-trial',offRoad:true};
// Pas deze context uitsluitend toe NA bronstation, fysieke edge, geometrie en bestaande objectreserveringen.
const id='yorkshire.1940.raceSpectator';
if(periodRaceAssetAllowed(id,context)) {
  const model=await historicalRace.make(id,{context,seed:physicalAnchorKey,variant:0,wardrobeVariant:1,lod:'near'});
  // Positie/yaw buiten de rijbaan, daadwerkelijke voetcontacten en swept clearance door owner meten.
  // model.userData.update(seconds,0,'spectate');  // geen translatie, niet op de fietsroute bewegen
}
// Gebruik dispose uitsluitend wanneer de uitbreiding verdwijnt; de caller bezit de bestaande Herriot kit.
```

`periodRaceAssetAllowed` is een **fail-closed contextcontrole**, geen toestemming voor een fysieke plaatsing. `make` weigert ongeldige regio/jaar/goedkeuring, onbekend model, onjuiste eventmodus, ontbrekende offRoad of vereiste gesloten site, onjuiste numerieke variant en onnauwkeurig mijlbord. Rijders met gemengd historisch/modern traject houden hun bestaande moderne routeplans buiten de **fysieke** historische edge. Behoud eventstations, rondes, timing en UI; verander nooit routegeometrie voor aankleding. De planner moet via dezelfde centrale objectindex atomair reserveren, op werkelijke terreincontacten, bestaande objecten, weg, ramen/deuren, water, zicht en aansluiting; nooit een model forceren. Gebruik alleen de historische dressing in goedgekeurde specifieke eventzones, niet als vervanging voor het dorpsleven.

## Objecten

Alle ID's krijgen `yorkshire.1940.` ervoor. Varianten 0–3 kiezen gedekte bestaande kleurstijl. Afmetingen zijn maximaal gereserveerde lokale envelope (m); exacte AABB en kosten staan in manifest (maximale CPU gemeten waarden over beide LOD's en alle varianten).

| ID | Gebruik | Context | nabij/verberg (m) | nabij / veraf maximum driehoeken |
|---|---|---|---:|---:|
| `raceStartBoard` | klein houten geverfd START-bord bij tijdwaarnemer | TT/gesloten, van de weg af | 88/145 | 194 / 96 |
| `raceFinishBoard` | FINISH-bord bij tijdwaarnemer | TT/gesloten, van de weg af | 88/145 | 194 / 96 |
| `raceMileBoard` | tijdelijke imperiale afstanden | gesloten clubsite, van de weg af | 88/145 | 194 / 96 |
| `raceRopeBarrier` | lokaal touw en houten palen, doorhang | TT/gesloten, langs berm | 45/125 | 1.040 / 152 |
| `raceTimberBarrier` | eenvoudige houten staanders, steunvoeten en twee rails | gesloten clubsite, langs berm | 55/145 | 264 / 136 |
| `raceClubNotice` | eigen Club/Tea/Cycle Repair/Timekeeper-tekst | goedgekeurd privaat erf | 70/145 | 194 / 96 |
| `raceBunting` | kort gedekt stoffen vlaggenkoord | gesloten clubsite, nooit over open weg | 46/140 | 362 / 236 |
| `raceFinishCloth` | houten overspanning met geweven FINISH-doek | **uitsluitend fictief gesloten clubterrein** | 130/280 | 1.448 / 216 |
| `raceSpectator` | bestaande visitor/resident/farmer/farmwife met lokale zwaai | TT/gesloten, achter veilige rand | 32/110 | 2740 / 604 |

Mile marker input is metrisch `distanceMetres`, maar de werkelijke fysieke afstand moet (max 0,5 m verschil) een van `periodDistanceMarkers()` zijn: 100 yds = 91,44 m; 220 yds = 201,168 m; ¼ mi = 402,336 m; ½ mi = 804,672 m; 1–5 mi = 1609,344 m × n. Onjuiste 1/3/5-km waarden worden geweigerd in plaats van verkeerd gerelabeld. Geen advertentie naast elke km, geen permanente mijlsteen, geen moderne vlag/raceboog/merk.

### Overspanning als apart eigenaarstype

De gewone `planHerriot` grondvoetplanner mag **geen** `raceFinishCloth` monteren (`genericRoadsidePlacement=false`). Het volledige grondprojectievlak is bewust conservatief opgenomen; een aparte span-adapter meet en reserveert beide voeten in twee disjuncte steunvakken, niet willekeurig over asfalt. Gemeten 7,60 m vrije breedte en 4,82 m minimale lokale doorrijhoogte; meegeleverde steunvakken X = -4,160..-3,800 m en +3,800..+4,160 m, Z = ±0,76 m. Max hoogteverschil tussen werkelijk gemeten grondsteunpunten 0,03 m; extra vrije marge minimaal 0,35 m per kant (max 6,90 m rechte vrije rijstrookbreedte; boog of dek kan een verder kleinere breedte eisen). Meet de **hele** road envelope over de Z-diepte, top en eventuele oevers, controleer zicht, geen kabels onder de minimale vrije hoogte, behoud 1,5 m waar voetgangers achter de afzetting bewegen. In een bocht, op ongelijk terrein, brug, dorpstraat zonder ruimte of publieke route: niet plaatsen. Alleen bestaand veilig gesloten evenement waar het fabelachtige lint past. Alternatief is een klein vrijstaand finishbord, geen automatische onveilige overspanning. Het linnen heeft een vaste gemodelleerde lichte doorhang; windanimatie is niet toegevoegd.

### Toeschouwers

`raceSpectator` is **geen nieuwe bewonersmesh**: de adapter roept exact `existingHerriotKit.make(rol)` aan. Variant 0–3 kiest rol visitor/resident/farmer/farmwife; onafhankelijke 0–3 `wardrobeVariant` kiest een bestaande historische outfit (16 combinaties). Geen moderne sponsor-/sportkleding, geen nieuwe scripts voor rondjes of GPS. Eén eigen deterministische fase voegt in near LOD nu en dan een korte zwaai toe aan bestaande `ResidentArm_`-pivots; oorspronkelijke adem/head/rest blijft behouden, far LOD heeft alleen bestaande head/rest, geen extra arm-meshes. `update(seconds, distance, 'spectate')` negeert de afstand (nooit de weg oplopen), blijft idempotent bij gelijke tijd, herinstantiëring en herhaalde rondes. `rest` behoudt standaard bewonersanimatie. Draai het lichaam naar het publiekspunt/de rit, maar reserveer de volledige 2,28 × 1,45 × 2,13 m clearance, plus minimaal 1,5 m vrije ruimte tot de werkelijk gemeten weg en veilige buffer vóór enig object. Crowd-near groepen uitsluitend achter rail/touw waar veilig; geen blanket tientallen bewoners op elke pas.

## Verificatie en beperkingen

7 CPU-testgroepen dekken: stable ID's + oude 111 ongemoeid; fail-closed historisch contextcontract; juiste imperiale afstanden; 4 varianten × near/far van alle statische objecten, werkelijk gemeten bounds/triangles/draws/geometrie sharing; fysieke poortvertices inclusief bodemsteunen, vrije middenruimte en minimaal 4,82 m hoog; 16 bestaande actor-outfits × beide LOD's, 0–60 s in stappen van 0,25 s plus tijdsprong, exacte gedeelde geometrieën/geen translatie/seed replay en kosten; dispose en eigenaarschap. Geometrie CPU, geen FPS- of fotorealismeclaim, geen native rit getest. Het losse previewbestand maakt latere echte WebGL-rastercontrole mogelijk; de centrale planner-eigenaar controleert daarna echte F/R ritten, botsingen, plaatsing tegen de bestaande index en timing. Niet melden dat de nieuwe 9 assets al op routes gebruikt of gepubliceerd zijn.
