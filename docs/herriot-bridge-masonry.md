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
## Dedicated native proof runner (GPU slot required)

On the unmodified baseline worktree and on the integrated candidate worktree,
run the same wrapper (it can be called from the candidate while cwd is baseline).
No production source is modified: it instruments the existing native runner only
in a uniquely named temporary sibling; the wrapper removes that file on exit.
Fail closed if source hooks drift. A dry-run parses the transformed script without
opening Chrome:
```powershell
$env:HERRIOT_BRIDGE_VALIDATE_ONLY='1'
node tools/herriot-bridge-native-check.mjs
Remove-Item Env:HERRIOT_BRIDGE_VALIDATE_ONLY
```
After the GPU owner gives permission, execute separately for each worktree using
new evidence directories:
```powershell
$env:HERRIOT_NATIVE_GPU='1'
$env:HERRIOT_BRIDGE_MODE='baseline'  # in baseline worktree, then candidate
$env:HERRIOT_EVIDENCE='C:\Users\Edwin\AppData\Local\Temp\bridge-baseline-FR'
node 'C:\Users\Edwin\Documents\Apps\vride-herriot-bridge-stone\tools\herriot-bridge-native-check.mjs'
```
Change mode/evidence path when running candidate. Default both F/R; optional
`HERRIOT_DIRECTION` isolates a rerun. Full native Wensley beck bridge checkpoint
at station 420 on short Dales & Buttertubs uses 1360×900, 100 detail. Ten screenshots
per direction at -120,-22,-12,-6,-2,0,+2,+6,+12,+22 m. Far and near mount verified,
close actual map + bump loaded (512×512 images with known URL), full 31 m span
and banks sampled at .25 m for three lanes. 375 native bicycle fits per direction
and 1125 center/tyre positions/terrain readings/raycast mounted bridge deck hits.
No source fixture/flat surface substituted. Baseline and candidate then compare:
```
node tools/compare-herriot-bridge-native.mjs BASELINE_DIR CANDIDATE_DIR
```
Owner and actual terrain/tyre/deck numerical rows must match to 0.05mm (beveled
coping may shrink world bounds <2.5cm, must not expand beyond tolerance).
Near texture load and road terrain intrusion are explicit gates. Human visual
review remains necessary. The transformed runner passed syntax validation, not
yet actual Chrome execution here; do not imply native verification is complete.

Build proof: `node tools/build-netlify.cjs` completed and output in
`output/netlify-public/assets/landscape-objects/herriot` contains byte-identical
masonry module, both WebP textures, central manifest, workshop and land source
(SHA256 compared). Existing service worker network-first branch already covers
all /assets/landscape-objects/ URLs including these imports/textures and manifest;
version.js is fetched directly. On integration bump the single shell cache ID and
version with the normal release procedure. Optional route textures need not
inflate CORE_SHELL (install only uses CORE_SHELL); the general list may document
3 new paths if desired. Old cached fallback may use legacy bridge visuals offline
until new assets are fetched; don't mix incompatible core modules from stale cache
during an online proof. TextureLoader loads two assets once per workshop shared
material, fallback color remains limestone until albedo loads. Both separate
map/bump objects are disposed by workshop cleanup; no per-bridge texture.

### Native .19 release decision
Actual Wensley Beck F/R, exact main 760c5bd5 baseline vs b1cf079d candidate. Forty native 1360x900 screenshots total, NVIDIA Quadro T1000 D3D11 no loss, actual 512px map and bump URL textures loaded. Comparator 375 bicycle fits /1125 center, tyre, terrain, mounted-deck rays per direction, 0.05mm tolerance, source owner/transform and road unchanged; 751 F/749 R deck intersections; original tyre-to-underlying-deck gap .1880–.1970m unchanged, no terrain intrusion. F/R close views inspected: irregular local stone and rounded coping visually superior to large grey blocks. GO for central material refinement only; no new geography, bridge placement or grade. Evidence native baseline and candidate F/R under local QA. Release cache includes the shared workshop, land, bridge module and textures.
