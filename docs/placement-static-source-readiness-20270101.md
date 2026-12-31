# Static source readiness — CPU review (HOLD)

Baseline .27 / 1e9a0a24 source review; exact paired .26 / 85399f3c native evidence. No production import, runtime geometry, placement guards or version changed. This adapter does not prove source completeness or publish objects.

## Observed native gap

The stationary .26 controlled Windy A/B startup snapshots agree: 102 physical candidate areas, 46/891 road chunks resident, 21 areas without road batch coverage, 1,809 small static bounds, identical digest 1048121463, 64 large rows and 62 road/support bounds. The small-owner records were not persisted individually. The digest cannot prove offscreen absence, actual source ownership or triangle coverage.

For investigation only, compare those **exact 102 area coordinates** against the world source data retained in the independent same-commit Coast native proof. The two routes share global source positions but route-specific geometry and the initial camera differ. These counts use distance between centres <= candidate radius + declared source radius, not a physical mesh intersection or source certificate.

| Source family | World rows captured | Distinct near 102 areas | Areas with >=1 | Max per area |
| --- | ---: | ---: | ---: | ---: |
| Shared habitat | 21,281 | 30 | 73 | 4 |
| Shared landscape occupancy | 1,515 | 28 | 37 | 11 |
| Regional field margins | 1,346 | 17 | 24 | 8 |
| Settlement object rows | 304 (99 sites) | 13 | 14 | 6 |
| Pienza pilot cypresses | 12 | 0 | 0 | 0 |

An example nearby source owner is the regional Flanders hedge (x=9380.55828618397, z=4997.3088945404015, radius=1.3622038495207671). This is a declared planner row, not yet certified geometry. An explicit stable planner ID must identify its physical owner and component geometry. Do not assign arbitrary IDs from array order, rounded coordinates or renderer UUIDs.

Native Coast candidate changed distant race placements despite exact old static matrix parity, while Windy's two stationary controlled repeats agree. This supports a source-readiness diagnosis but does not prove the causal owner at every changed race site. All 102 static and terrain source certificates are HOLD: none has separate complete manifests with exact owner records and corresponding observed source meshes. Road-only proof does not lift this HOLD.

## Actual source mapping and next bounded capture

Capture only source area envelopes intersecting candidate footprints, access paths, sight rays and reservation halos. Obtain complete local slices from authored source builders before GPU visibility, or explicitly defer. Avoid generating an entire world mesh.

| Family | Actual .27 code/data | Evidence needed |
| --- | --- | --- |
| settlement-buildings-yards | ride.html settlementSites, settlementFootprints (6042 vicinity); placement-coordinator settlementPlacementSources | canonical site/object ID and actual library component geometry + transforms; exact paths/plant/fence geometry; current block widths/yaws are policy footprints, not geometry cert |
| shared-landscape-props | sharedLandscapeOccupancy around 5983 and later additions | source props IDs/shapes/transforms for actual mounted components; distinguish protected path footprint from solid |
| habitat | worldHabitatPlacements around 6056, mountHabitatLayer | stable seeded source ID + exact source transform and shape digest per component; include relevant short and tall forms |
| regional-woodland-margins | ride.html around 8448, planRegionalWoodland / planRegionalFieldMargins / planPienzaCypressAvenues | freeze declared arrays at source-build time and attach stable physical identities; capture geometry before LOD truncation; often not included in current placement blocks |
| generic-vegetation-rocks | spots, worldShrubs, worldRocks, worldFlowers; registerDensity stores initial maxCount | stable source slots after actual retention; exact footprint of maximum allowed near model; do not treat mutable InstanceMesh.count as source completeness |
| bridges-water-shore | actual bridge model owner/root and declared water/shore masks from coralWetLand, pinePondContains, settlementCreek, worldShorelineZ | actual bridge/rail/deck transforms and source water polygons/policy blockers; preserve legitimate bridge openings; never approximate the full bridge using the river water plane |
| roadside-static-structures | source signs, legacy walls, poles, static street furniture; settlement and route builder geometry | explicit owning source generator, bounded exact physical shapes and transforms; no exclusions by display name |
| terrain (separate slice kind) | worldSmoothGrid H/TW/TH/X0/Z0/TC, meshH and overriding physical patch owners around 4615; local replacement/clipping and bridge banks | exact base triangle topology and local override/clipping triangles, source coverage and parent ownership, water/void policy; area AABBs and meshH alone cannot certify complete surface |

