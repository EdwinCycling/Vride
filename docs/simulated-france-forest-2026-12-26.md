# Source-representative France forest candidate - HOLD pending actual browser

Isolated .36 5f53d3a, preserve complete Huez/Glandon source terrain and all
other builders' changes. Objective: replace sparse cartoon road-side cones
where source-supported forest exists, not invent surveyed trees or alter
mountain/road elevation. Existing generic scenery outside actual source
crown neighbourhood remains unchanged, and all Sella/coast/native paths
retain default behavior.

## Public source and reproducibility

Nine official IGN Geoplateforme WFS BD TOPO V3 zone_de_vegetation reads
complete (5 Glandon,4 Huez) exactly same previously acquired source terrain
coverage/protection boxes; 2289 total feature entries, all numberMatched =
numberReturned = actual count, no rate limit. Glandon unique523 source
features, Huez1571; source masks also use complete existing mapped
hydrography/buildings/constructions reads (2899/5280 unique protected
features, 8m buffers). Licence Ouverte 2.0 source URL, raw SHA, retrieval
timestamps, projection/bbox, protection manifest hashes and original route
axis JSON SHA recorded in packet; raw WFS saved only local
vride-glandon-croix-source-20261225/france-forest-cover. Existing public
IGN forest corridor and Huez Bend7/local orthophotos are reference only;
no photos or raw official polygons/raster redistributed.

Generator tools/build-simulated-france-forest-source.py creates exact
588174-byte source module SHA256
0dbb14948e9a244aa6b55cb1455e46a792c5b62bc8eabc09b285506401859d7d.
A 16m jittered integer XY lattice (min10m separation) bounded by authorized
source coverage and already loaded France source-route axes within850m,
class polygons interior eroded4m, structure/hydro exclusion8m. No source Y,
no measured individual tree or specific species assertion. 87144 class
anchors (49804 Glandon,37340 Huez), source class closed conifers/closed
deciduous/mixed/wood/open, scrub/hedges omitted not falsely forest. Source
anchor rows signed local X/Z int16 + class byte. Actual runtime route
filter and exact crown guard decide which authored roots eligible.

## Bounded actual-route CPU proof and rendering policy

For existing actual SIM route, exact XY nearest-axis distance, static
source band strides and region caps; spatial round-robin 240m bins spreads
representative forest across actual mapped source, not a few random roadside
clusters. Whole swept crown disk +2m conservative exact intersection
against all actual terrain cut triangles (no nearest-row approximation),
radius expanded from measured actual template maximum (pine3.4m / broad4m
before scale), min road-axis radius+7m, virtual slope <=.86, actual meshH
shared relative-source terrain sampler, root-.10m with real geometry trunk
extending below root. Source mask structure/hydro buffers, actual active
GrandMaison rectangle, existing authored Huez/Croix landmark clearance.
Generic tree/representative house only excluded if its own conservative
crown/footprint circle actually overlaps a placed source crown; original
generic geometry/matrices unchanged for no source/always-false callback.

Actual loaded route, base/coarse plus actual Huez/Glandon relative terrain
sampler/cut pure fixtures:
- Glandon N F/R d75: 4100 each,1200 near/1400 mid/1500 far,
  754 pine/3346 broadleaf representative from source classes, source
  tall forest coverage 18 consecutive 1km bins F0..17/R2..19; summit
  absence is source-limited, no artificial cover above source forest.
- Huez classic F/R d75: 2784/2792, near1200 each, source broad/conifer
  approximately half each; F14 populated 1km bins 0..13.
- Full Marmotte via Glandon d75: 8200 across both source regions (2400
  near/2800 mid/3000 far), 2063 pine/6137 broadleaf, many non-contiguous
  source-covered km bins rather than every alpine pass claim.
- Glandon d35 1800, Huez d100 3351. Static per-region hard caps d35
  1800, d75 4100, d100 5600; combined max3600/8200/11200. Lowest tier
  all full3D proxies; highest detailed only when close.
- Exact assertion across all root positions: no cut/road/water violation,
  no duplicate root, exact shared ground sampler, deterministic class and
  short-range owner; tests 10/10 after conservative actual rendered template
  radius measurement; final focused 2/2 incl THREE ownership/suppression.

