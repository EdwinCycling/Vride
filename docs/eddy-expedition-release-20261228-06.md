# Eddy - expeditieroutes, release 1.20261228.06

Uitgangsrichting: main `f33e169c495f678bd785b4c46be422a2a32b37c0` (1.20261228.05). Geintegreerde kandidaat voor deze release: `0288c256dce3830241454c640db84568ae064de6`. Service-worker shell v408.

## Gewijzigd

- Coral Passage en Emerald Canopy: geen sneeuw op warme aansluitingen en geen sneeuw bij de onderwaterovergang. Fjord Frost behoudt de koude/sneeuwconditie.
- Drie interne expeditie-afslagen: stuurboog en beide wielen houden contact met het verbrede, gedeelde rijoppervlak; plaatsing van palen, rotsen en strooisel houdt deze boog vrij.
- Afhankelijke URL- en service-worker versies volgen de nieuwe klimaat-, kruispunt-, vloer-, scene- en graafmodules. De launcher- en selectorcorrecties uit .04 en .05 blijven intact.

## Verificatie en grenzen

- De door Eddy beoordeelde echte Chrome-test op kandidaat `89e6f345f89c285a0e9e317cfea7933ca087ba8f` (voorgaande .04-basis) omvatte zes interne afslag-richtingen en 162 contactmetingen. De gemelde nulmeting had 20 fallback-contacten en zeven ascontactproblemen; de correctie liet nul van beide zien. De koude/warme sneeuwgrens werd visueel gecontroleerd.
- De samengestelde kandidaat op .05 slaagde voor 128 gerichte tests, inclusief 18 afslagkeuzes met beide wielen en drie rijlijnen, route-uitvoering, geometrie, klimaat, vloer en versie/cache; de publieke build en TypeScript-controle slaagden. Alle 16 gewijzigde publieke runtimebestanden in het buildpakket waren byte-identiek aan de bron.
- De externe expeditie-aansluitingen (gates) zijn niet inbegrepen. Kuststation-UV en Marmotte-canopy staan nog afzonderlijk voor beeldcontrole. Geen volledige visuele rit door elk route-alternatief, echte trainer of Companion-hardware geclaimd. Geen persoonsgegevens, lokale testdata of HOLD-code toegevoegd.

Publicatie en productiecontrole worden afzonderlijk bevestigd na de finale releasecommit.
