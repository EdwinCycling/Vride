# Vride analyse — takenlijst

## Code en archief

- [x] GitHub-refs en lokale geschiedenis controleren. De Strava-wijziging op de featurebranch zit via een eerdere integratie in main. De lokale analysebranch bevat ook latere wijzigingen.
- [x] Gedeelde periode- en rittypefilters behouden wanneer de periode verandert. De dubbele bronkeuze verwijderen en actieve filters zichtbaar maken.
- [x] De algemene archiefmelding vervangen door een niet-modale status met herlaadknop bij een echte leesfout.
- [x] Jaren, paginering en ritselecties controleren met de bestaande archieflader en analysetests.
- [x] Het verschil per Strava-ID controleren. De geladen accountgegevens bevatten 1.755 overeenkomende Strava-ritten en twee vRide-ritten. OrangeStats bevat 1.770 unieke fietsritten, waarvan 15 ontbreken in het geladen Strava-archief. De lokale lijst staat in `.vride-local/analysis-archive-differences.csv`.

## Interface

- [x] Tijdlabels leesbaar maken en kilometers als gehele getallen op grafiekassen tonen.
- [x] Datadekking uitlijnen en meetentiteiten benoemen.
- [x] Jaarvoortgang over de volle breedte met maanddetails tonen.
- [x] Activiteit per kalenderperiode afstemmen op de selectie, met interne scroll boven 24 items.
- [x] Dubbele rittypen op Totalen & trends verwijderen.
- [x] Kalender contrastrijker maken en vorige/volgende maand toevoegen.
- [x] Hoogste waarde per periodevergelijking markeren. Gelijke en ontbrekende waarden blijven ongemarkeerd.
- [x] Week- en maandtrends voorzien van y-as, waarden en legenda.
- [x] Ritanalyse duidelijker vormgeven, datum en seizoenscontext toevoegen, lege profielen uitleggen en permanente opslagmelding weghalen.
- [x] Zoeken op emoji en invoegen via een keuzemenu ondersteunen.
- [x] Vermogens- en hartslagverloop verbeteren en dubbele datadekking op andere pagina's weghalen.
- [x] Recordverdeling leesbaar maken en Eddington een eigen pagina met brede grafieken geven.
- [x] Uitleggen waarom de keuzelijst voor gemeten intervallen alleen ritten met oorspronkelijke meetreeksen bevat.
- [x] Uitleg over eigen gegevens via een informatiemenu aanbieden. Volledige ritgeschiedenis biedt ook ritbeheer en verwijdering.
- [x] Weerinformatie in een venster tonen en een lege buitenritkeuze verklaren.
- [x] Buitenritten doorzoekbaar maken en een eigen origineel GPS-bestand tijdelijk lokaal aan een geselecteerde Strava-rit koppelen voor de weerzoekopdracht.

## Gegevens en functies

- [x] Klimrecords toevoegen voor geverifieerde, aaneengesloten hoogte- en afstandsmetingen.
- [x] Jaarprognose toevoegen met expliciete schatting en methode.
- [x] Wereldwijd historisch weer onderzoeken. Regionale stationsmetingen blijven gescheiden van optionele ERA5-modelschattingen met toestemming.
- [x] Optionele wereldwijde NOAA GHCNh-stationszoeker toevoegen. Beschikbaarheid verschilt per locatie, periode en kwaliteitscode. Zie [werking en privacy](analysis-weather-noaa.md).
- [x] Alle OrangeStats-tabbladen op koppen en voorbeeldrijen vergelijken en verschillen vastleggen in [de audit](orangestats-vride-audit.md).
- [x] Gerichte tests en lokale browsercontrole uitvoeren.
- [ ] Productie publiceren en een volledige live synchronisatie controleren. Hiervoor is afzonderlijke toestemming en controle van de toepasselijke Strava-voorwaarden nodig.

## Uitgangspunten

Geen meetwaarden of GPS-punten verzinnen. Analyses blijven binnen het eigen account. Externe weerverzoeken vereisen een afzonderlijke keuze en toestemming. Gedeelde periode- en rittypefilters blijven behouden.

## Aanvullende review en OrangeStats, 24 december 2026

- [x] Activiteit per kalenderperiode standaard op nieuwste datum sorteren en een sortering op hoogste waarde aanbieden.
- [x] Het roadmap-paneel verwijderen. Datadekking blijft op de eigen pagina.
- [x] Volledige ritgeschiedenis hernoemen naar Ritten beheren. Zoeken en metriekfilters blijven bij Zoek een rit, verwijderen staat bij Ritten beheren.
- [x] Ruimte rond de sensorkeuze Aantal ritten / Aandeel per type toevoegen.
- [x] Bij Klimrecords en Gemeten beste prestaties de dekking van originele detailreeksen tonen. Klimrijkste hele ritten krijgen een aparte lijst op basis van samenvattingen.
- [x] Top 10, Speedy 100, Max en SKC toevoegen onder Analyse. De gedeelde periode- en rittypefilters blijven gelden.
- [x] Indiana Jones toevoegen met eigen GPS-indices, chronologische bezoeken, puntenregels, tegelweergave en verbonden gebieden. Groepsgrootte blijft onbekend zonder registratie of expliciete aanname.
- [x] OrangeStats Apps Script alleen-lezen bekeken voor weer, omgekeerde geocodering, Indiana Jones en OrangeHill. Verschillen en vervolgwerk staan in [de audit](orangestats-vride-audit.md).
- [x] Lokale browsercontrole van de nieuwe tabs, ritbeheer, gedeelde filters en sortering uitgevoerd. De accountweergave liet 1.757 ritten zien.
- [ ] Originele GPS-indices van het volledige eigen account in de live omgeving controleren. De geïndexeerde GPS-dekking en de werkelijke Indiana-uitkomst zijn nog niet vastgesteld.
- [ ] Historische groepsgrootte, PR's, kudos, suffer score, gewicht en complete weerswaarden uit de oorspronkelijke bronnen verifiëren en waar gewenst in een expliciete import opnemen.
- [ ] OrangeHill-herkenning, herhaalde klimsegmenten en de Excel/Apps Script-regels vergelijken op dezelfde oorspronkelijke ritbestanden.
- [ ] Productie publiceren en live synchronisatie controleren na afzonderlijke toestemming.

## Geografie en uitgebreide verwerking

- [x] Lokale reverse geocoding met BAG, GeoNames en Natural Earth toevoegen aan Geografie & plaatsen.
- [x] Achtergrondberekening voor gekoppelde originele GPS, met accountgebonden lokale labels, broncontrole en wisfunctie.
- [x] Tijdelijke plaatsbepaling voor de start en finish van één eigen Strava-rit toevoegen.
- [x] Eigen originele bestanden ook eenduidig koppelen aan gesynchroniseerde Strava-samenvattingen voor het GPS-archief.
- [x] Uitgebreide Strava-meetreeksen in begrensde reeksen verwerken voor vermogens-, afstands- en klimoverzichten.
- [x] Gerichte tests en synthetische browsercontrole uitvoeren.
- [ ] Werkelijke GPS-dekking en live Strava-verbinding controleren in het eigen account.
- [ ] Herhaalde heuvels over meerdere ritten herkennen en losse klimsegmenten vergelijken met OrangeStats.
