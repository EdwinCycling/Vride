# Vride — UI- en visuele inventaris

## 1. Visuele richting

De app combineert een fotorealistisch bedoelde Three.js-omgeving met een sobere overlay-interface. De interface gebruikt een donkerbruin/zwart vlak, semi-transparante panelen, afgeronde kaarten en een gedempte zand-/goudkleur als accent. Koppen zijn licht en groot; cijfers gebruiken tabular numerals. De rendering gebruikt ACES filmic tone mapping, exposure `0.33`, schaduwen, een fysieke hemel en een post-processing composer met bloom.

Dit is een beschrijving van CSS en renderingparameters; er is geen schermopname of browserinspectie uitgevoerd.

## 2. Scherminventaris

| Scherm/regio | Inhoud | Belangrijkste bediening |
|---|---|---|
| Launcher (`#landing`) | Merk/titel, routekaarten, routepreview, GPX creator en ride setup. | Routes, trainer, Road Feel, hartslag, wind, geluid, settings, profiel, hills, weather, Start ride. |
| Route-preview | Leaflet-kaart met vier kaartlagen, routecijfers en canvas-hoogteprofiel. | Laagkeuze/zoom, routekaartselectie. |
| Ritcanvas (`#c`) | Fullscreen 3D-landschap/weg, weersimulatie, optionele windstrepen en rijderscamera. | Toetsen, muis, overlay-controls. |
| Metrics (`#metrics`) | Dynamisch gekozen telemetriekaarten. | Instelbaar via Settings; optioneel links als verticale zijbalk. |
| Ride controls (`#ctl`) | Vermogenslider, skip, voice, course, trainerhelling, hide, log en settings. | Directe controls en toetsen/spraak. Enkele knoppen zijn conditioneel verborgen. |
| Settings overlay | Devices, detailniveau, venster, geluid, weer, optionele wind Beaufort 1–7/richting, zijbalk, routeprofiel, riderprofiel, metrics en privacy. | Form-controls, connecties, reset en sluiten. |
| Ride log | Totalen, recente ritregels en wissen. | Open/sluit en bevestig wissen. |
| Privacy banner | Keuze externe kaarten toelaten/weigeren. | Allow maps / No external maps. |
| Statuslabels | Oppervlak en Live Route status. | Statusweergave; geen afzonderlijke bediening. |

## 3. Interactie- en statepatronen

- Launcher routekaarten krijgen een goudkleurige rand/achtergrond bij selectie.
- Settings en launcher zijn full-screen overlays met scrollbare binnenpanelen.
- Clean mode verwijdert bijna alle overlays voor een vrije kijkervaring.
- De metrics-zijbalk blijft juist bij clean mode staan en laat metrics links zien.
- Device-knoppen tonen verbinding/herverbinding en mogelijkheden afhankelijk van trainer en browser.
- De launcher en Settings bevatten een keuze voor de rijpositie links, midden of rechts; de camera glijdt geleidelijk naar de gekozen positie.
- Weather is een keuze met zichtbare mode-tekst; in het spel verandert de scène via verlichting, lucht, fog, neerslag en oppervlak.
- Oppervlaktestatus wordt alleen voor Surface Lab getoond.

## 4. Responsive gedrag

Bij schermbreedtes tot 760 px:

- Launcher en settings schakelen naar één kolom.
- Routekaarten schakelen naar één kolom.
- GPX-samenvatting schakelt naar twee kolommen.
- Metrics verschijnen in twee kolommen onderin.
- Statuslabels schuiven omhoog om overlap met metrics te beperken.

Geen aparte touch-ergonomie of landscape/tablet breakpoint is vastgelegd. Op telefoons vraagt de grote WebGL-scène en bediening in overlay om echte apparaatvalidatie.

## 5. Grafische inhoud

### Procedurele vallei

Noise/fBm/ridged noise genereert bergvormen en omliggend terrein. Procedurale geometry/textures omvatten asfalt, natte weg, berm, gras, bomen, struiken, rotsen, chalets, hooibalen, rook, wolken, mist, regen en sneeuw. Een vaste random seed maakt veel scenery deterministisch.

### Leckhampton

Een hoogtegrid uit Environment Agency LiDAR stuurt terrein en weg. OSM-export geeft wegen, gebouwen, bos, bomen, heggen en muren. De app combineert het data-terrein met decoratieve vegetatie en lokale wegmaterialen.

### Lighting en post-processing

De Three.js scène gebruikt een Sky-object en zonlicht, hemisferisch licht, environment-map sampling, zachte schaduwen en `EffectComposer` met render/bloom/shader/output passes. Weerstanden wijzigen exposure en fog; wetweer gebruikt een aangepaste wegtextuur en glans.

## 6. Typografie, contrast en toegankelijkheidsinventaris

- UI-labels zijn klein en vaak in uppercase met letterspacing; metrics zijn groot en licht.
- Settings-dialog heeft `role=dialog`, `aria-modal` en `aria-labelledby`. Vermogenslider, hill steppers en enkele knoppen hebben labels/titles.
- In de aangetroffen markup is geen zichtbaar focus-management voor dialog, skip-link of brede ARIA-labeling van alle iconische of symbolische controls vastgelegd.
- De DOM bevat twee canvassen: de volledige 3D-scène en hoogteprofiel; betekenisvolle alternatieve samenvatting voor de 3D-scène is niet aangetroffen.
- De ride controls en statusweergave vertrouwen deels op visuele positie, kleine tekst en kleur.

Dit zijn codebevindingen, geen audit tegen WCAG of handmatige keyboardtest.

## 7. Visuele aandachtspunten voor de volgende iteratie

1. Controleer contrast van 8–12 px tekst op translucente panelen in alle weersvarianten.
2. Voeg duidelijke keyboard focus states en focus-trap/terugkeer bij settings en launcher toe.
3. Geef route/weer/connected states naast kleur ook tekst of pictogramlabels.
4. Valideer mobiele viewporthoogte, scrollgedrag en virtuele toetsenborden.
5. Voeg een toegankelijke ritstatus toe voor power, speed, grade en voortgang zonder dat screen reader gebruikers de snelle animatielus moeten volgen.
