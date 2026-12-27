# Pine Hollow junction revision — HOLD (27 Dec 2026)

Base: `.07` (`e4d8bc8`). Fictional authored route revision, not measured geographic data. Published route graph remains unchanged. Two 60m-anchor turning lanes replace the abrupt 145° and 152° itinerary turns while preserving original roads for other branches.

- East Bay ↔ Pine, 72.709m, minimum radius 27.444m, max grade 4.692%.
- Pine ↔ Hill, 73.192m, minimum radius 27.999m, max grade 13.995%.
- Endpoint sampled heading difference below .112°; endpoint grade difference below .15 percentage point. Combined distance change −94.1m. No unapproved planar crossing; lane centerline separation 58.6m. Intentional merges overlap physical owners for roughly 17–23m.
- All 58 circuits and 130 TTs compile. Eight circuits change exact lengths/ascent/ETA and will need explicit route version and PB policy before release; Bos & Greenfell start shifts 60m. Standalone Pine remains 15km/640hm.

The CPU design and test files are isolated under tools. No user-visible alternative, no changes to published route IDs or PBs. Gate before enabling: prove actual world surface mesh/grade ownership at both tangent merges, terrain support and road contact, browser F/R movement, free-ride branching, route card and profile consistency, then separate release-version migration. Run `node --test tools/pine-junction-revision-plan.test.mjs` and `node tools/pine-junction-revision-plan.mjs`.

## Hidden runtime experiment (CPU-only)

The planner's optional `includeRuntimeDraft` returns graph and physicalGraph, without enabling them in the browser or packaging them. Logical splits map to original physical road station owners with `surfaceSource`; actual `createWorldRouteRuntime` walks all eight updated circuits with valid owners. Free-ride branch selection into both newly proposed turns is verified with the production runtime. 4/4 node tests pass. No production ride/contact or route-picker claim.

Actual road-ribbon sample diagnostic (`node tools/pine-junction-revision-contact-check.mjs`) identifies a release blocker: where an arc meets original pavement, simultaneous meshes differ in Y by 0.0457m (east road), 0.0967m (east trail), 0.1727m (west trail), 0.1399m (hill road), across 89/57/51/82 overlapping lane samples. This is measured in the CPU layout at center and ±0.4m, without live terrain fording or fan adaptation. Simply adding these road strips causes doubled surfaces and possible abrupt contact. Keep draft HOLD; next work needs exact non-planar merge triangle ownership, profile fit, and lane contact in real terrain F/R. No browser slot requested for a known failure.
