# Landschap laden per routecollectie

De collecties in `assets/route-library-data.mjs` overlappen. Onderstaande controle
volgt de gedeelde laadpaden in `ride.html` en de betreffende bronbestanden.
De controle meet geen laadtijden in een browser.

| Collectie | Laadpad en resultaat |
| --- | --- |
| Vlaanderen / Flanders | Wereldroute. Het gedeelde bladerdek wordt vóór de geometrie aangevraagd. Terreingeometrie wordt lokaal opgebouwd. |
| Albulapas | Eigen native scène. Metadata en modellen starten bij selectie; terreintegels blijven afhankelijk van de positie. Ook vrije starts op een Albula-knooppunt starten de scène. |
| Mont Ventoux | Eigen native scène voor volledige ritten en deelritten. Metadata start vóór de geometrie; tegels worden tijdens het rijden gestreamd. Vrije starts op een Ventoux-knooppunt starten de scène. |
| Swift landscapes | Wereldroute met gedeelde textuur. Scène en terrein worden uit de wereldgegevens opgebouwd. |
| James Herriot Country | Wereldroute en tijdritten delen het vroege textuurpad. Plaatselijke geometrie en objecten worden uit de routegegevens opgebouwd. |
| Nederlandse kuststrook | Wereldroutes gebruiken het gedeelde pad. De gesimuleerde kustritten vragen hun eigen regio-JSON vroeg op na de index. |
| Sellaronda | Gesimuleerde ritten delen het vroege index- en regiobestand. Bronmateriaal voor terreinbedekking wordt waar geografisch passend vroeg aangevraagd. |
| La Marmotte | Gesimuleerde Franse ritten delen het vroege regiobestand. De geselecteerde D1091-corridor vraagt zijn drie bronpakketten vroeg en parallel aan. |
| Wereld · rondes en combinaties | De gedeelde textuur start voor de geometrie. Native scènes starten bij selectie van de bijbehorende route of het native startknooppunt. |
| Alpen (Franse en Italiaanse) | De Franse en Sellaronda-simulaties gebruiken hun eigen regio en passende bronmaterialen. Native Albulapas en Ventoux volgen hun eigen laadpad. |
| Specials | Wereldroutes gebruiken de gedeelde textuur voor zover van toepassing. Onderwater-, jungle- en fjordscènes hebben eigen grotendeels procedurele opbouw. De gedeelde atlas wordt daar niet geforceerd. |
| Gravel en MTB | Overlappende collectie. Wereldroutes gebruiken het gedeelde pad; specifieke ondergrond en objecten worden door de betreffende scène opgebouwd. |

Alleen de gekozen regio wordt aangevraagd. De native tegelstream blijft begrensd
en positieafhankelijk. Privé- en QA-bronnen behouden hun bestaande voorwaarden.
De tests controleren 30 basis-simulatieroutes, hergebruik en foutafhandeling,
Ventoux-deelritten en de geografische voorwaarden voor bronmaterialen.
