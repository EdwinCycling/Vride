# Colfosco pilot second architecture pass — 26 December 2026

Review-only child of `a36d7fa` (the first atlas pilot remains available as a
known verified alternative). The fresh independent reviewer accepted the initial
facade improvement but flagged the thin uninterrupted metal-like balcony line,
absence of actual balcony-level openings, and nearly invisible overhangs.
Reviewed actual public local examples:

- [App. Asudai, Colfosco – official Alta Badia tourism listing](https://www.altabadia.org/en/accommodations-alta-badia/hotels-bed-and-breakfast-apartments/details/accommodation/app-asudai): [building photograph](https://www.altabadia.org/images/content/3377757_mobile_0_0_0_0/720cX1280c/fileadmin/api_images/accommodation/dd80dae46960149c51b018d19f9fd174.jpeg) shows deep timber roof edges, visible wooden joist tails under balcony decks, substantial dense vertical balusters, patio-width doors, shutters and flower boxes. The larger continuous balcony of this actual home is one of multiple forms; the authored pilot uses shorter individually supported balcony groups for the visible hotel-like source blocks.
- [Residence Ciasa dl Mone, Colfosco – official Alta Badia tourism listing](https://www.altabadia.org/en/accommodations-alta-badia/hotels-bed-and-breakfast-apartments/details/accommodation/residence-ciasa-dl-mone): [building photograph](https://www.altabadia.org/images/content/5345182_mobile_0_0_0_0/720cX1280c/fileadmin/api_images/accommodation/392854882a9e6b4ee02d4aa22f47221e.jpeg) shows thick natural timber gable/verge edges and exposed brackets against pale plaster. Both references are visual study only, not claims that a pilot building depicts these particular addresses or that exact dimensions were surveyed. No reference photograph is bundled or used as a texture.

## Design

Preserve all original source positions and surfaces: unchanged 30 BZ wall/roof
sets, 361 source plants and ride geometry. The first atlas method remains the
single source wall surface (no duplicate glazing/cladding surfaces). The ten
Colfosco groups now have source-plane supported 1–2-window balcony segments
rather than an uninterrupted run. Broad genuine boxed timber boards and thick
posts replace the former flat thin rails; visible deck joists have checked wall
support. A single inferred glazed balcony-level doorway is painted on the
mapped atlas only if the corresponding raised balcony segment has actual wall
support and doorway extent; the door sill aligns with its deck. No ground-level
entrances, invented driveways, roads or building survey claims. Trim and
shutter colours represent local wood, muted dark red or larch-green palettes.

Eaves follow each exposed original roof boundary edge and the slope of its
adjacent source triangle, extending horizontally 0.41–0.65m depending on type
with bounded height offset. Shared endpoint averaging closes corner junctions;
real timber fascia and underside joist tails supplement, not replace, source
roof geometry. Geometry and texture level-of-detail remain bounded; 35 uses
simplified solid rails and fewer joists, 75 has boxed broad balusters and
rafters. All additions remain within protected building envelope plus 1.25m and
nearest route axis >=33.9m and no added vertex crossing another source footprint (unit test checks every rendered extra vertex in both
ride directions and both quality settings). Geometry is visual only, never road
or collision support.

Pure final proof: 10/10 source tests, including exact Float32 wall positions,
valid source-wall atlas UVs, no >5.5m continuous balcony span, source roof ray
and plant/ground tests. 31 balcony groups, 31 raised glazed door details, 31/86
support beams at 35/75, 4 mounted muted flower boxes at 75, 108 eave-edge details, 189 exposed rafters at 75. Added
3,438/9,750 triangles (bounded below 4k/10k), 1.31M/5.24M texture pixels. Source
regeneration check passes unchanged with 30 buildings and 361 plants. Runtime
imports valley module v3 and facade module v2; root bumps shared release/cache
namespace once after integration if selected. No push or deployment from pilot.

Actual same-camera browser and adjacent pixel comparison below; until those
complete, this is a design candidate, not an approved upgrade.

## Final pass2 detail75 visual proof

Actual ordinary normal composer golden frames at F 1743.5m/R 49462m; same
camera/quaternion/route lengths as a36d7fa. Evidence
`vride-colfosco-architecture-pass2-75-20261226` with three consecutive F/R
normal PNGs and matching metadata. Zero JS/WebGL/context loss, 240 actual lane
contact rays, 400 foundation, 140 plant and 20 source roof rays, zero misses or
burial. All 30/361 source sets unchanged. Raw adjacent-frame audit on original
PNGs: zero facade ROI pixels changing by >30 RGB levels and zero P0 white/black
road ROI pixels across all six frames. This is stationary proof, not moving LOD
or hardware frame-rate proof.

Actual zoom compared to the accepted pass1: large northern hero clearly shows
four separate, thick dark timber balcony decks with visible supports and
inferred deck-level glazed openings rather than a single thin rail. Deeper
timber eave and rafter line follows existing roof shape. Reverse far village
also looks clean and more grounded architecturally, although detail is small at
that distance. Crops `colfosco-pilot-final-atlas-hero-zoom.png` (pass1) and
`colfosco-architecture-pass2-hero-zoom.png` (pass2), reverse
`colfosco-architecture-reverse-zoom-{0|1}.png`, all from actual matched saddle
PNG captures; no mock-up. No visual road/terrain/vegetation changes. Architecture
pass appears a meaningful limited improvement, not a 9/10 landscape signoff.
Actual detail35 is queued after other GPU-priority work, and fresh independent
review has been requested again. Preserve `a36d7fa` as previous fully verified
option until those checks complete.

## Final detail35 closure (same sealed runtime commit 3a20f93)

Actual F/R normal direct-path golden captures at the same matched stations in
`vride-colfosco-architecture-pass2-35-20261226`, three adjacent PNGs per
direction and JSON proof. Raw `colfosco-adjacent-frames-audit.py --detail 35`
returned 0 facet ROI pixels >30 in adjacent comparisons for both directions and
0 P0 white/black in all six normal images. Zero JS/WebGL/context loss, 240 lane
contact, 400 foundation, 140 plants and 20 source roof rays, no missing or burial.
Both low-detail visual frames retain representative separated timber balcony
units with simplified solid rails, no old continuous thin metal-like line and
no silhouette/road regression. Existing washed-out distant mountains at 35,
coarse angular road/cut and sparse forest remain outside this architecture pass.

All 12 final actual stationary images at 35/75, F/R now pass. Fresh independent
review of pass2 detail75 scoped PASS (matched facade crops; visibly closer to
local reference; no visual road regression or disappearing details). Actual35
visual no-regression review subsequently requested; no moving LOD or trainer
hardware/FPS certification. Recommend progressing terrain/forest and road berms
rather than further polish of the same building.

## Integrated review .24 smoke

Cherry-picked the two scoped runtime commits and final evidence-only commit on
review `.23` while preserving Codex main `93a7fcf`, the French and lake fixes,
source scenery, route geometry and credits. Module versions: valley v3 and
facade v2; shell 345. 21/21 targeted tests, TypeScript noEmit and public build
passed, including exact source regeneration of 30 buildings and 361 plants,
route gates and 5/5 build weather checks. Built ride, version, SW and both
facade/valley modules hash-match source.

Fresh integrated standard F/R golden at detail35 (direct) and 75 (composer,
bloom and rays active), same stations 1743.5/49462 and camera poses as isolated
review. All four pages exit 0, zero JS/context loss, 480 lane, 800 foundation,
280 plant and 40 roof rays with zero missing/buried hits. Normal minimum face
dot .82176, no zero/nonfinite normals; same source 30 groups/361 plants and
stable pilot 10 buildings, 279 windows, 31 separated balcony-door units, 108
deeper eaves; 3,438/9,750 added triangles at 35/75. Source/route metrics did
not change. The new integrated PNG output was mistakenly directed to the
per-command temporary sandbox and was removed on process exit; these fresh
results are measured runtime logs, not a second retained image comparison.
The earlier isolated matching image/adjacent-pixel proof remains the visual
acceptance evidence for this exact scoped runtime. No trainer/FPS or overall
9/10 landscape signoff.

Durable follow-up: reran the identical F/R75 normal composer path, with three
adjacent actual captures per direction in local evidence
`vride-colfosco-architecture24-smoke-20261226/` (`browser.log`, six PNGs,
two capture metadata JSON files and `adjacent-pixel-audit.json`). Both pages
and the raw pixel audit passed exit 0. No white/black P0 road-region pixels in
all six frames; exactly zero facade-region pixels changed by >30 between
adjacent frames. Separate additional 240 lane, 400 foundation, 140 plants and
20 roofs measured with zero missing/buried. Direct visual review confirms
architectural variation without changed roadway or terrain. Road berms,
coarse angular mountains and sparse tree context visibly remain; no overall
quality-9 claim.
