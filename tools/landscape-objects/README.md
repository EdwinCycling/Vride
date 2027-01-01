# Gedeelde landschapsobjecten

De bibliotheek staat in `assets/landscape-objects/`. Gebruik de vaste ID's uit
`catalog.mjs` bij het bouwen van routes. De route bepaalt de positie, schaal en
oriëntatie. Modellen worden per ID één keer geladen en kunnen als afzonderlijke
objecten worden geïnstantieerd. De catalogus bevat ook fabrieken voor spoor,
funderingen, wateroppervlakken, tunnels en een treincabine.

## Een model bewerken

Open `tools/landscape-objects/albula-assets.blend` in Blender. De vier
modelcollecties zijn als Blender-assets gemarkeerd. Bewaar wijzigingen aan het
bestand. Exporteer daarna de collecties vanuit de projectmap

```bash
blender -b tools/landscape-objects/albula-assets.blend -P tools/landscape-objects/export_assets.py -- --output assets/landscape-objects/models
node tools/landscape-objects/manifest.mjs
node tools/landscape-objects/verify.mjs
node tools/build-netlify.cjs
```

De koppeling tussen collectienamen en GLB-bestanden staat in
`blender-collections.json`. Houd de oorsprong op het grondvlak en gebruik
meters. De routes verwachten een Y-as omhoog in GLB. De spoorvoertuigen liggen
met hun lengte langs de X-as.

Voor een nieuw model voeg je een gemarkeerde collectie in Blender toe, registreer
je de collectie in `blender-collections.json` en voeg je een stabiel ID toe aan
`catalog.mjs`. Exporteer en controleer daarna het manifest. Bij wijzigingen aan
de oorspronkelijke procedurele Albula-modellen staan de generators in
`tools/albula/build_models.py`. Gebruik die alleen als je de bestaande
Blender-bewerkingen bewust wilt vervangen.

## Een route koppelen

Gebruik `createLandscapeObjectLibrary` met een GLTFLoader. `load(id)` geeft
een gedeeld model terug. `instantiate(id)` geeft een onafhankelijke kopie van
de objecthiërarchie. Geometrie en materialen worden gedeeld. Kloon een materiaal
voordat je het per instantie wijzigt.

De fabrieken in de catalogus leveren herbruikbare geometrie en materialen.
De treincabine en tunneldoorsnede zijn ook als zelfstandige fabrieken beschikbaar.
De plaatsing op het landschap blijft bij de route. De trein rijdt in de
Albulascène over het gemapte spoor. Het model is geïnspireerd op RhB-materieel
en bevat geen officieel logo.

Het manifest genereert per GLB een inhoudsversie in `model-revisions.mjs`.
De browser gebruikt die versie in de model-URL. Na publicatie en herladen
halen alle gekoppelde routes automatisch het bijgewerkte model op. Een al
lopende rit behoudt de geladen versie tot de scène opnieuw wordt geopend.

Het centrale catalogusmanifest bevat precies de geregistreerde objecten en de
catalogusmodules. Bestaande zelfstandige kits zoals Herriot behouden hun eigen
manifest totdat hun registratie expliciet wordt geïntegreerd. Voeg geen
losse bestanden toe aan het catalogusmanifest zonder registratie.
