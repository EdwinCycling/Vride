# Pine terrain-led prototype — private HOLD

This is a geometry and continuous terrain-source candidate, **not an activated
route**. It must not be merged into production independently of the current
Pine/Hill/Windy/other WORLD graph integration. No service-worker or version bump
is included because no user-visible release is being made.

## Geometry verified on the existing trimmed Pine roundabout source

* Core physical and logical length 14,546.697723m; roundabout access stubs keep
  their existing physical length, giving approximately 14.7km overall.
* Core gain 637.742m / loss 630.311m versus source 637.75 / 630.32.
* Physical grade max +18.595% / -18.484%; B/D extrema unchanged, smooth grade
  ramps over physical station distance, no old-distance fiction.
* Endpoints and endpoint tangents preserved; start source grade 2.3160% versus
  2.3130%, final source grade -14.142857% unchanged.
* The west ridge sweeps and the valley return are independently authored;
  no fine-scale solver meander or self-crossing remains.
* Actual dense path point-to-segment comparisons at <=1.75m spacing:
  0 self overlaps, 0 other WORLD overlaps, 0 cross-slope >35deg, minimum
  unrelated centerline clearance 71.91m self / 74.15m other, min radius 10.93m.
* Pond route anchor +80m east; eastern ravine endpoint and bridge2 +150m east.
  These are explicit accepted prototype adjustments, not silent source moves.
  All landmark elevations/tangents, original bridge1, ravine-west, trailhead
  entry and exit anchors retained.

## Water and terrain

The prior base-water protection can leave high wooden decks separated from
raw base terrain by 126–184m. Do not mount that artificial bank. The private
water field carves the original stream and pond dimensions from the continuous
habitat shelf. CPU source proof:
* Pond placement center (4505.08,-54.01), 54m nearest road, natural center
  106.363m, floor 99.607m, water surface 100.707m, lowest natural rim 101.457m.
* Bridge bearing ground now 0.556–0.705m below road center; each bridge produces
  19 existing stone-abutment instances, stream 120/94 vertices respectively.
  The channel cuts retain 3.32/2.82m depth below the road.
* Original ravine 24m wall preserved; 57 physical source frames from
  remapped station 6317.09 to 9363.79 (matching the physical curve).

## Integration requirements (later, not performed here)

1. Apply `createPineTerrainLedSegment` only after the actual Pine roundabout
   provider has trimmed the graph and its geometry is otherwise current. Use the
   returned single physical segment and its canonical elevation/road sampler.
   Reproject the atlas from this same curve; recalculate route distance,
   recommended collections, F/R combinations, trailhead access, ETA and climb
   metadata. Advance a composite revision and review existing saved starts,
   segment records and TT provenance (do not reuse old route positions blindly).
2. In Pine-only terrain source, allow the habitat shelf to be evaluated before
   water carving: do not apply the old raw-base pond bowl/creek protection.
   Keep the existing pond placement, shoreline check, bridge local frames,
   ravine wall and water decoration. Pass the natural continuous height sampler
   into `createPineTerrainLedWaterField`; use its single resulting height field
   for terrain samples, shore, bridge/stream support and scenery contact.
3. Build localized fine water patches that replace complete coarse terrain
   cells and use the exact same height function (bridge channel needs <=0.5m,
   pond <=1m). Exclude those cells from coarse/dynamic terrain owners, verify
   seams and no duplicate owner. Do not mount the old additive raised bridge
   bank for the new water field; preserve the existing deck, sills, stone
   abutments and stream ribbon with the physical bank sampler. Review hardcoded
   old Pine-cut station intervals for the new revision instead of carrying
   them to unrelated scenery by old station number.
4. Verify actual post-fit road support, terrain continuity, no floating/chopped
   faces, water surface and deck contact, clear edge crossings, terrain/object
   placement, route station/grade continuity and performance. Native F/R
   continuous drive with ordinary chooser and exact current integrated graph;
   record evidence. The CPU design proof is not a GPU/native release GO.
5. Update cache pins/version only as part of the one coordinated public release.

## Local verification

Targeted Node suites pass. Full graph witness used the private trimmed source
candidate `00820bbc` and live .01 graph, source-derived runtime geometry and
actual dense height sampler. No source production files, Netlify, GitHub main
or other routes modified. Actual GPU/mesh owner verification remains HOLD.