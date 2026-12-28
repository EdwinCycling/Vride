# Nieuwe landschapsrondes

Acht oorspronkelijke landschappen delen één wegennet. De rondes hebben vloeiende bochten, een eigen hoogteprofiel en een herkenbare aankleding. Twaalf combinaties gebruiken verbindingswegen of verhoogde bruggen. De landen volgen de goedgekeurde landschapsreferenties. De collectie heet Swift landscapes.

## Rondes en hoogtemeters

De afstanden zijn afgerond op hele kilometers. De klimmeters zijn berekend uit de hoogteprofielen van het wegennet.

| Ronde | Type | Afstand | Klimmeters |
|---|---|---:|---:|
| Snowridge Village | Bergen | 22 km | 538 m |
| Mirage Springs | Woestijn | 21 km | 70 m |
| Redstone Narrows | Heuvels | 22 km | 272 m |
| Neon District | Stad | 21 km | 27 m |
| Crown River | Stad | 22 km | 30 m |
| Sakura Castle Gardens | Heuvels | 21 km | 169 m |
| Azure Volcano Coast | Vlak / kust | 22 km | 20 m |
| Sandstone Arches | Woestijn | 22 km | 69 m |

### Combinaties

| Ronde | Categorie | Afstand | Klimmeters |
|---|---|---:|---:|
| Leckhampton & Snowridge Village | Bestaande route + landschap | 35 km | 872 m |
| Leckhampton, Snowridge & Mirage Springs · lange combinatie | Bestaande route + twee landschappen, lang | 53 km | 1021 m |
| Crown River · brugronde | Brugronde | 20 km | 36 m |
| Azure Volcano Coast · brugronde | Brugronde | 20 km | 27 m |
| Snowridge Village & Mirage Springs | Twee landschappen | 40 km | 687 m |
| Mirage Springs & Redstone Narrows | Twee landschappen | 40 km | 223 m |
| Redstone Narrows & Neon District | Twee landschappen | 40 km | 176 m |
| Crown River & Sakura Castle Gardens | Twee landschappen | 40 km | 223 m |
| Sakura Castle Gardens & Azure Volcano Coast | Twee landschappen | 40 km | 226 m |
| Azure Volcano Coast & Sandstone Arches | Twee landschappen | 40 km | 72 m |
| Snowridge Village & Crown River | Twee landschappen | 38 km | 742 m |
| Neon District & Sandstone Arches | Twee landschappen | 37 km | 50 m |

## Uitvoering

De herkenningspunten zijn oorspronkelijk gemodelleerd in Blender. De terreinverlichting, vegetatie, waterpartijen en wegdetails worden in de rit zelf weergegeven. De omgeving streamt details in de buurt van de fietser.

De modellen zijn opnieuw te bouwen met Blender via

    blender -b --python tools/build-scenic-landmarks.py -- assets/scenic-loops

De zadelcamera is met 100% detail gecontroleerd via de echte ritrenderer. De controles voor lengte, hoogte, bochten, aansluitingen en GLB-bestanden staan in tools/scenic-loops.test.mjs. De visuele controle staat in tools/scenic-loops-browser.py.

## Visuele referenties

De openbare Zwift-pagina’s zijn gebruikt als inspiratie voor landschapstypen. De modellen en routegeometrie zijn voor vRide gemaakt.

- [Alpenlandschap](https://www.zwift.com/eu/news/25772-roads-of-watopia-patrick-tan)
- [Woestijn](https://www.zwift.com/ko/news/14379-jet-to-the-desert)
- [Rotslandschap](https://www.zwift.com/uk/news/23269-exploring-beyond-may-field)
- [Neonstad](https://news.zwift.com/en-WW/204748-enter-the-bright-neon-lights-of-nighttime-neokyo/)
- [Rivierstad](https://www.zwift.com/uk/news/13107-race-recon-london-loop)
- [Japanse tuinen](https://www.zwift.com/eu/news/26130-yumezi-routes)
- [Vulkanische kust](https://news.zwift.com/en-WW/220024-cruise-through-the-coastal-oasis-of-urukazi/)
## Bestaande objecten en detailniveaus

De begroeiing vlak bij de fietser gebruikt de oorspronkelijke Vride-florabibliotheek met 16 boomvormen, 9 struiken en 5 grassen. De keuze volgt het landschap en de vaste positie van de plant. Voor de kersenbloesem is een aparte bloesietextuur op een bestaande boomvorm toegepast. De grove modellen blijven op afstand zichtbaar. De oorspronkelijke dierenmodellen en hun animaties worden via de regionale wegbermplanner ingezet. Welke dieren verschijnen, hangt af van de positie en veilige ondergrond.

De zes nieuwe straatgevels zijn met Blender opgebouwd. Op korte afstand tonen ze kozijnen, deuren, luifels en belettering. Verder weg gebruikt de renderer de lichtere bestaande gevels. De weg- en hoogteprofielen blijven ongewijzigd.

    blender -b --python tools/grow-flora.py -- --understory-only
    blender -b --python tools/build-scenic-streets.py -- assets/scenic-loops
    node --test tools/scenic-foreground.test.mjs

## Swift landscapes

De landschappen gebruiken Zwitserland (Snowridge), de Verenigde Staten (Mirage, Redstone en Arches), Japan (Neon en Sakura), het Verenigd Koninkrijk (Crown) en Indonesië (Azure) als inspiratie. Combinaties tonen alle bezochte landen. Verbindingswegen voegen geen land toe.

De collectie bevat ook de aangrenzende landschapscombinaties en combinaties met Leckhampton. De langere combinatie met Mirage is ongeveer 53 km. De acht afzonderlijke rondes blijven 21–22 km. De verhoogde aansluiting bij Snowridge kruist bestaande wegen op een afzonderlijk niveau.

    node --test tools/swift-landscapes.test.mjs tools/scenic-loops.test.mjs
