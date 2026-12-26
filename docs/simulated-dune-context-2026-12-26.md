# Northern coastal dune context — 26 Dec 2026

The existing public preview `coast-northbound-36894` explicitly identifies its
105 m landscape window as **Noordelijk duingebied**. Packet SHA-256
`5eb20ad02488e26beb28002e9cfc1fee6ac3c3aea06e2f1a25d52bd226a89704`, source offer
SHA-256 `05c95cf696148dd890e4c083df992dffc78cf7a32694b62af5fd012a20299b2b`.
The source attribution credits Kadaster/BGT via PDOK CC0 1.0 scene context and
representative vegetation authored by Edwin/vRide (user-project MIT). These are
illustrative plants, not surveyed species coordinates or an official dune map.

Only 184 horizontal representative flora anchors and normalized original grass
form prototypes (368 and 96 triangles) are carried into the virtual simulation.
Public source camera-to-RD alignment residual 2.167 m; explicit direct segment
projection places the center within 0.057/0.125 m of the F/R ride axes near
36.763/5.167 km. This is a local visual adaptation: no source preview road,
terrain elevation, survey relief or geometric landscape release.

A bounded local sand material mask extends to 158 m with a soft irregular fade,
only on dry existing ground, preserving the existing sea mask and sand values
outside that region. A paler representative coastal sand tint and toned-down
wind ripple texture only apply to this local dune region; Sahara and all other
regions keep their prior material appearance. Existing rendered terrain heights
and slopes provide the underlying relief, without modifying road or physical
terrain. Source grass anchors and deterministic authored infill are grounded on
intact terrain outside the road cut, instanced at detail-dependent complexity;
authored infill is not a map of botanical locations. Additional near-saddle grass
uses the actual triangulated virtual cut faces, with its roots embedded at the
barycentric face height and a strict minimum road-axis clearance. The existing
road cut and ordinary grass generation are unchanged outside the optional local
callback. Generic broadleaf trees and houses are suppressed inside this
specifically dune-labelled landscape window, not broadly elsewhere on the coast.

## Evidence and remaining work

Comparison captures taken before and after the change at identical actual
camera stations (offsets -70, -35, 0, +35 m from the matched source center) in
both full directions, graphics detail 75. Offline Chrome test, no actual trainer
or account/history writes. Before: the localized cut and plateau were mostly
bare green; after: source-shaped coastal tufts and pale sandy backdrop. Current
coarse DEM still limits dune skyline shape: this is not a photorealistic or
route-wide dune survey. More source-grounded dune relief, beach/boulevard
context, and the complete Scheveningen harbour remain separate open work.

Reproduce `node tools/build-simulated-dune-context.mjs --check`,
`node --test tools/simulated-dune-context.test.mjs`, actual browser
`python tools/simulated-dune-context-browser.py --out <temporary-folder>`.

Actual detail-75 geometric QA (F/R, same camera positions): 796/797 total tufts
(148 matched public preview anchors each; 570/569 representative land infill;
78/80 authored cut-face plants). 21 modified dry material cells each; zero wet
cells or cells outside the bounded mask changed. Intact-ground plants retain
at least 3.326/3.367 m separation beyond the existing terrain cuts; exact
cut-face plants retain at least 5.051/5.053 m axis separation from pavement.
66 intact terrain rays each, maximum rendered-ground discrepancy <0.00003 m;
78/80 exact cut-face rays, maximum discrepancy 0.000161/0.000218 m; 195 road
pavement rays each, zero missing samples and no root floating. Selected matching saddle views show 101/126 local plant tips within 40 m.
No course distance or climbing meters altered, no JS errors. The last neutral
sand vertex-tint adjustment only reduces the original meadow-green tint where
this local material mask was increased; it changes no geometry or placement.
