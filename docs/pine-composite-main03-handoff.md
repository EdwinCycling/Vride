# Pine composite onto main .03 — private HOLD

Main base `db6e1ceb6a66b030a6d0425df1466139e21d421d`, tested Pine prototype
`ed0a456d289fcc1d52a55c837919699d107155a9`; no production publication.
17 overlapping conflicts resolved semantically rather than replacing main files.
- Physical/world catalogue provider order: Hill Gate, Pine trailhead, optional
  terrain-led H, Windy named source overlay. Public prepared revision describes
  all three public graph providers, H remains testTrainer+qaPineTerrainLed only.
- Windy existing certified F/R route metrics and record keys unchanged at
  46484.67572696873m and 46398.76848714183m respectively. No duplicate provider.
- 110 base routes (including main's named Windy reverse and newly named Pine reverse), 154 TT, 30 beta, 105 sim.
- Maintained PR30 race/village/life planners, runtime, batch renderer, LOD, shared
  occupancy and SW landscape object handling. No object-library implementation
  files altered. Cache v519 candidate only; release version assigned by root.
- Updated shared runtime/worker/cache pins and regenerated prepared catalogue
  through exact build. Tests preserve old graph isolation, source start migration,
  named Windy exact revisions, TT catalogue and geometry, Pine H wheel fit.
- Private prior native baseline: F both directions bridge proof on ed0a456d;
  R exact previous missed station 9155.177360421088 all three rear tyre contacts
  exactly one deck ray at 1.34e-9m error. Native F retest 438 frames/189 road
  rays/63 owner edges, R retest 891 frames/468 road rays/156 owner edges, zero
  misses/black/fallback. Current composite requires fresh ordinary chooser,
  Pine forward/reverse, Windy named and placement runtime native checks before
  any public release. H visual quality still HOLD (ridge silhouettes, palette,
  asymmetrical clustered foliage and bridge approach).

CPU combined graph/cache/catalogue tests 32/32 pass; placement/version/Windy and
Pine deck tests 47/47 pass; typecheck/build pass, build's 5 tests pass.

Explicit ordinary Pine reverse added because no reverse selector existed. F physical
loop 15045.331619330369m retains its prior key and start, R legal loop
14975.151354304597m has independent named key `pine-mtb-reverse@pine-trailhead-roundabout-r1`.
Both Austria, no public H or QA alias. Revised terrain H remains opt-in only.
