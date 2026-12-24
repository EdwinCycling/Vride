# Sleutelstad building kit
Original user-owned MIT assets from Sleutelstad commit 81117bea. See SLEUTELSTAD-LICENSE.txt.
- Paris window/frontage/roof: dist/models/paris/{paris.luik,paris.etalage,paris.mansarde}.glb.
- Italian façades: dist/models/como/Gevels/{como.rosa,como.sole,como.corte}.glb; tower from dist/models/como/Monte/como.campanile.glb.
- Industry: dist/models/fabriek/{schoorsteen-Lite,zaagtand-Lite}.glb.
- Dutch gable profiles are reused via the existing assets/leuven-house-design.js adaptation.
vRide placement is a visual approximation at authored sites, not a reconstruction of actual buildings or new rideable roads.

## Region-aware authored variation additions (private QA)

Byte-identical models from the user-owned Sleutelstad repository at commit `81117bea` (MIT; see `SLEUTELSTAD-LICENSE.txt`):
- Paris frontage: `variation/paris.{balkon,entree,luifel}.glb` from `dist/models/paris/`.
- Como civic facade/loggia: `variation/como.{duomo,loggia}.glb` from `dist/models/como/`.
- Industrial bay variation: `variation/{glas-Lite,laadpoort-Lite,hoek-Lite,kop-links-Lite,kop-rechts-Lite}.glb` from `dist/models/fabriek/`.
- `variation/{entree-Lite,wand-Lite,poort-Lite}.glb` from `dist/models/leeshof/`; used only as reusable facade components, not represented as the library asset itself.

New module `../settlement-architecture-variation.js` chooses deterministic regional palettes and civic archetypes based on the physical settlement identity; it does not change route geometry, terrain, or ride physics. Lowlands/Paris/Borderlands civic models are authored representative structures, not claims about surveyed real landmarks. All additional footprint placement stays inside existing planner clearance/slope/water checks and occurs after the existing village layout is solved. Native browser QA evidence is recorded separately in the private scenery review package; it does not represent route or terrain release approval.

The scenic civic landmarks are deterministic authored interpretations. Opposite-verge lots are preferred only when fully screened for source terrain, water and route clearance; a sampled retaining perimeter follows the rendered terrain, and independent access paths stay outside the cycling corridor. Italian church volume reuses the Como façade on a complete nave. The library uses the Sleutelstad leeshof entrance component, not a purported surveyed library. Landscape geometry, GPS/elevation, ride logic and trainer behavior are unchanged.
