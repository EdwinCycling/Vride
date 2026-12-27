# Pine Hollow junction revision — HOLD (27 Dec 2026)

Base: `.07` (`e4d8bc8`). Fictional authored route revision, not measured geographic data. Published route graph remains unchanged. Two 60m-anchor turning lanes replace the abrupt 145° and 152° itinerary turns while preserving original roads for other branches.

- East Bay ↔ Pine, 72.709m, minimum radius 27.444m, max grade 4.692%.
- Pine ↔ Hill, 73.192m, minimum radius 27.999m, max grade 13.995%.
- Endpoint sampled heading difference below .112°; endpoint grade difference below .15 percentage point. Combined distance change −94.1m. No unapproved planar crossing; lane centerline separation 58.6m. Intentional merges overlap physical owners for roughly 17–23m.
- All 58 circuits and 130 TTs compile. Eight circuits change exact lengths/ascent/ETA and will need explicit route version and PB policy before release; Bos & Greenfell start shifts 60m. Standalone Pine remains 15km/640hm.

The CPU design and test files are isolated under tools. No user-visible alternative, no changes to published route IDs or PBs. Gate before enabling: prove actual world surface mesh/grade ownership at both tangent merges, terrain support and road contact, browser F/R movement, free-ride branching, route card and profile consistency, then separate release-version migration. Run `node --test tools/pine-junction-revision-plan.test.mjs` and `node tools/pine-junction-revision-plan.mjs`.
