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
