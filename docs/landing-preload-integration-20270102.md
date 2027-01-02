# Integratiekandidaat startscherm en landschap

Basis `8efe750a` (zichtbare versie `1.20270101.20`). De oorspronkelijke
werkbranch blijft behouden. Deze kandidaat heeft geen eigen zichtbare versie;
de uiteindelijke versie volgt na integratie en browsercontrole.

## Overgenomen wijzigingen

| Oorspronkelijk | Inhoud |
| --- | --- |
| `b3cf6083` | Uitlijning snelle instellingen en pacerpanelen |
| `fd31a784` | Tijdritactie uitlijnen en vormgeven |
| `087e8e5c` | Broninformatie bij instellingen aanvullen |
| `ee1eebff` | Uitgebreide bronbeschrijving uit routedetails; compacte bronlinks blijven zichtbaar |
| `89134bc8` | Albula-scène eerder laden |
| `a6e32496` | Responsieve pacerinstellingen en toetsenbordbediening |
| `652ad6d9` | Compacte Indoor Ride-tegel en historieactie rechts |
| `55adb705` | Laatste vRide- en afwijkende Strava-rit op startscherm |
| `63c480c0` | Gedeelde landschapstextuur en geselecteerde regionale bronnen eerder laden |
| `4257ed6a` | Controle van twaalf collecties en vroeg laden simulatieterrein en Marmotte-bronnen |

## Samenvoeging

Tekstconflicten in `sw.js` en `version.js` zijn opgelost. De cache bevat de
oude en nieuwe pins. `version.js` houdt de main-versie. De externe
powermeterbestanden, live-evidence-bridge, vertalingen en grasshader zijn gelijk
aan de main-basis. De routebibliotheek toont compacte bron- en licentielinks
voor Albula, Ventoux en de betreffende simulaties. Uitgebreide licenties staan
ook bij instellingen en in de bronbestanden.

De oudere startup-commits `8c365a18`, `bccb6803`, `dc120da0`, `6f7d24d3`,
`b26d24ae`, `88dfc79f` en `9b75b394` zijn voorouders van main. De tien
hierboven genoemde commits zijn nog niet in main. De eerdere quick-settings-
wijzigingen `b3cf6083` en `a6e32496` en Albula-preload `89134bc8` zijn dus
onderdeel van deze kandidaat.

102 gerichte CPU-tests geslaagd. Twee verouderde cataloguspins zijn bijgewerkt
naar de werkelijk gebruikte loader 26 en worker 25. Browsercontrole en
laadtijdmeting wachten op een GPU-slot. Geen push of deploy uitgevoerd.

## Vrijgavecontrole 2 januari
Herbaseerd op gepubliceerde .01 (2b0f537d), alle routecorrecties behouden. Lokale statusproef met synthetische account: startpagina, laatste ritten, routekeuze, testtrainer, warm-up en actieve rit (klok 0,57 naar 2,78 s) geslaagd. Geen echte Firebase-requests of fysieke trainer getest. Een aparte laadduurvergelijking ontbreekt. Geen volhistorie extra ophalen, archiefprobe begrensd tot 2 pagina's/20 documenten en eigenaar geisoleerd. Private probe behouden bij oorspronkelijke builder, niet gepubliceerd.
