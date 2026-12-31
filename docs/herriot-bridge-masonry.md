# Herriot historical bridge masonry candidate

Actual Wensleydale image showed uniformly squared gray blocks with flat pinkish
coping. Source lookup at station 420 on `herriot-wensleydale` identifies
`wensley-beck`, width 4.6 m, deck 20.82 m, hence central `bridgeRiver`.
Both shared IDs are improved; not a new local bridge model.

Regional material references: [How Beck Bridge, Hawes](https://historicengland.org.uk/listing/the-list/list-entry/1316921)
and [Gayle Bridge](https://historicengland.org.uk/listing/the-list/list-entry/1166665)
use rubble arch stones and slab coping; [Widdale Bridge](https://historicengland.org.uk/listing/the-list/list-entry/1132006)
uses dressed rubble and segmental coping; [Church Bridge, Dent](https://historicengland.org.uk/listing/the-list/list-entry/1383805)
uses sandstone rubble and chiselled coping. [Yorkshire Dales National Park's Buckden appraisal](https://www.yorkshiredales.org.uk/documents/buckden-conservation-area-appraisal/html)
describes the local use of limestone and gritstone in rubble/dressed masonry.
This is representative regional 1940 material, not a reconstruction of a specific surveyed bridge.

The central material uses one deterministic weathered 2.4m tile (albedo and relief), 512px
each, staggered variable bed heights and stone lengths, eroded joints, weathering/
mineral/lichen variation. Only these two bridge assets use it. Both near and far
material share the same texture to prevent color/pattern jump. Images are lossless
offline bakes to avoid synchronous browser generation. The original shared stone,
setts, grit and wall assets remain unchanged. Actual rough-stone coping is beveled
into irregular-length slabs without extending beyond the original cross-section.

Unchanged: asset identity, bridge span, deck height, arch body and voussoir geometry,
placement coordinate/footprint/socket, clear width, road skin and terrain.
Near bounds identical; far uses the same original silhouette envelope (no new
voussoir projections). Existing manufacturing tolerance is 0.001m in clear width.
Manifest changes are *only* measured cost figures:
- BridgeBeck 1100 triangles / 3 draws near, 292 / 2 far.
- BridgeRiver 3612 triangles / 3 draws near, 852 / 2 far.
Shared textures sum ~396 KB on disk; mipmapped. Material disposal also releases the
new separate relief map. Shared recipe and images can be regenerated via
`python tools/bake-herriot-bridge-masonry.py` (Pillow).
Tests: `node --test tools/herriot-bridge-masonry.test.mjs`,
`python tools/herriot-bridge-masonry-bake.test.py` (exact raw pixel match).
Isolated CPU visual diagnostic of actual bridgeRiver mesh from cyclist and
exterior views: `python tools/render-herriot-bridge-masonry-cpu.py FILE.jpg`
(Pillow + NumPy). Simple CPU lighting and no bump, no terrain/GPU; road is a
flat diagnostic plane, not production road.

Native browser Wensley station 420 both directions, near/far transition, texture
availability, visual lighting/roughness and screenshots remain validation gates.
No route, ride.html, terrain or placement changes here.