Road source geometry belongs to Windy's separate immutable road adapter, not static families. Moving wildlife, animated crowds, ride actors, cyclists, near-detail representation swaps and transient weather need explicit dynamic classification and their own runtime collision behavior, not permanent solid source reservations. Their stationary support objects (fence, plinth, sign support) remain static. No name-based exclusion default.

Existing createScenePlacementProbe snapshots live scene (InstanceMesh.count / matrices, large actual triangles). Existing createPlacementPlan caches by count/route signature, not exact owner geometry. Current worldPlacementSources sends settlement blocks and shared occupancy, not every regional/generic source row. Therefore do not remove the scene-probe guard or promote a reduced obstacle manifest. First compare deterministic source records and query outputs against exact actual stationary source geometry at the same local site, with unknown ownership deferred; then verify moving starts and both directions, including old race owner and decision parity.

## Adapter

placement-static-source-registry.mjs consumes a required family list, immutable revision, and family witnesses with explicit complete source-builder envelope, separate expected/observed physical owner records (ownerId, bounds, shapeDigest, matrix16, optional additional canonical physical fields). It checks family coverage, exact geometry/transform digest and missing/unexpected/moved owners; returns Windy-compatible key/kind/revision/digest/ownerIds/complete. Missing or contradictory data returns incomplete without digest. It does not derive expected rows from resident mesh observations, validate that a caller genuinely collected geometry, or claim coverage from counts.

Use Windy's digestPhysicalOwnerRecords as digestRecords once integrated. Separate expected and observed records must originate from respectively the authored builder and measured actual geometry. Owners intersecting by either expected or observed bounds are evaluated, so movement into the queried area is not missed. Explicitly certified empty families are valid; absence of the family is not. Current production planner is unchanged.

Tests: node --test tools/placement-static-source-registry.test.mjs. Scope is contract only; actual source capture/gating and current route native acceptance remain open. No GPU or publication.

## 2nd CPU pilot: exact margin owner and source triangle extractor

A single actual declared Flanders hedge from the retained .26 native Coast source rows is now tied to the **original generator iteration**, not a position hash or accepted-array index:

- Source owner: ["regional-field-margin","tuesday-flanders-route",-1211298520,21,1], patch 21, sample 1, station 8862.229003465176.
- x 9380.55828618397, y 64.7073161766774, z 4997.3088945404015, scale .8788411932392045, yaw 2.625735902022718.
- Nearest Windy area is original zero-based 61: x9400.956793470896,z4991.371874697633,r22, centre separation21.24493596479358m. It overlaps this declared margin source; native source evidence is from the separate same-commit Coast context, so this is not complete same-route area validation.
- Actual vendored Three and actual addLandscapeMeshes CPU model emitted **31/31** source components at production detail100. Optional QA callbacks capture expected Float32 matrix immediately before setMatrixAt and observed actual getMatrixAt, exact geometry arrays and transformed AABB in real library components; callbacks disabled by default. Existing code paths and matrix arrays are byte-equal with/without callbacks. All 31 observed component matrices matched the retained actual .26 native regional field-margin matrix multiset at this source owner (comparison by mesh part and all 16 exact values). This is an actual authored-object material-independent geometry witness, not a rendered screenshot or new terrain validation.
- Canonical physical triangle hash (typed-array header + exact position/index bytes, compatible with Windy digestPhysicalGeometry): trunk (14 positions, 36 indices) 16c84bfd6c76c0806ed68184f34520a902f4639e72d41f2f2478191d02434303; crown (20 positions,30 indices) 6c2d92945ca7492ce85ebfecf06f20cf2781c3ddc1c8d6679e16cb7d5bb85817. Per-component IDs bind parent source owner + part + source component index, before rank-based grouping/sorting and before visibility/density changes. No native raw shape triangle hash was previously stored; the current exact library geometry is the CPU witness. Canvas shim only supplies texture painting, which is not physical geometry; actual geometry and matrix APIs execute in real Three.
- Legacy regional margin components are scene-obstacle bounds, not pre-reserved ObjectIndex blocks. Output includes exact transformed geometry AABB minX/maxX/minZ/maxZ and minY/maxY, plus explicit reservationMode geometry-obstacle-only and reservations []; do not invent a wider policy reservation. Tests compare all AABBs with ordinary non-instrumented model component bounds. Other static source records with actual old policy reservations must provide reservationMode explicit and non-empty reservation rows (reservationId, ownerId, sourceOrder, x,z,width,depth,yaw plus exact declared metadata); globally unique expected reservation IDs/order, digest includes all fields. A missed order or owner binding rejects.
- The same known field owner passes actual library content witness, but the complete seven-family source inventory for area61 is still not known. No area approval or cache certificate.