Full-volume 3D pooled Sella spruce model1252 triangles near, irregular
lathe+rooted trunk proxy286; authored varied broadleaf crown+rooted trunk
664 near/104 proxy. No camera-facing foliage planes. Near high and proxy
same matrix (source root position/scale/rotation/tint), separate shared
templates, exactly one visible, high detail only nearest chunks with
distance hysteresis420+75m d75 /460+75m d100, 20m update cadence, stable
distance priority and explicit active high triangle cap300k/450k. Different
proxy/near shapes are not byte-identical; actual motion QA required, no
unsupported pop-free promise. One proxy variant shared in far/mid chunks
and scale/rotation/tint variation. All 8 actual template variants finite,
rooted trunk minY<-.05, max XZ radius verified against conservative guard.
Actual Huez d75 THREE mount 151 chunks,8 templates,3984 stored matrices
incl1200 alternative near instances,302784B matrix+color arrays; world
proxy529412 triangles (not simultaneously visible), candidate high
1016124 globally but active cap300k. Combined d75 max10600 matrices
(805600B ~.77MiB), d35 max3600(273600B), d100 max14500(1102000B);
additional shared prototype geometry and chunk objects, not actual VRAM
or hardware FPS. Actual frustum count, active high cap and motion must
be measured before release.

## Isolated runtime wiring (HOLD)

Conditional France fit only inside two authorized source areas, actual
meshH and cut, active protected water and authored Huez/Croix landmarks.
Plan before generic scenery mount; existing optional callback excludes only
actual source tree neighbourhood from generic old trees/house, no global
source mask demolition. Full source forest own group, update with existing
per-frame scenery update, distance/triangle budgets, pagehide disposal,
source credit. Test-only QA stats. Changes in isolated ride.html and
simulated-scenery.mjs plus new forest source/module, no shared changes.
Before serial integration: actual normal standard composer same-camera
F/R route views and adjacent motion (forest high/proxy identity counts,
road/mesh/root exact, no old duplicate tree owner, frustum/memory and
independent visual critique), bounded full combined context if possible.
No version or cache yet; serial bump once, changed simulated-scenery
query v2->v3 and new forest modules v1; preserve other route/Strava/analyse/
selector changes. No quality-nine or full geographical accuracy claim.

## Actual normal renderer proof .36 - scoped forest density PASS

Exact sealed candidate 1afe4ce parent .36 5f53d3a, baseline disables only
source forest activation in test-only served HTML, candidate normal
production forest mount; actual detail75 standard composer/bloom ON.
Eight separate offline contexts classic Glandon F/R and Huez F/R,
baseline and candidate. 24 matched normal stills across three
prespecified stations per direction and 48 adjacent actual animation
samples (6 per context), exact A/B camera, quaternion, road contact,
route length, ascent and live grade, no external/account/trainer/ride
writes, no JS/WebGL/context loss. 648/648 wheel rays all hit/no burial,
13776 source root placements checked across 4 candidate contexts,
max world root error .0611mm; 408 actual terrain rays all hit max .358mm;
zero source crown-cut/active-water overlap, generic old tree/house
crown overlap or duplicated visible proxy/high. 225 overlapping generic
trees and10 representative generic houses replaced only at actual owned
source crowns (sums across candidate contexts, not distinct real trees).
Source full-class distribution and pure all route masks maintained.

Glandon F/R each4100 roots/364 source chunks,8 shared templates,5300
stored matrices (402800B), actual template attribute/index arrays498096B,
active high max58432 triangles in sampled stills. F three site frustum
roots680/508/94, source mesh tris104502/91486/41416; R583/544/198 roots
and87792/76470/52456 source tris (frustum, not occlusion/pixel count).
Huez F2784 roots/151 chunks and R2792/153 chunks, matrix302784/303392B
and same498096B shared template arrays. Active high max287004<300000,
largest actual source frustum count267722 triangles across all sampled
classic contexts. Huez F0 is visually occluded despite frustum339 roots:
do not equate bounds/frustum count with visible foliage. The four
prespecified 22.5m adjacent spans had stable visible/high root counts
(Glandon1194/67 both, Huez2522/243 F and2586/288 R). No transition
claim from these stable ordinary spans. Boot local baseline and candidate
~18-20s depending direction/load; no native FPS/device VRAM claim.

