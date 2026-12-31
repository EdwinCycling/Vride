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