Terrain helper placement-terrain-source-witness.mjs now extracts exact indexed triangle **subsets** for local envelope from authored source buffer and actual replacement geometry, preserving actual values, triangle order/IDs, winding, indices and exact transform. It selects by conservative world X/Z triangle bounds; no interpolation and no synthetic height. Explicit final indexCount avoids unused capacity or stale base triangles; never pass pre-cut tIdx, pre-fit H or a substituted sample. The expected source manifest and actual observed owner/triangle buffers must be independently acquired, complete coverage declared by source builder; missing/changed/unexpected owner, geometry mismatch or no certified triangle yields incomplete, not empty height. Owner bounds and source triangle IDs are part of canonical digest. The helper doesn't infer full terrain ownership/coverage from AABBs.

Next actual terrain witness: area61 from same Windy context. Capture source geometry after all actual H fit and base replacement cuts (or actual clipped emitted base geometry), plus every intersecting Flanders synthetic corridor replacement / actual support bank / other physical local patch source, exact matrices and explicit ownership/exclusions. Preserve original source-owner names/IDs across tile residency. Compare source extraction versus same source render/CPU builder at startup with road streaming switched off only for scratch capture (not live scene), no extra rendered world. Source H/tPos/tIdx and replacement physical raw triangle arrays were not persisted in the old native snapshots. **Terrain actual witness unexecuted**; do not reconstruct from meshH or legacy terrain ray samples.

Verification: 25/25 focused tests across static and terrain source witness, actual margin library witness, original regional planner and shared art. Neither production runtime integration nor new GPU test occurred. Same feature branch and worktree reused to conserve disk.

## 3rd pilot: same-route native source area 61

Actual native .26 (85399f3c) Chrome/NVIDIA Quadro T1000, selected scenic-flanders-border-return, 64.245km, warmup progress0, detail85, no user activity, no dynamic planner rerun, zero page errors/context loss. Read-only QA instrumented html only, no production files changed. Exact area x9400.956793470896,z4991.371874697633,r22. Local proof 125KB. Browser closed immediately after capture.

Actual final emitted terrain triangle buffers (helper extracts local subsets; values, indices, source ordinal and exact world matrix retained):

| Actual physical mesh | Source vertices / index count | Local triangles | Local shape SHA256 |
| --- | ---: | ---: | --- |
| Flanders source-traced synthetic corridor terrain | 81796 / 487350 | 392 | 3b11bedfa13f6792f92b17abfbaaa596d4392437bb4e7869892040c06bd5c5bf |
| Earth and stone road support, tuesday-flanders-route | 208 / 1080 | 30 | 9fcb7e7be9af3f22462ab959f35b248b1dee14b4eeddee854d263ad483be39b1 |
| Earth and stone road support, tuesday-flanders-route | 1616 / 9000 | 642 | c68c8974f9c91645db30979ed628d79d3243b67d0a1248c2520731af3ee83d07 |

All identity world transforms, actual visible objects. The exact two intersecting coarse grid cells [557,490],[558,490] were explicitly excluded by Flanders replacement hole, so no retained parent terrain triangles. Final coarse lattice x0=z0=-27000, step65.21739130434783, TW=TH=829. Physical replacement grid width286 vertices, 285 cells, 19 fine subdivisions per coarse cell. Exact local source topology resolves to secondary replacement fine origin (8608.695652173912,4956.521739130436), step3.4324942791762014, owner full extent x8608.695652173912–9586.95652173913,z4956.521739130436–5934.782608695653. Independently enumerate the expected Float32 triangle AABBs of that grid covering the area: ordered source ordinal list **392/392 exact**. This proves local replacement topology coverage, not an independently built full terrain source manifest. Original source code does not yet expose stable replacement/support owner IDs; native capture retains exact shape digest, mesh name and source triangle ordinals; do not make renderer UUID/name an immutable owner ID. Separate explicit source owner closure remains required before full terrain certification.

