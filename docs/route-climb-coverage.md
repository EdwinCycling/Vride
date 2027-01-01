# Klimdekking van de ingebouwde routes

Gegenereerd met `node tools/audit-route-climbs.mjs`. Afstanden en hoogtemeters komen uit de routeprofielen. De kolommen tellen bestaande poorten en aanvullende profielklimmen. Een nul betekent dat het profiel geen klim boven de ingestelde criteria bevat. Profielklimmen hebben geen officiële wedstrijdcategorie.

De detectie bemonstert om de 10 m. Een daling van 4 m scheidt twee klimmen. De criteria zijn minstens 150 m, 10 m stijging en 2,5%, of minstens 80 m, 6 m stijging en 5%. Bestaande poorten krijgen voorrang. Voor simulaties toont de tabel het catalogusprofiel. Brongecorrigeerde profielen worden bij het rijden opnieuw berekend. Eigen GPX-bestanden worden bij het laden beoordeeld als alle hoogtes aanwezig zijn.

| Soort | Route | Afstand km | Stijging m | Bestaand | Profiel |
|---|---|---:|---:|---:|---:|
| Wereldlus | Kanarieberg – Molenberg – Taaienberg · Noordlus (flanders-network-north) | 5.8 | 146 | 3 | 0 |
| Wereldlus | Kanarieberg – Molenberg – Taaienberg · Noordlus · omgekeerd (flanders-network-north-reverse) | 5.8 | 146 | 1 | 2 |
| Wereldlus | Kruisberg – Valkenberg – Steenbeekdries · Zuidlus (flanders-network-south) | 6.0 | 201 | 4 | 0 |
| Wereldlus | Kruisberg – Valkenberg – Steenbeekdries · Zuidlus · omgekeerd (flanders-network-south-reverse) | 6.0 | 200 | 0 | 4 |
| Wereldlus | Koppenberg – Berendries · Vlaamse Heuvelrit (flanders-network-central) | 9.2 | 334 | 6 | 0 |
| Wereldlus | Koppenberg – Berendries · Vlaamse Heuvelrit · omgekeerd (flanders-network-central-reverse) | 9.2 | 334 | 0 | 6 |
| Wereldlus | Kanarieberg – Kruisberg · Vlaamse Dubbellus (flanders-network-classics) | 11.8 | 345 | 7 | 0 |
| Wereldlus | Kanarieberg – Kruisberg · Vlaamse Dubbellus · omgekeerd (flanders-network-classics-reverse) | 11.8 | 347 | 1 | 6 |
| Wereldlus | Koppenberg & Berendries · Heuvelronde × 2 (flanders-network-double) | 16.9 | 786 | 16 | 0 |
| Wereldlus | Koppenberg & Berendries · Heuvelronde × 2 · omgekeerd (flanders-network-double-reverse) | 16.9 | 786 | 0 | 16 |
| Wereldlus | Berendries – Koppenberg · Acht Hellingen (flanders-network-all) | 8.5 | 393 | 8 | 0 |
| Wereldlus | Berendries – Koppenberg · Acht Hellingen · omgekeerd (flanders-network-all-reverse) | 8.5 | 395 | 0 | 8 |
| Wereldlus | Ronde van Vlaanderen · Kwaremont & Paterberg (flanders-network-grand) | 35.6 | 802 | 12 | 2 |
| Wereldlus | Ronde van Vlaanderen · Kwaremont & Paterberg · omgekeerd (flanders-network-grand-reverse) | 35.6 | 803 | 0 | 11 |
| Wereldlus | E3 Classic · Kwaremont, Paterberg & Koppenberg (flanders-network-e3) | 36.4 | 743 | 10 | 2 |
| Wereldlus | E3 Classic · Kwaremont, Paterberg & Koppenberg · omgekeerd (flanders-network-e3-reverse) | 36.4 | 743 | 0 | 9 |
| Wereldlus | Dwars door Vlaanderen · Taaienberg & Koppenberg (flanders-network-dwars) | 35.1 | 720 | 5 | 7 |
| Wereldlus | Dwars door Vlaanderen · Taaienberg & Koppenberg · omgekeerd (flanders-network-dwars-reverse) | 35.1 | 721 | 5 | 4 |
| Wereldlus | Oude Kwaremont & Paterberg · Vlaamse Ronde · omgekeerd (tuesday-group-ride-flanders-reverse) | 21.7 | 399 | 0 | 3 |
| Wereldlus | Mountain of Death (mountain-of-death) | 13.8 | 317 | 1 | 0 |
| Wereldlus | Mountain of Death omgekeerd (mountain-of-death-reverse) | 13.8 | 317 | 0 | 1 |
| Wereldlus | Alpine Valley (alpine-valley) | 3.3 | 70 | 0 | 2 |
| Wereldlus | Alpine Valley omgekeerd (alpine-valley-reverse) | 3.3 | 70 | 0 | 2 |
| Wereldlus | Greenfell & Alpine Valley (greenfell-alpine-valley) | 32.0 | 787 | 2 | 4 |
| Wereldlus | Greenfell & Alpine Valley omgekeerd (greenfell-alpine-valley-reverse) | 32.1 | 787 | 0 | 5 |
| Wereldlus | Leckhampton – vloeiende ronde (leckhampton) | 10.8 | 219 | 0 | 1 |
| Wereldlus | Leckhampton – vloeiende ronde omgekeerd (leckhampton-reverse) | 10.8 | 219 | 0 | 2 |
| Wereldlus | Alpine Valley & Leckhampton (alpine-valley-leckhampton) | 37.8 | 635 | 0 | 5 |
| Wereldlus | Alpine Valley & Leckhampton omgekeerd (alpine-valley-leckhampton-reverse) | 37.8 | 635 | 0 | 7 |
| Wereldlus | Track · eigen tempo (track-one) | 1.0 | 0 | 0 | 0 |
| Wereldlus | Coral Passage (coral-passage) | 10.0 | 148 | 0 | 7 |
| Wereldlus | West Coast + Coral Passage (coral-passage-link) | 17.9 | 220 | 0 | 10 |
| Wereldlus | Emerald Canopy (emerald-canopy) | 10.0 | 176 | 0 | 3 |
| Wereldlus | West Coast + Emerald Canopy (emerald-canopy-link) | 17.9 | 248 | 0 | 6 |
| Wereldlus | Fjord Frost (fjord-frost) | 10.0 | 116 | 0 | 1 |
| Wereldlus | Greenfell + Fjord Frost (fjord-frost-link) | 24.6 | 431 | 2 | 1 |
| Wereldlus | Coral Passage & Windkloof (coral-passage-windy) | 24.7 | 204 | 0 | 7 |
| Wereldlus | Coral Passage & Sahara Dunes (coral-passage-sahara) | 20.6 | 465 | 0 | 16 |
| Wereldlus | Coral Passage & Kust & Greenfell (coral-passage-coast-greenfell) | 49.3 | 693 | 2 | 12 |
| Wereldlus | Coral Passage & Windkloof & Greenfell (coral-passage-windy-greenfell) | 63.4 | 749 | 2 | 12 |
| Wereldlus | Emerald Canopy & Windkloof (emerald-canopy-windy) | 24.7 | 232 | 0 | 3 |
| Wereldlus | Emerald Canopy & Sahara Dunes (emerald-canopy-sahara) | 20.6 | 494 | 0 | 12 |
| Wereldlus | Emerald Canopy & Kust & Greenfell (emerald-canopy-coast-greenfell) | 49.4 | 720 | 2 | 8 |
| Wereldlus | Emerald Canopy & Windkloof & Greenfell (emerald-canopy-windy-greenfell) | 63.5 | 776 | 2 | 8 |
| Wereldlus | Coral Passage & Emerald Canopy (coral-passage-emerald-canopy) | 28.5 | 396 | 0 | 13 |
| Wereldlus | Coral Passage & Fjord Frost (coral-passage-fjord-frost) | 60.1 | 809 | 2 | 13 |
| Wereldlus | Emerald Canopy & Fjord Frost (emerald-canopy-fjord-frost) | 60.2 | 837 | 2 | 9 |
| Wereldlus | Fjord Frost & Kust & Greenfell (fjord-frost-coast-greenfell) | 49.5 | 661 | 2 | 6 |
| Wereldlus | Fjord Frost & Windkloof & Greenfell (fjord-frost-windy-greenfell) | 63.6 | 717 | 2 | 6 |
| Wereldlus | Fjord Frost & Alpine Valley (fjord-frost-alpine-valley) | 42.8 | 903 | 2 | 5 |
| Wereldlus | Fjord Frost & Leckhampton (fjord-frost-leckhampton) | 74.7 | 1434 | 2 | 8 |
| Wereldlus | Coral Passage & Pine Hollow MTB (coral-passage-pine) | 50.6 | 986 | 0 | 20 |
| Wereldlus | Coral Passage & Stelvio (coral-passage-stelvio) | 71.6 | 1512 | 1 | 10 |
| Wereldlus | Emerald Canopy & Pine Hollow MTB (emerald-canopy-pine) | 50.7 | 1014 | 0 | 16 |
| Wereldlus | Emerald Canopy & Stelvio (emerald-canopy-stelvio) | 71.7 | 1540 | 1 | 6 |
| Wereldlus | Fjord Frost & Sahara Dunes (fjord-frost-sahara) | 49.7 | 921 | 2 | 14 |
| Wereldlus | Fjord Frost & Windkloof (fjord-frost-windy) | 46.5 | 587 | 2 | 2 |
| Wereldlus | Fjord Frost & Pine Hollow MTB (fjord-frost-pine) | 49.2 | 1159 | 2 | 7 |
| Wereldlus | Fjord Frost & Stelvio (fjord-frost-stelvio) | 65.6 | 1616 | 3 | 1 |
| Wereldlus | Snowridge Village (scenicloop-snowridge) | 21.9 | 538 | 0 | 2 |
| Wereldlus | Mirage Springs (scenicloop-mirage) | 21.2 | 70 | 0 | 0 |
| Wereldlus | Redstone Narrows (scenicloop-redstone) | 21.9 | 272 | 0 | 1 |
| Wereldlus | Neon District (scenicloop-neon) | 21.0 | 27 | 0 | 0 |
| Wereldlus | Crown River (scenicloop-crown) | 21.6 | 30 | 0 | 0 |
| Wereldlus | Sakura Castle Gardens (scenicloop-sakura) | 21.1 | 169 | 0 | 0 |
| Wereldlus | Azure Volcano Coast (scenicloop-azure) | 22.1 | 20 | 0 | 0 |
| Wereldlus | Sandstone Arches (scenicloop-arches) | 21.7 | 69 | 0 | 0 |
| Wereldlus | Leckhampton & Snowridge Village (scenicpair-leckhampton-snowridge) | 34.8 | 873 | 0 | 3 |
| Wereldlus | Leckhampton, Snowridge & Mirage Springs · lange combinatie (scenicpair-leckhampton-snowridge-mirage) | 52.7 | 1022 | 0 | 3 |
| Wereldlus | Crown River Â· brugronde (scenicpair-crown-bridge) | 20.0 | 36 | 0 | 0 |
| Wereldlus | Azure Volcano Coast Â· brugronde (scenicpair-azure-bridge) | 20.3 | 27 | 0 | 0 |
| Wereldlus | Snowridge Village & Mirage Springs (scenicpair-snowridge-mirage) | 39.8 | 687 | 0 | 2 |
| Wereldlus | Mirage Springs & Redstone Narrows (scenicpair-mirage-redstone) | 39.7 | 223 | 0 | 0 |
| Wereldlus | Redstone Narrows & Neon District (scenicpair-redstone-neon) | 39.5 | 176 | 0 | 0 |
| Wereldlus | Crown River & Sakura Castle Gardens (scenicpair-crown-sakura) | 39.5 | 223 | 0 | 0 |
| Wereldlus | Sakura Castle Gardens & Azure Volcano Coast (scenicpair-sakura-azure) | 39.8 | 226 | 0 | 0 |
| Wereldlus | Azure Volcano Coast & Sandstone Arches (scenicpair-azure-arches) | 39.9 | 72 | 0 | 0 |
| Wereldlus | Snowridge Village & Crown River (scenicpair-snowridge-crown) | 38.1 | 742 | 0 | 2 |
| Wereldlus | Neon District & Sandstone Arches (scenicpair-neon-arches) | 36.7 | 50 | 0 | 0 |
| Wereldlus | Korte kustronde (coast-short) | 7.3 | 72 | 0 | 3 |
| Wereldlus | Kust & binnenland (coast-long) | 17.7 | 158 | 0 | 2 |
| Wereldlus | Windkloof – tegenwind (4–7 Bft) (windy-ride) | 14.1 | 56 | 0 | 0 |
| Wereldlus | Kust & Greenfell (coast-greenfell) | 38.8 | 544 | 2 | 5 |
| Wereldlus | Windkloof & Greenfell – tegenwind (4–7 Bft) (windy-greenfell) | 45.6 | 528 | 2 | 2 |
| Wereldlus | Pine Hollow MTB (pine-mtb) | 15.0 | 639 | 0 | 6 |
| Wereldlus | Pine Hollow MTB – omgekeerd (pine-mtb-reverse) | 15.0 | 639 | 0 | 6 |
| Wereldlus | Sahara Dunes (sahara) | 10.0 | 318 | 0 | 9 |
| Wereldlus | Sahara & kust (sahara-coast) | 17.3 | 390 | 0 | 12 |
| Wereldlus | Bos & Greenfell (forest-mountains) | 46.4 | 1112 | 2 | 8 |
| Wereldlus | Greenfell ronde (greenfell) | 13.8 | 315 | 2 | 0 |
| Wereldlus | Baai & Greenfell (bay-hills) | 31.5 | 472 | 2 | 2 |
| Wereldlus | Stelvio ronde (stelvio) | 35.3 | 1176 | 1 | 0 |
| Wereldlus | Stelvio × 2 (stelvio-two) | 70.6 | 2352 | 2 | 0 |
| Wereldlus | Stelvio × 3 (stelvio-three) | 105.9 | 3527 | 3 | 0 |
| Wereldlus | Alle bergen (all-climbs) | 62.8 | 1602 | 3 | 1 |
| Wereldlus | Stelvio & Toscane XL (stelvio-pienza-xl) | 153.3 | 3179 | 4 | 0 |
| Wereldlus | Total Medium (ultimate) | 107.0 | 2689 | 3 | 20 |
| Wereldlus | Leuven · Bochtenwerk & Korte Klimmen (leuven-city) | 15.6 | 154 | 0 | 2 |
| Wereldlus | Oude Kwaremont & Paterberg · Vlaamse Ronde (tuesday-group-ride-flanders) | 21.7 | 398 | 4 | 3 |
| Wereldlus | Borderlands · Epische Grensrit (tuesday-group-ride-border) | 33.9 | 583 | 0 | 21 |
| Wereldlus | Pienza - Toscaanse Heuvels (pienza) | 22.5 | 239 | 2 | 0 |
| Wereldlus | Pienza - Toscane omgekeerd (pienza-reverse) | 22.5 | 239 | 2 | 0 |
| Wereldlus | Leuven & Vlaamse Ronde · Kwaremont en Paterberg (lowlands-duo) | 48.5 | 582 | 4 | 5 |
| Wereldlus | Borderlands & Toscane · Duo (borderlands-pienza-duo) | 93.1 | 1049 | 3 | 21 |
| Wereldlus | Vier GPX-regio’s · Grand Tour · Oude Kwaremont & Paterberg (four-gpx-grand-tour) | 147.8 | 1763 | 7 | 25 |
| Wereldlus | Vlaamse Ronde & Borderlands · Grensrit (coast-gpx-grand-tour) | 64.2 | 1114 | 4 | 23 |
| Wereldlus | Total All · Leuven tot Toscane · Oude Kwaremont & Paterberg (total-all) | 147.8 | 1763 | 7 | 25 |
| Wereldlus | Duinen, kust & Greenfell (scenic-dunes-greenfell) | 48.8 | 862 | 2 | 14 |
| Wereldlus | Duinen, kust & Greenfell · tegenrichting (scenic-dunes-greenfell-return) | 48.7 | 863 | 0 | 15 |
| Wereldlus | Pine Hollow, Greenfell & Alpine Valley (scenic-pine-valley) | 54.1 | 1481 | 2 | 9 |
| Wereldlus | Pine Hollow, Greenfell & Alpine Valley · tegenrichting (scenic-pine-valley-return) | 54.1 | 1481 | 0 | 10 |
| Wereldlus | Greenfell, Valley & Leckhampton (scenic-greenfell-leckhampton) | 49.9 | 1030 | 2 | 4 |
| Wereldlus | Greenfell, Valley & Leckhampton · tegenrichting (scenic-greenfell-leckhampton-return) | 49.9 | 1030 | 0 | 5 |
| Wereldlus | Windkloof, bos & Stelvio (scenic-wind-pine-stelvio) | 101.6 | 2354 | 3 | 8 |
| Wereldlus | Windkloof, bos & Stelvio · tegenrichting (scenic-wind-pine-stelvio-return) | 101.6 | 2354 | 0 | 10 |
| Wereldlus | Stelvio & Pine Hollow (scenic-stelvio-pine) | 73.6 | 1984 | 1 | 8 |
| Wereldlus | Stelvio & Pine Hollow · tegenrichting (scenic-stelvio-pine-return) | 73.8 | 1984 | 0 | 9 |
| Wereldlus | Vlaanderen & Borderlands · Oude Kwaremont & Paterberg (scenic-flanders-border) | 64.2 | 1110 | 4 | 23 |
| Wereldlus | Vlaanderen & Borderlands · tegenrichting · Paterberg & Oude Kwaremont (scenic-flanders-border-return) | 64.2 | 1110 | 0 | 16 |
| Wereldlus | Leuven, Vlaanderen & Borderlands · Oude Kwaremont & Paterberg (scenic-leuven-border) | 88.9 | 1293 | 4 | 25 |
| Wereldlus | Leuven, Vlaanderen & Borderlands · tegenrichting · Paterberg & Oude Kwaremont (scenic-leuven-border-return) | 88.9 | 1294 | 0 | 17 |
| Wereldlus | Baai & Toscaanse heuvels (scenic-bay-pienza) | 64.3 | 710 | 2 | 0 |
| Wereldlus | Baai & Toscaanse heuvels · tegenrichting (scenic-bay-pienza-return) | 64.3 | 710 | 2 | 0 |
| Wereldlus | Borderlands & Pienza · lange verbinding (scenic-border-pienza-alternate) | 93.1 | 1046 | 3 | 21 |
| Wereldlus | Borderlands & Pienza · lange verbinding · tegenrichting (scenic-border-pienza-alternate-return) | 93.1 | 1047 | 3 | 12 |
| Wereldlus | Borderlands & Pienza · lange verbinding (scenic-border-pienza-alternate-v2) | 93.1 | 1046 | 3 | 21 |
| Wereldlus | Borderlands & Pienza · lange verbinding · tegenrichting (scenic-border-pienza-alternate-v2-return) | 93.1 | 1047 | 3 | 12 |
| Wereldlus | Bédoin – Ventoux – Malaucène (ventoux-bedoin-malaucene-loop) | 54.1 | 1805 | 0 | 4 |
| Wereldlus | Bédoin – Ventoux – Sault (ventoux-bedoin-sault-loop) | 77.2 | 2067 | 0 | 5 |
| Wereldlus | Sault – Ventoux – Malaucène (ventoux-sault-malaucene-loop) | 88.3 | 2268 | 0 | 11 |
| Wereldlus | Mont Ventoux – drie beklimmingen (ventoux-three-summits) | 186.2 | 5655 | 0 | 17 |
| Wereldlus | Wereldroute – Mont Ventoux (ventoux-world-connection) | 46.9 | 1666 | 0 | 2 |
| Wereldlus | Herriot · Swaledale (herriot-swaledale) | 22.5 | 834 | 0 | 10 |
| Wereldlus | Herriot · Swaledale · omgekeerd (herriot-swaledale-reverse) | 22.5 | 834 | 0 | 8 |
| Wereldlus | Herriot · Tan Hill (herriot-tan-hill) | 28.2 | 1062 | 0 | 12 |
| Wereldlus | Herriot · Tan Hill · omgekeerd (herriot-tan-hill-reverse) | 28.2 | 1061 | 0 | 13 |
| Wereldlus | Herriot · High Dales (herriot-high-dales) | 28.8 | 1097 | 0 | 13 |
| Wereldlus | Herriot · High Dales · omgekeerd (herriot-high-dales-reverse) | 28.8 | 1096 | 0 | 13 |
| Wereldlus | Herriot · Wensleydale (herriot-wensleydale) | 32.0 | 1154 | 0 | 14 |
| Wereldlus | Herriot · Wensleydale · omgekeerd (herriot-wensleydale-reverse) | 32.0 | 1154 | 0 | 13 |
| Wereldlus | Herriot · Park Rash (herriot-wharfedale) | 25.0 | 849 | 0 | 13 |
| Wereldlus | Herriot · Park Rash · omgekeerd (herriot-wharfedale-reverse) | 25.0 | 849 | 0 | 10 |
| Wereldlus | Herriot · Grand Tour (herriot-grand-tour) | 21.8 | 800 | 0 | 10 |
| Wereldlus | Herriot · Grand Tour · omgekeerd (herriot-grand-tour-reverse) | 21.8 | 800 | 0 | 7 |
| Wereldlus | Herriot · Snowridge (herriot-snowridge) | 26.2 | 791 | 0 | 3 |
| Wereldlus | Herriot · Snowridge · omgekeerd (herriot-snowridge-reverse) | 26.2 | 790 | 0 | 3 |
| Wereldlus | Herriot · Dales & Buttertubs (kort) (herriot-short-dales-buttertubs) | 13.3 | 425 | 0 | 7 |
| Wereldlus | Herriot · Dales & Buttertubs (kort) · omgekeerd (herriot-short-dales-buttertubs-reverse) | 13.3 | 426 | 0 | 5 |
| Wereldlus | Herriot · Fleet Moss & Park Rash (kort) (herriot-short-fleet-park-rash) | 11.7 | 424 | 0 | 5 |
| Wereldlus | Herriot · Fleet Moss & Park Rash (kort) · omgekeerd (herriot-short-fleet-park-rash-reverse) | 11.7 | 423 | 0 | 6 |
| Wereldlus | Herriot · Dales Panorama (kort) (herriot-short-dales-panorama) | 15.4 | 515 | 0 | 7 |
| Wereldlus | Herriot · Dales Panorama (kort) · omgekeerd (herriot-short-dales-panorama-reverse) | 15.4 | 516 | 0 | 6 |
| Wereldlus | Herriot · Tan Hill & Buttertubs (kort) (herriot-short-tan-buttertubs) | 16.5 | 638 | 0 | 8 |
| Wereldlus | Herriot · Tan Hill & Buttertubs (kort) · omgekeerd (herriot-short-tan-buttertubs-reverse) | 16.5 | 639 | 0 | 7 |
| Wereldlus | Fjord Frost & Windkloof omgekeerd (fjord-frost-windy-reverse) | 46.4 | 587 | 0 | 3 |
| Tijdrit | Coast Sprint (tt-coast-sprint) | 3.2 | 60 | 0 | 3 |
| Tijdrit | Coastline Tempo (tt-coastline-tempo) | 9.6 | 103 | 0 | 5 |
| Tijdrit | Crosswind Coast (tt-crosswind-coast) | 16.4 | 87 | 0 | 2 |
| Tijdrit | Leuven Â· City & Short Climbs (tt-leuven-rolling) | 15.4 | 154 | 0 | 2 |
| Tijdrit | Oude Kwaremont & Paterberg · Vlaamse Tijdrit (tt-flanders-classic) | 19.9 | 338 | 4 | 2 |
| Tijdrit | Pienza Hills (tt-pienza-hills) | 10.2 | 79 | 1 | 0 |
| Tijdrit | Borderlands Epic (tt-borderlands-epic) | 30.2 | 563 | 0 | 21 |
| Tijdrit | Greenfell Â· klim (tt-greenfell-summit) | 6.8 | 315 | 2 | 0 |
| Tijdrit | Stelvio Â· klim (tt-stelvio-pass) | 13.9 | 1174 | 1 | 0 |
| Tijdrit | Coast to Stelvio (tt-coast-to-stelvio) | 33.6 | 1397 | 1 | 5 |
| Tijdrit | Kwaremont – Paterberg – Borderlands · Tijdrit (tt-remco-flanders-borderlands) | 59.9 | 1114 | 4 | 23 |
| Tijdrit | Coast to Stelvio Â· Greenfell (tt-remco-coast-stelvio) | 66.9 | 1802 | 3 | 2 |
| Tijdrit | Coast to Stelvio Â· Valley Finish (tt-remco-coast-stelvio-valley) | 86.0 | 1802 | 3 | 2 |
| Tijdrit | Kwaremont – Paterberg – Borderlands – Pienza · Tijdrit (tt-remco-flanders-pienza) | 88.4 | 1523 | 7 | 23 |
| Tijdrit | Greenfell top → Greenfell voet (tt-scenic-greenfell-return) | 6.8 | 0 | 0 | 0 |
| Tijdrit | Stelvio pas → Stelvio voet (tt-scenic-stelvio-return) | 13.9 | 0 | 0 | 0 |
| Tijdrit | Mountain of Death · klim (tt-scenic-mountain-death) | 6.8 | 317 | 1 | 0 |
| Tijdrit | Mountain of Death top → Mountain of Death voet (tt-scenic-mountain-death-return) | 6.8 | 0 | 0 | 0 |
| Tijdrit | Kust naar Pine Hollow (tt-scenic-coast-pine) | 12.1 | 139 | 0 | 5 |
| Tijdrit | Pine Hollow → Kust (tt-scenic-coast-pine-return) | 12.1 | 108 | 0 | 5 |
| Tijdrit | Kust naar Greenfell (tt-scenic-coast-greenfell) | 14.0 | 475 | 2 | 4 |
| Tijdrit | Greenfell top → Kust (tt-scenic-coast-greenfell-return) | 13.9 | 60 | 0 | 3 |
| Tijdrit | Pine Hollow naar Stelvio (tt-scenic-pine-stelvio) | 21.5 | 1259 | 1 | 0 |
| Tijdrit | Stelvio pas → Pine Hollow (tt-scenic-pine-stelvio-return) | 21.6 | 15 | 0 | 0 |
| Tijdrit | Greenfell naar Stelvio (tt-scenic-greenfell-stelvio) | 23.8 | 1179 | 1 | 0 |
| Tijdrit | Stelvio pas → Greenfell top (tt-scenic-greenfell-stelvio-return) | 23.7 | 320 | 0 | 1 |
| Tijdrit | Stelvio naar de kust · via de dalweg (tt-scenic-stelvio-coast) | 42.0 | 77 | 0 | 2 |
| Tijdrit | Kust → Stelvio pas (tt-scenic-stelvio-coast-return) | 42.0 | 1351 | 0 | 3 |
| Tijdrit | Greenfell naar Alpine Valley (tt-scenic-greenfell-valley) | 7.8 | 41 | 0 | 2 |
| Tijdrit | Alpine Valley noord → Greenfell top (tt-scenic-greenfell-valley-return) | 7.8 | 403 | 0 | 2 |
| Tijdrit | Alpine Valley naar Leckhampton (tt-scenic-valley-leckhampton) | 15.9 | 251 | 0 | 1 |
| Tijdrit | Leckhampton oost → Alpine Valley noord (tt-scenic-valley-leckhampton-return) | 15.9 | 220 | 0 | 2 |
| Tijdrit | Mountain of Death naar Stelvio (tt-scenic-death-stelvio) | 24.7 | 1177 | 1 | 0 |
| Tijdrit | Stelvio pas → Mountain of Death top (tt-scenic-death-stelvio-return) | 24.7 | 320 | 0 | 1 |
| Tijdrit | Leuven naar Vlaanderen (tt-scenic-leuven-flanders) | 5.6 | 30 | 0 | 0 |
| Tijdrit | Vlaanderen → Leuven (tt-scenic-leuven-flanders-return) | 5.6 | 0 | 0 | 0 |
| Tijdrit | Vlaanderen naar Borderlands (tt-scenic-flanders-border) | 34.6 | 693 | 0 | 21 |
| Tijdrit | Borderlands finish → Vlaanderen (tt-scenic-flanders-border-return) | 34.6 | 581 | 0 | 12 |
| Tijdrit | Borderlands naar Pienza (tt-scenic-border-pienza) | 18.1 | 170 | 1 | 0 |
| Tijdrit | Pienza finish → Borderlands (tt-scenic-border-pienza-return) | 18.1 | 56 | 0 | 0 |
| Tijdrit | Leuven naar Borderlands (tt-scenic-leuven-border) | 38.0 | 724 | 0 | 20 |
| Tijdrit | Borderlands finish → Leuven (tt-scenic-leuven-border-return) | 38.0 | 581 | 0 | 12 |
| Tijdrit | Leuven naar Pienza (tt-scenic-leuven-pienza) | 25.9 | 333 | 1 | 0 |
| Tijdrit | Pienza finish → Leuven (tt-scenic-leuven-pienza-return) | 25.9 | 56 | 0 | 0 |
| Tijdrit | Baai naar Pienza (tt-scenic-bay-pienza) | 31.1 | 550 | 1 | 0 |
| Tijdrit | Pienza finish → Baai (tt-scenic-bay-pienza-return) | 31.1 | 231 | 2 | 0 |
| Tijdrit | Stelvio naar Pienza (tt-scenic-stelvio-pienza) | 56.5 | 561 | 1 | 0 |
| Tijdrit | Pienza finish → Stelvio pas (tt-scenic-stelvio-pienza-return) | 56.5 | 1517 | 3 | 0 |
| Tijdrit | Mont Ventoux via Bédoin (tt-ventoux-bedoin-up) | 21.5 | 1589 | 0 | 1 |
| Tijdrit | Mont Ventoux via Malaucène (tt-ventoux-malaucene-up) | 21.0 | 1563 | 0 | 1 |
| Tijdrit | Mont Ventoux via Sault (tt-ventoux-sault-up) | 25.5 | 1196 | 0 | 1 |
| Tijdrit | Mont Ventoux – Afdaling naar Bédoin (tt-ventoux-bedoin-down) | 21.5 | 3 | 0 | 0 |
| Tijdrit | Mont Ventoux – Afdaling naar Malaucène (tt-ventoux-malaucene-down) | 21.0 | 3 | 0 | 0 |
| Tijdrit | Mont Ventoux – Afdaling naar Sault (tt-ventoux-sault-down) | 25.5 | 65 | 0 | 1 |
| Tijdrit | Mont Ventoux via Bédoin · deel 1/3 · Bédoin – Tussenpunt 7,7 km (tt-ventoux-stage-bedoin-up-1) | 7.7 | 411 | 0 | 1 |
| Tijdrit | Mont Ventoux via Bédoin · deel 2/3 · Tussenpunt 7,7 km – Chalet Reynard (tt-ventoux-stage-bedoin-up-2) | 7.6 | 705 | 0 | 1 |
| Tijdrit | Mont Ventoux via Bédoin · deel 3/3 · Chalet Reynard – Top (tt-ventoux-stage-bedoin-up-3) | 6.2 | 472 | 0 | 1 |
| Tijdrit | Mont Ventoux via Bédoin · afdaling · deel 1/3 · Top – Chalet Reynard (tt-ventoux-stage-bedoin-down-1) | 6.2 | 1 | 0 | 0 |
| Tijdrit | Mont Ventoux via Bédoin · afdaling · deel 2/3 · Chalet Reynard – Tussenpunt 7,7 km (tt-ventoux-stage-bedoin-down-2) | 7.6 | 0 | 0 | 0 |
| Tijdrit | Mont Ventoux via Bédoin · afdaling · deel 3/3 · Tussenpunt 7,7 km – Bédoin (tt-ventoux-stage-bedoin-down-3) | 7.7 | 3 | 0 | 0 |
| Tijdrit | Mont Ventoux via Malaucène · deel 1/3 · Malaucène – Tussenpunt 7,4 km (tt-ventoux-stage-malaucene-up-1) | 7.4 | 515 | 0 | 1 |
| Tijdrit | Mont Ventoux via Malaucène · deel 2/3 · Tussenpunt 7,4 km – Tussenpunt 14,9 km (tt-ventoux-stage-malaucene-up-2) | 7.5 | 582 | 0 | 1 |
| Tijdrit | Mont Ventoux via Malaucène · deel 3/3 · Tussenpunt 14,9 km – Top (tt-ventoux-stage-malaucene-up-3) | 6.1 | 466 | 0 | 1 |
| Tijdrit | Mont Ventoux via Malaucène · afdaling · deel 1/3 · Top – Tussenpunt 14,9 km (tt-ventoux-stage-malaucene-down-1) | 6.1 | 3 | 0 | 0 |
| Tijdrit | Mont Ventoux via Malaucène · afdaling · deel 2/3 · Tussenpunt 14,9 km – Tussenpunt 7,4 km (tt-ventoux-stage-malaucene-down-2) | 7.5 | 1 | 0 | 0 |
| Tijdrit | Mont Ventoux via Malaucène · afdaling · deel 3/3 · Tussenpunt 7,4 km – Malaucène (tt-ventoux-stage-malaucene-down-3) | 7.4 | 0 | 0 | 0 |
| Tijdrit | Mont Ventoux via Sault · deel 1/3 · Sault – Tussenpunt 9,6 km (tt-ventoux-stage-sault-up-1) | 9.6 | 418 | 0 | 1 |
| Tijdrit | Mont Ventoux via Sault · deel 2/3 · Tussenpunt 9,6 km – Chalet Reynard (tt-ventoux-stage-sault-up-2) | 9.7 | 307 | 0 | 1 |
| Tijdrit | Mont Ventoux via Sault · deel 3/3 · Chalet Reynard – Top (tt-ventoux-stage-sault-up-3) | 6.2 | 472 | 0 | 1 |
| Tijdrit | Mont Ventoux via Sault · afdaling · deel 1/3 · Top – Chalet Reynard (tt-ventoux-stage-sault-down-1) | 6.2 | 1 | 0 | 0 |
| Tijdrit | Mont Ventoux via Sault · afdaling · deel 2/3 · Chalet Reynard – Tussenpunt 9,6 km (tt-ventoux-stage-sault-down-2) | 9.7 | 1 | 0 | 0 |
| Tijdrit | Mont Ventoux via Sault · afdaling · deel 3/3 · Tussenpunt 9,6 km – Sault (tt-ventoux-stage-sault-down-3) | 9.6 | 64 | 0 | 1 |
| Tijdrit | Herriot · Dales Classic (tt-herriot-dales-classic) | 23.6 | 885 | 0 | 10 |
| Tijdrit | Moorland road · klim 1 (tt-mountain-herriot-moor-return-profile-1-up) | 2.6 | 170 | 1 | 0 |
| Tijdrit | Moorland road · klim 1 · afdaling (tt-mountain-herriot-moor-return-profile-1-down) | 2.6 | 6 | 0 | 0 |
| Tijdrit | Greenfell (tt-mountain-greenfell-climb-main-up) | 6.8 | 315 | 2 | 0 |
| Tijdrit | Greenfell · afdaling (tt-mountain-greenfell-climb-main-down) | 6.8 | 0 | 0 | 0 |
| Tijdrit | Stelvio AI (tt-mountain-stelvio-ai-climb-main-up) | 13.9 | 1174 | 1 | 0 |
| Tijdrit | Stelvio AI · afdaling (tt-mountain-stelvio-ai-climb-main-down) | 13.9 | 0 | 0 | 0 |
| Tijdrit | Stelvio AI · 1e helft (tt-mountain-stelvio-ai-climb-main-a-up) | 7.0 | 604 | 1 | 0 |
| Tijdrit | Stelvio AI · 2e helft (tt-mountain-stelvio-ai-climb-main-b-up) | 7.0 | 570 | 1 | 0 |
| Tijdrit | Stelvio AI · afdaling · 1e helft (tt-mountain-stelvio-ai-climb-main-a-down) | 7.0 | 0 | 0 | 0 |
| Tijdrit | Stelvio AI · afdaling · 2e helft (tt-mountain-stelvio-ai-climb-main-b-down) | 7.0 | 0 | 0 | 0 |
| Tijdrit | Oude Kwaremont · Vlaamse klim (tt-mountain-tuesday-flanders-route-oude-kwaremont-up) | 2.5 | 99 | 1 | 0 |
| Tijdrit | Oude Kwaremont · Vlaamse afdaling (tt-mountain-tuesday-flanders-route-oude-kwaremont-down) | 2.5 | 2 | 0 | 0 |
| Tijdrit | Paterberg · Vlaamse klim (tt-mountain-tuesday-flanders-route-paterberg-up) | 0.4 | 45 | 1 | 0 |
| Tijdrit | Paterberg · Vlaamse afdaling (tt-mountain-tuesday-flanders-route-paterberg-down) | 0.4 | 0 | 0 | 0 |
| Tijdrit | La Rampa dei Cipressi (tt-mountain-pienza-route-named-1-up) | 1.4 | 79 | 1 | 0 |
| Tijdrit | La Rampa dei Cipressi · afdaling (tt-mountain-pienza-route-named-1-down) | 1.4 | 0 | 0 | 0 |
| Tijdrit | Risalita dal fondovalle (tegenrichting) (tt-mountain-pienza-route-named-2-up) | 5.3 | 78 | 0 | 0 |
| Tijdrit | Risalita dal fondovalle (tegenrichting) · afdaling (tt-mountain-pienza-route-named-2-down) | 5.3 | 0 | 0 | 0 |
| Tijdrit | Risalita naar het hoge knooppunt (tegenrichting) (tt-mountain-pienza-route-named-3-up) | 3.4 | 153 | 0 | 1 |
| Tijdrit | Risalita naar het hoge knooppunt (tegenrichting) · afdaling (tt-mountain-pienza-route-named-3-down) | 3.4 | 0 | 0 | 0 |
| Tijdrit | La Balza della Val d’Orcia (tt-mountain-pienza-close-named-1-up) | 2.8 | 160 | 1 | 0 |
| Tijdrit | La Balza della Val d’Orcia · afdaling (tt-mountain-pienza-close-named-1-down) | 2.8 | 0 | 0 | 0 |
| Tijdrit | Leckhampton Hill · klim 1 (tt-mountain-leckhampton-native-a-b-profile-1-up) | 2.8 | 180 | 1 | 0 |
| Tijdrit | Leckhampton Hill · klim 1 · afdaling (tt-mountain-leckhampton-native-a-b-profile-1-down) | 2.8 | 1 | 0 | 0 |
| Tijdrit | Mountain of Death (tt-mountain-mountain-death-native-ascent-main-up) | 6.8 | 317 | 1 | 0 |
| Tijdrit | Mountain of Death · afdaling (tt-mountain-mountain-death-native-ascent-main-down) | 6.8 | 0 | 0 | 0 |
| Tijdrit | Molenberg · Vlaamse klim (tt-mountain-flanders-net-molenberg-main-up) | 0.5 | 32 | 1 | 0 |
| Tijdrit | Molenberg · Vlaamse afdaling (tt-mountain-flanders-net-molenberg-main-down) | 0.5 | 0 | 0 | 0 |
| Tijdrit | Taaienberg · Vlaamse klim (tt-mountain-flanders-net-taaienberg-main-up) | 0.6 | 38 | 1 | 0 |
| Tijdrit | Taaienberg · Vlaamse afdaling (tt-mountain-flanders-net-taaienberg-main-down) | 0.6 | 0 | 0 | 0 |
| Tijdrit | Koppenberg · Vlaamse klim (tt-mountain-flanders-net-koppenberg-main-up) | 0.6 | 70 | 1 | 0 |
| Tijdrit | Koppenberg · Vlaamse afdaling (tt-mountain-flanders-net-koppenberg-main-down) | 0.6 | 0 | 0 | 0 |
| Tijdrit | Berendries · Vlaamse klim (tt-mountain-flanders-net-berendries-main-up) | 0.8 | 66 | 1 | 0 |
| Tijdrit | Berendries · Vlaamse afdaling (tt-mountain-flanders-net-berendries-main-down) | 0.8 | 0 | 0 | 0 |
| Tijdrit | Valkenberg · Vlaamse klim (tt-mountain-flanders-net-valkenberg-main-up) | 0.6 | 43 | 1 | 0 |
| Tijdrit | Valkenberg · Vlaamse afdaling (tt-mountain-flanders-net-valkenberg-main-down) | 0.6 | 0 | 0 | 0 |
| Tijdrit | Steenbeekdries · Vlaamse klim (tt-mountain-flanders-net-steenbeekdries-main-up) | 0.7 | 38 | 1 | 0 |
| Tijdrit | Steenbeekdries · Vlaamse afdaling (tt-mountain-flanders-net-steenbeekdries-main-down) | 0.7 | 0 | 0 | 0 |
| Tijdrit | Berg Ten Houte · Vlaamse klim (tt-mountain-flanders-net-berg-ten-houte-main-up) | 0.8 | 57 | 1 | 0 |
| Tijdrit | Berg Ten Houte · Vlaamse afdaling (tt-mountain-flanders-net-berg-ten-houte-main-down) | 0.8 | 0 | 0 | 0 |
| Tijdrit | Kanarieberg · Vlaamse klim (tt-mountain-flanders-net-kanarieberg-main-up) | 0.8 | 57 | 1 | 0 |
| Tijdrit | Kanarieberg · Vlaamse afdaling (tt-mountain-flanders-net-kanarieberg-main-down) | 0.8 | 0 | 0 | 0 |
| Tijdrit | Kruisberg / Hotond · Vlaamse klim (tt-mountain-flanders-net-kruisberg-main-up) | 1.5 | 58 | 1 | 0 |
| Tijdrit | Kruisberg / Hotond · Vlaamse afdaling (tt-mountain-flanders-net-kruisberg-main-down) | 1.5 | 0 | 0 | 0 |
| Tijdrit | Stelvio AI → Greenfell · variant 1 (tt-mountain-combo-1swpgcv) | 52.9 | 1597 | 3 | 1 |
| Tijdrit | Greenfell · afdaling → Stelvio AI · afdaling · variant 1 (tt-mountain-combo-19oqpot) | 52.8 | 1282 | 0 | 1 |
| Tijdrit | Greenfell → Stelvio AI · variant 1 (tt-mountain-combo-4pkaf6) | 30.6 | 1494 | 3 | 0 |
| Tijdrit | Stelvio AI · afdaling → Greenfell · afdaling · variant 1 (tt-mountain-combo-mw6006) | 30.5 | 320 | 0 | 1 |
| Tijdrit | Greenfell → Stelvio AI · variant 2 (tt-mountain-combo-1jcjbm8) | 43.2 | 1600 | 3 | 0 |
| Tijdrit | Stelvio AI · afdaling → Greenfell · afdaling · variant 2 (tt-mountain-combo-1pqamqc) | 43.2 | 426 | 0 | 1 |
| Tijdrit | Greenfell · afdaling → Mountain of Death · variant 1 (tt-mountain-combo-1bxv9nk) | 20.5 | 325 | 1 | 0 |
| Tijdrit | Greenfell · afdaling → Mountain of Death · afdaling · variant 2 (tt-mountain-combo-g2iumu) | 27.2 | 325 | 0 | 1 |
| Tijdrit | Greenfell · afdaling → Mountain of Death · variant 4 (tt-mountain-combo-1x844eo) | 21.0 | 326 | 1 | 0 |
| Tijdrit | Greenfell · afdaling → Stelvio AI · variant 1 (tt-mountain-combo-byz5m0) | 23.6 | 1179 | 1 | 0 |
| Tijdrit | Greenfell · afdaling → Stelvio AI → Mountain of Death · variant 1 (tt-mountain-combo-18vri1o) | 51.1 | 1495 | 2 | 0 |
| Tijdrit | Greenfell · afdaling → Stelvio AI → Mountain of Death · afdaling (tt-mountain-combo-yiwoua) | 57.8 | 1495 | 1 | 1 |
| Tijdrit | Greenfell · afdaling → Stelvio AI → Mountain of Death · variant 2 (tt-mountain-combo-qxj2xg) | 51.6 | 1496 | 2 | 0 |
| Tijdrit | Greenfell · afdaling → Mountain of Death · variant 5 (tt-mountain-combo-1exwrhb) | 38.1 | 484 | 1 | 2 |
| Tijdrit | Greenfell · afdaling → Mountain of Death · afdaling · variant 3 (tt-mountain-combo-427jvb) | 44.9 | 484 | 0 | 2 |
| Tijdrit | Greenfell · afdaling → Mountain of Death · variant 6 (tt-mountain-combo-10tsoo9) | 38.7 | 485 | 1 | 2 |
| Tijdrit | Greenfell · afdaling → Stelvio AI · variant 3 (tt-mountain-combo-1tc75f4) | 45.9 | 1343 | 1 | 2 |
| Tijdrit | Greenfell · afdaling → Stelvio AI · afdaling · variant 2 (tt-mountain-combo-nhjjyb) | 62.6 | 1340 | 0 | 3 |
| Tijdrit | Greenfell · afdaling → Mountain of Death · variant 2 (tt-mountain-combo-1muubw9) | 28.3 | 426 | 1 | 0 |
| Tijdrit | Greenfell · afdaling → Mountain of Death · afdaling · variant 1 (tt-mountain-combo-14mtyu9) | 35.1 | 426 | 0 | 0 |
| Tijdrit | Greenfell · afdaling → Mountain of Death · variant 3 (tt-mountain-combo-1mzw5m7) | 28.9 | 427 | 1 | 0 |
| Tijdrit | Greenfell · afdaling → Stelvio AI · variant 2 (tt-mountain-combo-1238xta) | 36.1 | 1285 | 1 | 0 |
| Tijdrit | Stelvio AI → Greenfell · variant 2 (tt-mountain-combo-q015a7) | 62.7 | 1655 | 3 | 2 |
| Tijdrit | Stelvio AI → Mountain of Death · variant 1 (tt-mountain-combo-1t12k7s) | 41.4 | 1491 | 2 | 0 |
| Tijdrit | Stelvio AI → Mountain of Death · afdaling (tt-mountain-combo-p1ivdq) | 48.2 | 1491 | 1 | 1 |
| Tijdrit | Stelvio AI → Mountain of Death · variant 2 (tt-mountain-combo-1e9e1y0) | 42.0 | 1492 | 2 | 0 |
| Tijdrit | Stelvio AI · afdaling → Greenfell · variant 3 (tt-mountain-combo-vuqqot) | 46.0 | 484 | 2 | 2 |
| Tijdrit | Stelvio AI · afdaling → Greenfell · variant 2 (tt-mountain-combo-5m95c5) | 36.2 | 426 | 2 | 1 |
| Tijdrit | Stelvio AI · afdaling → Mountain of Death · variant 1 (tt-mountain-combo-1nhr972) | 24.7 | 320 | 1 | 0 |
| Tijdrit | Stelvio AI · afdaling → Mountain of Death · afdaling · variant 1 (tt-mountain-combo-1nx71yc) | 31.5 | 320 | 0 | 1 |
| Tijdrit | Stelvio AI · afdaling → Mountain of Death · variant 2 (tt-mountain-combo-axsr4y) | 25.3 | 321 | 1 | 0 |
| Tijdrit | Stelvio AI · afdaling → Greenfell · variant 1 (tt-mountain-combo-poty1v) | 23.5 | 320 | 2 | 0 |
| Tijdrit | Stelvio AI · afdaling → Mountain of Death · variant 5 (tt-mountain-combo-f9lyuy) | 48.1 | 489 | 1 | 2 |
| Tijdrit | Stelvio AI · afdaling → Mountain of Death · afdaling · variant 3 (tt-mountain-combo-cnx28w) | 54.9 | 489 | 0 | 2 |
| Tijdrit | Stelvio AI · afdaling → Mountain of Death · variant 6 (tt-mountain-combo-1gwa09y) | 48.7 | 490 | 1 | 2 |
| Tijdrit | Stelvio AI · afdaling → Mountain of Death · variant 3 (tt-mountain-combo-1yq4z4c) | 38.3 | 431 | 1 | 0 |
| Tijdrit | Stelvio AI · afdaling → Mountain of Death · afdaling · variant 2 (tt-mountain-combo-1a792ky) | 45.1 | 431 | 0 | 0 |
| Tijdrit | Stelvio AI · afdaling → Mountain of Death · variant 4 (tt-mountain-combo-7kia9w) | 38.9 | 432 | 1 | 0 |
| Tijdrit | Mountain of Death → Stelvio AI · variant 3 (tt-mountain-combo-1go09xx) | 54.9 | 1663 | 2 | 2 |
| Tijdrit | Mountain of Death → Greenfell · variant 3 (tt-mountain-combo-w3vlwz) | 45.0 | 799 | 3 | 2 |
| Tijdrit | Mountain of Death → Stelvio AI · variant 2 (tt-mountain-combo-rxqm7x) | 45.1 | 1605 | 2 | 1 |
| Tijdrit | Mountain of Death → Greenfell · variant 2 (tt-mountain-combo-wn4k1n) | 35.2 | 741 | 3 | 1 |
| Tijdrit | Mountain of Death → Greenfell · variant 1 (tt-mountain-combo-o9cx78) | 27.2 | 640 | 3 | 0 |
| Tijdrit | Mountain of Death → Stelvio AI · variant 1 (tt-mountain-combo-6p4f8x) | 31.5 | 1494 | 2 | 0 |
| Tijdrit | Mountain of Death → Stelvio AI · afdaling (tt-mountain-combo-1nc2z32) | 48.2 | 1491 | 1 | 1 |
| Tijdrit | Mountain of Death → Stelvio AI · afdaling → Greenfell (tt-mountain-combo-18d1h8a) | 57.8 | 1811 | 3 | 1 |
| Tijdrit | Mountain of Death · afdaling → Stelvio AI · variant 6 (tt-mountain-combo-17pshqp) | 48.7 | 1347 | 1 | 2 |
| Tijdrit | Mountain of Death · afdaling → Greenfell · variant 6 (tt-mountain-combo-roy2of) | 38.8 | 483 | 2 | 2 |
| Tijdrit | Mountain of Death · afdaling → Stelvio AI · variant 4 (tt-mountain-combo-1pmrk4h) | 38.8 | 1289 | 1 | 1 |
| Tijdrit | Mountain of Death · afdaling → Greenfell · variant 4 (tt-mountain-combo-bww4jj) | 29.0 | 425 | 2 | 1 |
| Tijdrit | Mountain of Death · afdaling → Greenfell · variant 3 (tt-mountain-combo-5nif20) | 21.0 | 324 | 2 | 0 |
| Tijdrit | Mountain of Death · afdaling → Stelvio AI · variant 2 (tt-mountain-combo-1ee48md) | 25.3 | 1179 | 1 | 0 |
| Tijdrit | Mountain of Death · afdaling → Stelvio AI · afdaling · variant 2 (tt-mountain-combo-1vki7fu) | 42.0 | 1175 | 0 | 1 |
| Tijdrit | Mountain of Death · afdaling → Stelvio AI · afdaling → Greenfell · variant 2 (tt-mountain-combo-12rzvse) | 51.6 | 1495 | 2 | 1 |
| Tijdrit | Mountain of Death · afdaling → Stelvio AI · variant 5 (tt-mountain-combo-1ye7htu) | 48.1 | 1346 | 1 | 2 |
| Tijdrit | Mountain of Death · afdaling → Greenfell · variant 5 (tt-mountain-combo-1kllkbi) | 38.2 | 482 | 2 | 2 |
| Tijdrit | Mountain of Death · afdaling → Stelvio AI · variant 3 (tt-mountain-combo-yaxh56) | 38.3 | 1288 | 1 | 1 |
| Tijdrit | Mountain of Death · afdaling → Greenfell · variant 1 (tt-mountain-combo-19g6cm) | 28.4 | 424 | 2 | 1 |
| Tijdrit | Mountain of Death · afdaling → Greenfell · variant 2 (tt-mountain-combo-d2v6k5) | 20.4 | 323 | 2 | 0 |
| Tijdrit | Mountain of Death · afdaling → Stelvio AI · variant 1 (tt-mountain-combo-sjg13s) | 24.7 | 1178 | 1 | 0 |
| Tijdrit | Mountain of Death · afdaling → Stelvio AI · afdaling · variant 1 (tt-mountain-combo-v7ldaj) | 41.4 | 1174 | 0 | 1 |
| Tijdrit | Mountain of Death · afdaling → Stelvio AI · afdaling → Greenfell · variant 1 (tt-mountain-combo-14q79hl) | 51.1 | 1494 | 2 | 1 |
| Tijdrit | Valkenberg – Steenbeekdries · Vlaamse combinatie (tt-mountain-combo-13azems) | 1.6 | 80 | 2 | 0 |
| Tijdrit | Koppenberg – Berendries · Vlaamse combinatie (tt-mountain-combo-1gxxnm) | 1.9 | 134 | 2 | 0 |
| Tijdrit | Berg Ten Houte – Kanarieberg · Vlaamse combinatie (tt-mountain-combo-1pt0tx5) | 2.1 | 113 | 2 | 0 |
| Simulatie | Hoek van Holland – Noordwijk (sim-coast-hoeken-noordwijk) | 41.9 | 111 | 0 | 0 |
| Simulatie | Noordwijk – Hoek van Holland (sim-coast-noordwijk-hoeken) | 41.8 | 108 | 0 | 0 |
| Simulatie | Hoek van Holland – Scheveningen (sim-coast-hoeken-scheveningen) | 20.9 | 45 | 0 | 0 |
| Simulatie | Scheveningen – Noordwijk (sim-coast-scheveningen-noordwijk) | 21.0 | 67 | 0 | 0 |
| Simulatie | Noordwijk – Scheveningen (sim-coast-noordwijk-scheveningen) | 21.1 | 71 | 0 | 0 |
| Simulatie | Scheveningen – Hoek van Holland (sim-coast-scheveningen-hoeken) | 20.7 | 37 | 0 | 0 |
| Simulatie | Sellaronda · tegen de klok in (sim-sellaronda-forward) | 51.5 | 1734 | 4 | 3 |
| Simulatie | Sellaronda · met de klok mee (sim-sellaronda-reverse) | 51.5 | 1732 | 4 | 2 |
| Simulatie | Gardena – Sella (Sellaronda) (sim-sella-gardena-sella-forward) | 11.1 | 392 | 1 | 2 |
| Simulatie | Passo Sella · klim · heenrichting (sim-sella-pass-gardena-sella-forward) | 5.3 | 372 | 1 | 0 |
| Simulatie | Sella – Pordoi (Sellaronda) (sim-sella-sella-pordoi-forward) | 12.0 | 462 | 1 | 1 |
| Simulatie | Passo Pordoi · klim · heenrichting (sim-sella-pass-sella-pordoi-forward) | 6.4 | 428 | 1 | 0 |
| Simulatie | Pordoi – Campolongo (Sellaronda) (sim-sella-pordoi-campolongo-forward) | 13.3 | 282 | 1 | 0 |
| Simulatie | Passo Campolongo · klim · heenrichting (sim-sella-pass-pordoi-campolongo-forward) | 4.0 | 282 | 1 | 0 |
| Simulatie | Campolongo – Gardena (Sellaronda) (sim-sella-campolongo-gardena-forward) | 15.2 | 597 | 1 | 0 |
| Simulatie | Passo Gardena · klim · heenrichting (sim-sella-pass-campolongo-gardena-forward) | 9.0 | 597 | 1 | 0 |
| Simulatie | Campolongo – Pordoi (Sellaronda) (sim-sella-campolongo-pordoi-reverse) | 13.2 | 644 | 1 | 0 |
| Simulatie | Passo Pordoi · klim · tegenrichting (sim-sella-pass-campolongo-pordoi-reverse) | 9.3 | 644 | 1 | 0 |
| Simulatie | Pordoi – Sella (Sellaronda) (sim-sella-pordoi-sella-reverse) | 12.0 | 458 | 1 | 2 |
| Simulatie | Passo Sella · klim · tegenrichting (sim-sella-pass-pordoi-sella-reverse) | 5.6 | 435 | 1 | 0 |
| Simulatie | Sella – Gardena (Sellaronda) (sim-sella-sella-gardena-reverse) | 11.1 | 276 | 1 | 0 |
| Simulatie | Passo Gardena · klim · tegenrichting (sim-sella-pass-sella-gardena-reverse) | 5.8 | 264 | 1 | 0 |
| Simulatie | Gardena – Campolongo (Sellaronda) (sim-sella-gardena-campolongo-reverse) | 15.1 | 354 | 1 | 0 |
| Simulatie | Passo Campolongo · klim · tegenrichting (sim-sella-pass-gardena-campolongo-reverse) | 6.2 | 353 | 1 | 0 |
| Simulatie | La Marmotte via Glandon (sim-marmotte-glandon) | 175.2 | 5643 | 4 | 18 |
| Simulatie | La Marmotte via Croix de Fer (sim-marmotte-croix) | 178.0 | 5950 | 4 | 25 |
| Simulatie | Col du Glandon · noordzijde (sim-glandon-north-forward) | 19.9 | 1480 | 1 | 0 |
| Simulatie | Col du Glandon · noordzijde · 1e stuk (sim-glandon-north-forward-part-1) | 6.6 | 467 | 0 | 1 |
| Simulatie | Col du Glandon · noordzijde · 2e stuk (sim-glandon-north-forward-part-2) | 6.6 | 391 | 0 | 2 |
| Simulatie | Col du Glandon · noordzijde · 3e stuk (sim-glandon-north-forward-part-3) | 6.6 | 594 | 1 | 0 |
| Simulatie | Col du Glandon · noordzijde · 1e helft (sim-glandon-north-forward-half-1) | 10.0 | 639 | 0 | 2 |
| Simulatie | Col du Glandon · noordzijde · 2e helft (sim-glandon-north-forward-half-2) | 10.0 | 818 | 1 | 0 |
| Simulatie | Col du Glandon · noordzijde · afdaling (sim-glandon-north-reverse) | 19.9 | 39 | 0 | 0 |
| Simulatie | Col du Glandon · noordzijde · afdaling · 1e helft (sim-glandon-north-reverse-half-1) | 10.0 | 2 | 0 | 0 |
| Simulatie | Col du Glandon · noordzijde · afdaling · 2e helft (sim-glandon-north-reverse-half-2) | 10.0 | 14 | 0 | 0 |
| Simulatie | Col de la Croix de Fer · oostzijde (sim-croix-east-forward) | 28.4 | 1781 | 1 | 0 |
| Simulatie | Col de la Croix de Fer · oostzijde · 1e stuk (sim-croix-east-forward-part-1) | 9.5 | 632 | 0 | 5 |
| Simulatie | Col de la Croix de Fer · oostzijde · 2e stuk (sim-croix-east-forward-part-2) | 9.5 | 459 | 0 | 3 |
| Simulatie | Col de la Croix de Fer · oostzijde · 3e stuk (sim-croix-east-forward-part-3) | 9.5 | 644 | 1 | 0 |
| Simulatie | Col de la Croix de Fer · oostzijde · 1e helft (sim-croix-east-forward-half-1) | 14.2 | 904 | 0 | 7 |
| Simulatie | Col de la Croix de Fer · oostzijde · 2e helft (sim-croix-east-forward-half-2) | 14.2 | 840 | 1 | 1 |
| Simulatie | Col de la Croix de Fer · oostzijde · afdaling (sim-croix-east-reverse) | 28.4 | 313 | 0 | 7 |
| Simulatie | Col de la Croix de Fer · oostzijde · afdaling · 1e helft (sim-croix-east-reverse-half-1) | 14.2 | 16 | 0 | 1 |
| Simulatie | Col de la Croix de Fer · oostzijde · afdaling · 2e helft (sim-croix-east-reverse-half-2) | 14.2 | 262 | 0 | 6 |
| Simulatie | Col du Galibier · noordzijde (sim-galibier-north-forward) | 22.9 | 1268 | 1 | 2 |
| Simulatie | Col du Galibier · noordzijde · 1e stuk (sim-galibier-north-forward-part-1) | 7.6 | 185 | 0 | 3 |
| Simulatie | Col du Galibier · noordzijde · 2e stuk (sim-galibier-north-forward-part-2) | 7.6 | 444 | 0 | 1 |
| Simulatie | Col du Galibier · noordzijde · 3e stuk (sim-galibier-north-forward-part-3) | 7.6 | 630 | 1 | 0 |
| Simulatie | Col du Galibier · noordzijde · 1e helft (sim-galibier-north-forward-half-1) | 11.4 | 373 | 0 | 3 |
| Simulatie | Col du Galibier · noordzijde · 2e helft (sim-galibier-north-forward-half-2) | 11.4 | 887 | 1 | 0 |
| Simulatie | Col du Galibier · noordzijde · afdaling (sim-galibier-north-reverse) | 22.9 | 201 | 1 | 0 |
| Simulatie | Col du Galibier · noordzijde · afdaling · 1e helft (sim-galibier-north-reverse-half-1) | 11.5 | 0 | 0 | 0 |
| Simulatie | Col du Galibier · noordzijde · afdaling · 2e helft (sim-galibier-north-reverse-half-2) | 11.5 | 192 | 1 | 0 |
| Simulatie | Col du Télégraphe · noordzijde (sim-telegraphe-north-forward) | 12.0 | 883 | 1 | 0 |
| Simulatie | Col du Télégraphe · noordzijde · 1e stuk (sim-telegraphe-north-forward-part-1) | 4.0 | 301 | 0 | 1 |
| Simulatie | Col du Télégraphe · noordzijde · 2e stuk (sim-telegraphe-north-forward-part-2) | 4.0 | 293 | 0 | 1 |
| Simulatie | Col du Télégraphe · noordzijde · 3e stuk (sim-telegraphe-north-forward-part-3) | 4.0 | 271 | 1 | 0 |
| Simulatie | Col du Télégraphe · noordzijde · 1e helft (sim-telegraphe-north-forward-half-1) | 6.0 | 461 | 0 | 1 |
| Simulatie | Col du Télégraphe · noordzijde · 2e helft (sim-telegraphe-north-forward-half-2) | 6.0 | 406 | 1 | 0 |
| Simulatie | Col du Télégraphe · noordzijde · afdaling (sim-telegraphe-north-reverse) | 12.0 | 37 | 0 | 1 |
| Simulatie | Col du Télégraphe · noordzijde · afdaling · 1e helft (sim-telegraphe-north-reverse-half-1) | 6.0 | 17 | 0 | 1 |
| Simulatie | Col du Télégraphe · noordzijde · afdaling · 2e helft (sim-telegraphe-north-reverse-half-2) | 6.0 | 4 | 0 | 0 |
| Simulatie | Alpe d’Huez · klassieke klim (sim-huez-classic-rifnel-forward) | 14.7 | 1159 | 1 | 0 |
| Simulatie | Alpe d’Huez · klassieke klim · 1e stuk (sim-huez-classic-rifnel-forward-part-1) | 4.9 | 402 | 0 | 1 |
| Simulatie | Alpe d’Huez · klassieke klim · 2e stuk (sim-huez-classic-rifnel-forward-part-2) | 4.9 | 403 | 0 | 2 |
| Simulatie | Alpe d’Huez · klassieke klim · 3e stuk (sim-huez-classic-rifnel-forward-part-3) | 4.9 | 340 | 1 | 0 |
| Simulatie | Alpe d’Huez · klassieke klim · 1e helft (sim-huez-classic-rifnel-forward-half-1) | 7.3 | 606 | 0 | 1 |
| Simulatie | Alpe d’Huez · klassieke klim · 2e helft (sim-huez-classic-rifnel-forward-half-2) | 7.3 | 539 | 1 | 0 |
| Simulatie | Alpe d’Huez · klassieke klim · afdaling (sim-huez-classic-rifnel-reverse) | 14.7 | 29 | 0 | 0 |
| Simulatie | Alpe d’Huez · klassieke klim · afdaling · 1e helft (sim-huez-classic-rifnel-reverse-half-1) | 7.4 | 12 | 0 | 0 |
| Simulatie | Alpe d’Huez · klassieke klim · afdaling · 2e helft (sim-huez-classic-rifnel-reverse-half-2) | 7.4 | 6 | 0 | 0 |
| Simulatie | Glandon ↔ Croix de Fer · verbinding (sim-summit-connector-forward) | 2.9 | 158 | 1 | 0 |
| Simulatie | Glandon ↔ Croix de Fer · verbinding (sim-summit-connector-reverse) | 2.9 | 13 | 0 | 1 |
| Simulatie | Gardena → Sella → Pordoi (sim-combo-sella-gardena-sella-pordoi) | 23.1 | 854 | 2 | 3 |
| Simulatie | Pordoi → Sella → Gardena (sim-combo-sella-gardena-sella-pordoi-return) | 23.1 | 734 | 2 | 2 |
| Simulatie | Sella → Pordoi → Campolongo (sim-combo-sella-sella-pordoi-campolongo) | 25.3 | 744 | 2 | 1 |
| Simulatie | Campolongo → Pordoi → Sella (sim-combo-sella-sella-pordoi-campolongo-return) | 25.2 | 1103 | 2 | 2 |
| Simulatie | Pordoi → Campolongo → Gardena (sim-combo-sella-pordoi-campolongo-gardena) | 28.5 | 879 | 2 | 0 |
| Simulatie | Gardena → Campolongo → Pordoi (sim-combo-sella-pordoi-campolongo-gardena-return) | 28.4 | 998 | 2 | 0 |
| Simulatie | Campolongo → Gardena → Sella (sim-combo-sella-campolongo-gardena-sella) | 26.3 | 990 | 2 | 2 |
| Simulatie | Sella → Gardena → Campolongo (sim-combo-sella-campolongo-gardena-sella-return) | 26.2 | 629 | 2 | 0 |
| Simulatie | Gardena → Sella → Pordoi → Campolongo (sim-combo-sella-gardena-sella-pordoi-campolongo) | 36.4 | 1136 | 3 | 3 |
| Simulatie | Campolongo → Pordoi → Sella → Gardena (sim-combo-sella-gardena-sella-pordoi-campolongo-return) | 36.3 | 1378 | 3 | 2 |
| Simulatie | Sella → Pordoi → Campolongo → Gardena (sim-combo-sella-sella-pordoi-campolongo-gardena) | 40.5 | 1341 | 3 | 1 |
| Simulatie | Gardena → Campolongo → Pordoi → Sella (sim-combo-sella-sella-pordoi-campolongo-gardena-return) | 40.4 | 1456 | 3 | 2 |
| Simulatie | Pordoi → Campolongo → Gardena → Sella (sim-combo-sella-pordoi-campolongo-gardena-sella) | 39.5 | 1272 | 3 | 2 |
| Simulatie | Sella → Gardena → Campolongo → Pordoi (sim-combo-sella-pordoi-campolongo-gardena-sella-return) | 39.5 | 1274 | 3 | 0 |
| Simulatie | Campolongo → Gardena → Sella → Pordoi (sim-combo-sella-campolongo-gardena-sella-pordoi) | 38.3 | 1452 | 3 | 3 |
| Simulatie | Pordoi → Sella → Gardena → Campolongo (sim-combo-sella-campolongo-gardena-sella-pordoi-return) | 38.2 | 1088 | 3 | 2 |
| Simulatie | Sella → Pordoi → Campolongo → Gardena → Sella (sim-combo-sella-sella-pordoi-campolongo-gardena-sella) | 51.6 | 1733 | 3 | 5 |
| Simulatie | Sella → Gardena → Campolongo → Pordoi → Sella (sim-combo-sella-sella-pordoi-campolongo-gardena-sella-return) | 51.5 | 1732 | 3 | 4 |
| Simulatie | Pordoi → Campolongo → Gardena → Sella → Pordoi (sim-combo-sella-pordoi-campolongo-gardena-sella-pordoi) | 51.6 | 1733 | 3 | 6 |
| Simulatie | Pordoi → Sella → Gardena → Campolongo → Pordoi (sim-combo-sella-pordoi-campolongo-gardena-sella-pordoi-return) | 51.5 | 1732 | 3 | 3 |
| Simulatie | Campolongo → Gardena → Sella → Pordoi → Campolongo (sim-combo-sella-campolongo-gardena-sella-pordoi-campolongo) | 51.6 | 1733 | 3 | 4 |
| Simulatie | Campolongo → Pordoi → Sella → Gardena → Campolongo (sim-combo-sella-campolongo-gardena-sella-pordoi-campolongo-return) | 51.5 | 1732 | 3 | 3 |
| Simulatie | Télégraphe → Galibier (sim-combo-telegraphe-galibier) | 34.9 | 2151 | 2 | 2 |
| Simulatie | Galibier → Télégraphe (sim-combo-telegraphe-galibier-return) | 35.0 | 238 | 1 | 1 |
| Simulatie | Glandon → Croix de Fer (sim-combo-glandon-croix) | 51.3 | 1951 | 2 | 7 |
| Simulatie | Croix de Fer → Glandon (sim-combo-glandon-croix-return) | 51.2 | 1833 | 1 | 1 |
| Simulatie | Bourg via Glandon → voet Alpe d’Huez (sim-combo-marmotte-glandon-huez) | 189.9 | 5672 | 4 | 18 |
| Simulatie | voet Alpe d’Huez → Bourg via Glandon (sim-combo-marmotte-glandon-huez-return) | 189.9 | 5671 | 4 | 17 |
| Simulatie | Alpe d’Huez → Bourg via Glandon (sim-reverse-marmotte-glandon) | 175.2 | 4511 | 3 | 17 |
| Simulatie | Bourg via Croix de Fer → voet Alpe d’Huez (sim-combo-marmotte-croix-huez) | 192.7 | 5979 | 4 | 25 |
| Simulatie | voet Alpe d’Huez → Bourg via Croix de Fer (sim-combo-marmotte-croix-huez-return) | 192.6 | 5978 | 4 | 16 |
| Simulatie | Alpe d’Huez → Bourg via Croix de Fer (sim-reverse-marmotte-croix) | 178.0 | 4818 | 3 | 16 |
| Losstaande rit | Corvara → Passo Gardena west (gardena) | 10.6 | 601 | 0 | 1 |
| Losstaande rit | Leckhampton Hill · losse rit (leckhampton) | 11.9 | 228 | 0 | 1 |
| Losstaande rit | Mountain of Death · losse rit (world-tuesday) | 13.8 | 317 | 1 | 0 |