Independent picky visual review all four directions:
- Glandon F1 and F2 meaningful density/depth and some improved conifer
  silhouette, F0 more tree ribbon; R0/R1/R2 source density gain but nearest
  loof canopy still facet/blob and old unowned Christmas cones remain.
- Huez F0 no visible gain (terrain occluded), F1 clear broadleaf group
  replacement and F2 sparse varied conifers where bare before. R1 strongest
  actual vegetation gain across hills and foreground left, R0 sparse
  additional silhouettes, R2 almost identical except treetops.
- No obvious new floating trees/road block, source shape limited pass.
  Existing large planar hills, repetitive textures, regular/orchard-like
  ribbon spacing, broadleaf faceted blob crowns/thin trunks and old
  generic cone clusters, dark shoulder/bridge issues and cut walls remain.
  Not a professional dense forest or individual tree realism/quality9 claim.

Matched proof folder vride-france-forest-proof36-20261226, raw normal PNG
and exact JSON, all 12 paired sheets (left baseline/right candidate) and
motion first/last PNG+6 frame JSON per context. Strongest Glandon F1
glandon-forward-site-1-comparison.jpg, Huez R1
huez-reverse-site-1-comparison.jpg. F/R own source poses are exact A/B;
Glandon R third sampled different upper station, not a mirrored-camera
assertion.

## Full combined actual Marmotte and prospective LOD crossing - PASS

One additional exact .36 candidate context, 2 normal sites plus6 adjacent
normal samples and6 targeted transition samples, no repeated full contexts.
8200 actual roots exactly expected across Glandon/Huez,731 source chunks,
8 shared templates,10600 stored matrices (805600B) +498096B shared
template arrays ~1.24MiB excluding other renderer/scene and VRAM. All
8200 root matrices max .0611mm,100 actual terrain rays max .282mm,
zero cut/protected water/generic/duplicate ownership. Old96 overlapping
trees+4 representative houses suppressed. At Huez site1916 visible
group roots/370 frustum roots,78030 frustum tris, active high91324
triangles; at distant Glandon1197/544,96966 frustum tris, active high
64844. Exact original full Marmotte175236.21m /5736.5m virtual ascent,
54/54 pavement rays/no burial, no JS/WebGL/context loss. Local boot23.73s.

Prospectively select an actual source near-chunk distance crossing based
on physical route samples before examining images: Glandon source
chunk73 center[-2280,0,-11400] at s45294.71248646m, heading dot .99993,
rider advances22.5m and distance437.571->415.169m crosses420m entry
threshold. All six normal samples target21 frustum roots. First five
0 high/21 proxy, final12 high/9 proxy, exact same rooted matrices,
zero double owner; total active high41224->49780 triangles well under
300000. Independent endpoint screenshot review: no glaring tree wall,
size discontinuity or identifiable pop; sparse distant left foliage
broadly consistent, near right occluded naturally by existing cut as
camera moves. Not matched camera; target could be partly/fully occluded,
no visual guarantee every individual/intermediate pixel transition or
perfect pop-free LOD. Numeric one-owner and normal actual motion pass
for bounded performance approach, no full forest quality9 claim.

Proof vride-france-forest-combined36-20261226, full actual normal two
PNG/JSON, 6 sample motion JSON and first/last PNG, prospective
sim-marmotte-glandon-lod.json and lod-0/-5.png. Independent review F/R
and threshold all complete. Actual candidate source forest alone does
not fix separate Huez shoulder P0. Read-only .37 4a01d7b support change
adds at most .85m toe beyond old 4.05m cut edge; our source crown disk
guard excludes actual cut+2m and axis+7m beyond crown radius, and .37
does not change meshH or cut widths/forest callbacks. No source-root
collision expected; integrator verifies merged current code. No shared
edits or push; release version and cache by serial integration.
