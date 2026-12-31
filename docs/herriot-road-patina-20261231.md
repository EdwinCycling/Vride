# Herriot historic road material — candidate only

## Reference and limits

- Yorkshire Dales National Park, [Buttertubs Pass](https://www.yorkshiredales.org.uk/points-of-interest/buttertubs-pass): high moorland road between Swaledale and Wensleydale.
- National Park [Wensleydale landscape character assessment](https://www.yorkshiredales.org.uk/uploads/documents/18-Wensleydale.pdf): narrow historic roads, limestone/gritstone, walled landscape.
- Historic England Archive [Askrigg market cross, 1890–1940](https://historicengland.org.uk/images-books/photos/item/OP12356), [Askrigg Market Place 1896](https://historicengland.org.uk/images-books/photos/item/OP12360). These archival records are context, not a measured 1940 coloured asphalt scan. The proposed warm ash-grey gravel-bound finish is an authored plausible visual; no modern lines added.

## Current problem and scoped source owner

Existing general asphalt atlas painter (`ride.html`) adds 22% damp overlay, long crack strokes and darker wheel paths. Its normal map also repeats. Historical marker 4 in `assets/world-road-materials.js` merely desaturates that base. Actual .18 native forward Wensleydale/1910 m and reverse/1940 m screenshots show a dark reddish road with long false centre/edge crack lines. The generic verge has bright uniform ochre strips and hard edge; see below.

Candidate changes only the existing marker-4 weathered-asphalt GPU finish. At full dressing it replaces rather than tints the legacy albedo and normal, using world-metre nonperiodic ash-grey aggregate, broad wear, small packed patches and derivative-filtered fine grain (no new texture, draw, mesh, UV, contact, grade or route). The existing endpoint fade remains so ordinary junction material does not abruptly disconnect. Gravel, Paris setts, ordinary weathered asphalt, Herriot access, actual shared weather and geometry stay untouched. Keep weather tint and snow hooks. No new historical data claim.

## Native before/after gate

Use exact released baseline and candidate from same route and same camera conditions (D85 plus D40, golden/noon; repeat moving 100–120 m at 30–40 km/h to check shimmer): Wensleydale station 1865/1910/1925/1945 m forward and 1985/1940/1925/1905 m reverse; a bend or junction on Swaledale, a village approach in Darrowby/Askrigg, and non-Herriot control plus Moor Return limestone gravel. Include shader errors, road geometry/lane/tyre ray parity, course record keys and frame performance. Capture both close aggregate and horizon, ensure no hidden centre stripe or dark abrupt junction transition. If no visible improvement or repeated dark lines remain, HOLD; do not broaden source guard. Build/test alone is not native shader proof. Release owner bumps `world-road-materials.js?v=6` in ride and SW/version consistently.

## Verge follow-up (not activated here)

`makeWorldVergeRibbon` owns unchanged graded physical triangles; generic `worldVergeMaterial` blends the gravel sample and world grass with fixed UV-x thresholds and vertex colours. At the road edge the nearby texture is generic ochre gravel. For a regional visual pass, clone that material only on `isHistoricHerriotRoad(segment)` with the already existing shader/winter hooks forwarded (as with Pine), reuse the same `vVergeWorld` and map assets. Reduce gravel chroma, perturb narrow inner dust/outer feather with world-scale mixed patches rather than a solid broad strip; blend to the actual existing terrain colour/grass at outer edge. No alpha holes, no triangle/foot/contact or bridge masks changes. Keep this as separate candidate after first road proof, test exact same F/R/native closeups plus bridges and private entrances. Do not copy generic verge material to all routes or remove any existing owner.

First .21 combined actual image showed the overly bright pink/clay failure despite removed dark cracks (Dales1307 road medians RGB146/115/104 vs old75/55/49; ground mode0-minus6 neutral on road). Road-only correction intentionally uses a cooler, lower reflectance `.102/.142/.153` to offset measured noon render's red cast, and irregular angular 2–3 cm aggregate with derivative filtering and restrained detail normal instead of smooth broad noise. Module program key v7. Meadow remains a separate HOLD; no grass or verge edits in this correction. A new exact native proof is required.
