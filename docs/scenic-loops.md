# Nieuwe landschapsrondes

Acht oorspronkelijke landschappen delen één wegennet. De rondes hebben vloeiende bochten, een eigen hoogteprofiel en een herkenbare aankleding. Acht gecombineerde rondes gebruiken de verbindingswegen of de verhoogde bruggen. Er zijn bewust nog geen landen toegewezen.

## Rondes en hoogtemeters

De afstanden zijn afgerond op hele kilometers. De klimmeters zijn berekend uit de hoogteprofielen van het wegennet.

| Ronde | Type | Afstand | Klimmeters | Steilste profieldeel |
|---|---|---:|---:|---:|
| Snowridge Village | Bergen | 22 km | 538 m | 15% |
| Mirage Springs | Woestijn | 21 km | 70 m | 2% |
| Redstone Narrows | Heuvels | 22 km | 272 m | 7% |
| Neon District | Stad | 21 km | 27 m | 1% |
| Crown River | Stad | 22 km | 30 m | 1% |
| Sakura Castle Gardens | Heuvels | 21 km | 169 m | 4% |
| Azure Volcano Coast | Vlak / kust | 22 km | 20 m | 0% |
| Sandstone Arches | Woestijn | 22 km | 69 m | 1% |
| Crown River Â· brugronde | Combinatie | 20 km | 36 m | 10% |
| Azure Volcano Coast Â· brugronde | Combinatie | 20 km | 27 m | 10% |
| Snowridge Village & Mirage Springs | Combinatie | 40 km | 687 m | 15% |
| Redstone Narrows & Neon District | Combinatie | 40 km | 176 m | 7% |
| Sakura Castle Gardens & Azure Volcano Coast | Combinatie | 40 km | 226 m | 4% |
| Azure Volcano Coast & Sandstone Arches | Combinatie | 40 km | 72 m | 1% |
| Snowridge Village & Crown River | Combinatie | 38 km | 742 m | 16% |
| Neon District & Sandstone Arches | Combinatie | 37 km | 50 m | 1% |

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
