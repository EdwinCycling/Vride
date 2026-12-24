# Indiana Jones-overzichten

De overzichten gebruiken de geselecteerde buitenritten met een geverifieerde,
lokaal bewaarde GPS-tegelindex. Het gekozen ritfilter en de periode gelden voor
de resultaten. Eerdere beschikbare ritten tellen mee voor bezoekvolgorde en
nieuwe tegels. Ontbrekende GPS-ritten kunnen de uitkomst beïnvloeden.

- Totaal per jaar telt unieke bezochte tegels in dat jaar. Cumulatief telt
  unieke tegels binnen de gekozen selectie vanaf het eerste getoonde jaar.
- Nieuwe tegels tellen bij het eerste beschikbare bezoek in de geschiedenis.
  Een tegel wordt bij gelijktijdige ritten eenmaal aan de kalenderperiode
  toegerekend. Overlappende ritten met dezelfde starttijd krijgen geen score.
- Explorerpunten volgen de gekozen Apps Script- of werkbladtabelregels en
  groepsgrootte. Ritten zonder bekende groepsgrootte krijgen geen score tenzij
  er een aanname is gekozen. De beste rit en avontuurlijkste maand gebruiken
  bekende scores. Bij ontbrekende scores zijn ranglijsten voorlopig.
- Weekdagen gebruiken de lokale datum van de rit. Punten per land worden per
  tegel verdeeld. Tegels waarvan het middelpunt binnen 6 km van een
  vereenvoudigde grens of kust ligt, en tegels zonder eenduidige landcode,
  blijven onverdeeld. Dit is een benadering op het 0,05°-raster.

## Landsgrenzen

De meegeleverde grenzen zijn afgeleid van
[Natural Earth Admin 0 Countries 1:50m](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries-2/).
De gegevens zijn publiek domein volgens de
[gebruiksvoorwaarden](https://www.naturalearthdata.com/about/terms-of-use/).
De bron is de `ne_50m_admin_0_countries.geojson` uit
[natural-earth-vector](https://github.com/nvkelso/natural-earth-vector).
SHA-256 `3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb`.
Met `node tools/build-indiana-countries.cjs <bron.geojson>` is het compacte
bestand opnieuw te maken. Een nieuwe bronversie vereist controle van de grenzen
en het bronhash in het bouwscript. De browser leest alleen het lokale bestand
en verstuurt geen ritcoördinaten voor deze berekening.
