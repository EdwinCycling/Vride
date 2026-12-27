# Actual Glandon source tree assets - bounded rider verification

Exact runtime parent `.40` 45e486e84d61718db5fbc8335500014fdc2c33a5,
existing full source forest stays ON in both A/B variants. Independent
asset source candidates dee742e, 880181e, 0a6dcf5. Only source forest
template factory/material/dispose changes; no generic tree geometry,
terrain, route, road/weather material, source classes, root generation,
instance translation/rotation/scale, culling or LOD ownership changes.
Using current 3D source tree canopy and authored local surface, each kind
shares one material/texture between near/proxy, old geometry remains
available to other tests/consumers. No native/Sella/coast/Strava/analyse
files changed. No public release/version bump here: sole integrator must
update the source forest ride import query and SW cache and bump version
once after integration; cache the two new modules (module query alignment).

Actual offline headless Chrome with test-only alias of candidate source
forest, all external/API/account routes blocked, no trainer or ride save.
Exact .40 original ride normal compositor (golden, detail75, composer
and bloom ON). Both species custom shader patches compiled and applied,
zero ShaderError/WebGL/JS/context loss. Alias bytes now copied exactly
to the original source forest module (hash before copy:
`1f5cfdd3ccda7e3c8a42e05c2a10ef59bf362dc8989b01acc665a9c0b405f966`),
asset geometry hash `c92619e1b0beaFc6e579cc2fdc4e50681dbe0ca7d9fddb66fb88dd5010e76e5b`,
surface module `664fa89eda600bb25a10215da9e09ff1cae7d36c3d9abb6e2b723f54388aa0bd`.
Replay harness adjusted after proof to intercept original .40 module bytes
via `--baseline-module` rather than test-only candidate alias. This
replay path syntax was checked, actual proof used the exact byte alias.

Four contexts F/R source forest old vs new, prospectively fixed F10km and
15.99484058km, R16.43437km and9.93437km, eight matched normal stills,
24 ordinary adjacent animation frames at 22.5m span (6 per context), all
camera/quaternion/route length/ascent/grade/contact exact matched. Original
Glandon length19934.37m/ascent1480.3m. All 216/216 road rays hit, no
burial, max error2.27e-13m. 16400 root placement contexts, 400 sampled
actual terrain rays, no missing, root max .0611mm and terrain max .2397mm.
Plan root fingerprint3880296710 in all stills, 4100 roots/364 chunks/8
templates/5300 stored matrices402800B each direction, identical root
count, generic exclusions (no new generic geometry changes), no cut,
water, generic or duplicate overlap. Source root/crown clearance plan
unchanged. No assertion about individual surveyed tree locations.

Source total stored proxy triangles 563628 -> 560612, high 875592 ->
875324 (active high budget remains300k). Actual selected frustum roots
508/94 F and583/544 R unchanged. Frustum triangles old->new F91486->91178,
41416->41240, R87792->87712,76470->76402. Peak selected high <=58432.
Eight template CPU attribute/index arrays498096 ->137520B (-72.4%),
plus two independent 128² RGBA textures131072B base (~174760B incl mips).
No native FPS/VRAM claim. Actual local headless boot old F20.90/R21.06s,
new F20.11/R20.59s, no controlled performance experiment. Surface costs
three texture samples per drawn fragment. No shader/road roughness or
weather setting change; material local scope and shader key per species.

Matched F LOD prospectively selected target chunk22 at center
[-2040,0,-11880], start9783.5m ->9806m, distance427.633->405.116m,
heading.99938, same projected geometry/camera/contacts exactly (max0)
and 15 target frustum roots both variants all six frames. First five
0 high/15 proxy, last 12 high/3 proxy, zero duplicate owner, candidate
peak high44488; 12 matched real renderer frames total. First invalid
baseline trial used 10km seek reset (hysteresis kept high); preserved
invalid logs/frames, not counted. Corrected far reset via15.995km passed.
Independent endpoint visual comparison coherent crown shapes/no glaring
new duplicate/discontinuity, not every intermediate pixel pop proof;
actual camera moved22.5m and frustum does not equal visible pixels.

Strongest actual independent comparison: R0 close left and right tree
crown breakdown and branched trunks visibly finer, F0/F1 improvements,
R1 smaller positive. All four paired views scoped visual PASS, no new
apparent floating/overlap. Still stylized polygon lumps, sparse tree
ribbons, angular giant terrain and cuts remain. Very prominent legacy
stacked cone pines still unchanged in R1 and F LOD (not source forest
assets); separate exact-root/envelope fallback improvement needed.
Not route quality9, not photo-real or every route visually verified;
Huez/full Marmotte share this source template implementation but not
actual browser A/B repeated for this particular asset-only pass.

Local proof `vride-alpine-tree-proof40-20261226`: raw normal PNG/JSON
and four matched comparison JPGs, strongest `reverse-site-0-comparison.jpg`,
`forward-lod-comparison.jpg`. Actual failed reset retained explicitly.

Final after exact alias copy: 21/21 targeted CPU tests green (all asset,
material, feathered components, existing France forest root/LOD source
regressions incl Glandon/Huez at detail35/75/100 and full Marmotte
8200-root source plan, actual Three Huez mount ownership). Syntax and
`git diff --check` green. Full packaging/build/version/cache activation
left to serial integrator; no shared edits/deploy/push in this worktree.