Important source context finding: the exact same authored margin owner ["regional-field-margin","tuesday-flanders-route",-1211298520,21,1], x/z, scale, rotation, rank and station exists in the same-route native source rows, **but y66.782076700213 vs prior Coast native y64.7073161766774 (+2.0747605235356m)**. This is not a missing plant. It is route/terrain-context dependent physical placement. Native current component capture filtered prior Coast expected exact matrices and thus returned 0/31 matches. This does not establish missing geometry/owners. Actual replacement triangle #6719 supplies physical ground at plant centre 67.07762222963915, root embed .29554552942615m. No meshH interpolation used for this value.

CPU re-execution of actual shared library using exact same-route native source row yields31 expected component matrices/SHAs, all other matrix elements unchanged from Coast, exact same shape hashes. Float32 Y components differ 2.0747604370117188–2.07476806640625m; current expected and observed CPU model records equal. Current same-route native instance matrices have not yet been individually captured; no native exact current matrix claim. Future read-only lookup must first identify actual source's part and same X/Z/shape (for lookup only), then compare **all 16** matrix values, geometry bytes and transformed AABB against the expected **current route context**. Do not ignore Y in certification, nor carry another route's owner geometry into the slice.

The actual route-dependent geometry difference requires source manifest revision to bind actual itinerary/terrain-context identity (including post-fit grid, all replacement source revisions/ownership, detail if it changes physical geometry), not only Git commit. All 102 source areas remain HOLD: full same-context static inventory plus stable terrain/support source owner manifests not yet certified. This proof materially narrows the next source adapter but doesn't enable placement or cache any incomplete plan.

## 4th pilot: exact same-route individual owner witnessed before/after source seek

Native .26 scenic-flanders-border-return, same area61 and same graphics85, actual same-context source row and CPU expected geometry. Candidate lookup uses exact source component part and all matrix elements except Y solely for lookup; complete comparison then includes **all 16** matrix values (Y included), actual geometry bytes canonical SHA, transformed AABBs and explicit reservation semantics. No loose tolerance or ignored axis in acceptance.

At initial progress0: **31/31 individual hedge components matched exactly**, 31 actual active instance slots and visible mesh flags. This verifies the actual native source model instance data in this route context. It does not imply the owner is in camera frustum/visible in a screenshot.

Then a marked synthetic source seek using actual WorldRoute runtime 0→55382.770996534826m, tuesday-flanders-route; sampled physical position x9401.38093927233,z4992.847305427075. Updated road and detailed terrain streaming and roadside state without starting user activity or rebuilding the placement planner. At target progress, **31/31 exact again**, all 31 actual active/visible flags; full captured static owner records identical across seek. The 392 replacement+30 and642 support triangle subsets, every source ordinal, exact position/index byte value, world transform and SHA were identical before/after and to prior .26 capture. No page errors or graphics context loss. One Chrome boot, closed immediately. This is a source-context witness after a long physical source seek, not an actual continuous ride or a measured count of changed road stream chunks (not captured).

The individual known margin owner's exact source geometry witness is now verified in the correct context. Complete area61 static inventory and stable terrain/support source owner manifests remain explicitly incomplete: **HOLD** other source families/all 102 areas and production planner. Native evidence local proof placement-source-area61-current-native26/proof.json (337KB), no production or user data in this branch.

## .29 source context invalidates historical .26 native certification

Rebased QA-only helper modules onto exact main 90d39c8a preserving new Flanders regional woodland/field-margin logic, source seeds and tests. 26/26 focused tests. Historical .26 witness remains valid only for its own route/terrain context; no native .29 witness is claimed.

Actual current .29 authored new flanders-net-access source geometry computed by the same addFlandersNetworkGraph builder: length2760.369710163952m, width5.8m; its centreline passes **14.972903955720808m** from former area61 centre (closest x9415.702288350716,z4993.971534986292), inside the r22 candidate envelope, and 34.05837549746098m from the old source hedge. The new Flanders network terrain respects legacy replacement hole exclusions, but introduces new physical ownership, shares new foreign roads in the legacy corridor's fitting, and adds source settlements/vegetation. The historical 392 triangles/31 old source components cannot certify new .29 area/context by themselves. Require exact current build/route/terrain identity plus new source geometry, static family manifests and all overlapping owners before any placement decisions. No native test or production activation during this rebase.
