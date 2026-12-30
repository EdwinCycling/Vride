# Native placement review — working candidate, not release approval

PR #30 introduced the shared race, village and route-life placement engine. The five
original evidence renders are planner previews, not full rides. This review uses the
ordinary product browser route with a local synthetic trainer and monotonic station
seeks through the real route runtime. Distances between seeks are not a completed
physical ride. The latest candidate is built on the published Windy Bay .02 baseline;
production is unchanged during this review.

## Actual mounted coverage versus available library

The matrix distinguishes code integration, confirmed browser evidence and missing
regional context. A rejected site is an intentional safety decision, not a feature
silently removed. Existing scenery that already serves the location remains in place.

| Library function / object | Actual native evidence or current safe behavior | Remaining work |
| --- | --- | --- |
| `distanceBoard` / finish marker | Track One final lap: 6 measured boards, including an alternate marker at exact finish station 2,000 m, no false first-lap finish; Greenfell: measured boards at summit and final lap; Ventoux: 1 km before summit | Verify further routes and reversed direction |
| `feather` | Actual Track One, Greenfell and Ventoux flags; stable physical IDs | Check exposed wind and fabric animation on more routes |
| `row` + `crowd` / `crowdLite` | Actual Track One and Greenfell barriers/people; Ventoux summit has 6 accepted barrier groups, nearby studio and distant lite models preserve count and seed | Extend verified locations, reduce scene draw cost without removing crowd |
| `inflatable` / finish arch | Greenfell reverse approves and loads an actual shared FINISH inflatable at the exact final timing station. Track One and Greenfell forward junction/obstacle constraints reject arch; safe side markers retained; Ventoux summit grade prevents arch | Stelvio retains its existing real visible summit gate; 154 new placements rejected on physical terrain. Never force into junction/wall |
| `arch` / berg or 1 km arch | Greenfell existing summit gate remains visible; no duplicate gate imposed; new gate rejected at constrained summit | Verify shared arch on suitable physical source site |
| `grandstand` | Greenfell one measured candidate, actual stream allowed; no grandstand on Track or Ventoux when terrain/path fails | Verify actual loaded view on more race routes |
| `inflatableCanopy` | Shared planner anchors shelter behind actual accepted fence; actual tested sites mostly reject slope/object conflicts | Find verified dry flat shelter area, no forced shelters |
| `briefing` | Actual Track One second-lap fenced three-dachshund briefing; once per goal, removed in unbounded ride | Verify other suitable events without duplicates |
| `photographer` | Shared planner derives from measured race barriers, repeated-lap pass metadata preserved; no all-routes actual mount claim | Confirm actual camera operator placement on safe berm |
| `bench`, `flowers` | Actual Greenfell village forward and reverse show shared Village Kit bench/flowers on the existing measured 6m paved square; identical IDs/seeds at high/low detail and platform base gap 0.00 m | Extend to other existing authored squares; separate sloped roadside candidates still reject relief |
| `fountain` | Integrated, confirmed plaza only. Greenfell roadside candidate rejects relief | Identify verified level plaza with adequate walking clearance |
| `shade` | Ventoux native adapter accepts only confirmed existing terrace table when open; winter closure prevents forced parasols | Verify an actual open terrace, no invented tables |
| `stump` | Shared route-life candidate from verified habitat/woodland; tested native sites rejected geometry/spacing | Find safe varied woodland-edge locations |
| `stall` | Candidate only from confirmed square; no actual mounted evidence yet | Verify physical market-square context and free walking route |
| `bikes` | Requires confirmed café and clear approach; generic WORLD does not currently feed these anchors | Use authored/verified actual café frontage |
| `hay` | Requires confirmed harvested field and season; no generic verified source yet | Feed explicit regional harvested-field data |
| `pasture` | Ventoux adapter derives from mapped field/meadow boundaries; no accepted sampled Bédoin/summit placement in this review | Verify actual mapped meadow, keep existing stone/hedge boundaries, avoid duplicates |
| `cairn` | Planner requires confirmed trail visible both directions | Supply verified trail anchor and test both directions |
| `camper` | Requires actual parking context | Identify true parking/turnout and reserve access |
| `footbridge` | Requires two verified banks and safe geometry; existing route bridges remain intact | Source an actual off-road stream crossing, not an arbitrary extra bridge |
| `windsock` | Requires verified pass context and space | Use surveyed/authored pass location, check clearance and wind direction |
| `makeBrook` | Library export only; no route mount in this candidate | Integrate only on confirmed existing water surface with measurable flow direction, preserving terrain/water owner |
| `wildlife` / shared wildlife studio | Legacy roadside system shares studio; new placement uses regional habitat selection and physical reservations. Tests here reject wildlife colliding with existing geometry or grade | Verify actual region-specific animal locations and near/far quality without placing on the road |

## Known validated fixes

- Ride goal and free-route source-window changes invalidate the placement plan; one lap to unbounded removes finish decor.
- Unbounded named loops retain summit/sprint events at lap boundaries; repeated passes and photographers keep stable IDs and animation seeds.
- Actual WORLD lane width and rendered junction apron constrain object footprints. A rejected gate may use a measured side board at the timing station. Wider side setbacks are remeasured, never a clearance override.
- Signage follows confirmed route country; unknown/mixed is neutral FINISH.
- Near studio actors enter within 55 m, leave beyond 75 m; user-selected low detail always remains lite. Existing model remains visible during an async upgrade. Static props are not unnecessarily rebuilt.
- Exact probe caches preserve geometry and occupancy. Known static identity-transformed road/support/terrain meshes use lazy vertical triangle buckets and actual Three ray/triangle tests; other meshes retain ordinary raycast.
- Existing authored settlement square furniture uses shared Village Kit and keeps the original measured platform reservation. Central walking route remains free. Actual Greenfell forward/reverse share the same bench and flower IDs, stable at both graphics levels.
- A new cross-object instance batch reuses the already-shared static fence/board and lite crowd geometry/materials. Logical roots remain for physical identity, with object/finish ID and animation seed on each batch instance. Original parts are restored if batching fails; actual same-position draw-call proof completed (see below).

## Separate performance findings

- Initial actual Track plan after measured shoulders: 4.416 s, 48 barriers approved; scene p95 roughly 33.5 ms at sampled stationary positions. Actual finish side board and fenced briefing verified.
- Greenfell combined forward: up to 92 group roots visible and stable across detail levels; high/low actor count preserved. Before acceleration, initial plan ~2.0–2.1 s, with ~1.36–1.44 s collision probes on the measured native scene. Exact acceleration reduced measured plan 2,007 to 1,487 ms (−26%), collision probe time 1,364 to 887 ms (−35%); accepted items and all decisions JSON-identical (211 items). At the identical 63,928.138 m position after batching, all 92 logical IDs were stable at both graphics levels, 211 accepted items and all decisions JSON-identical; 23 real batch draws carry correct object/finish IDs and animation seeds for every instance. High draw calls 2,179 to 1,591 (-27%), with exactly 3,122,462 triangles; p50/p95 33.3/33.6 ms versus 33.4/50.1 ms before. Low calls 2,094 to 1,330 (-36.5%), p50/p95 33.3/33.5 ms. Latest identical plan 1,448 ms, collision probes 843 ms. No browser errors or context loss. Later extended seek/window run had higher variable frame times. These are stationary sampled frame times, not an end-to-end ride FPS guarantee.
- Ventoux Bédoin baseline with no new placement groups had p95 ~116 ms; near summit with 2–7 visible groups, p95 ~150–167 ms. Native terrain performance is a separate major concern; no 9/10 assurance.

## Additional completed verification

- TT Stelvio: ordinary native browser, 5.175 m live motion on the 13,920 m route; three final stations at 13,780/13,875/13,910 m, all nine actual road rays passed at both levels, p95 33.4 ms high, no page errors or context loss. Planner 528.2 ms: all 154 attempted placements legitimately rejected (115 terrain grade, 25 relief, 14 existing object/path), existing summit gate visible and retained without duplicate. Summit landscape visually remains sparse.
- Existing-window service worker: old public build .02 / v517 controlled a real local Chrome tab. Same origin switched to .03 / v518, reg.update activated new controller, same-tab reload reported .03; runtime, stream, context, batching and village v17 shared kit were loaded and checked; no page errors. Both old and new caches temporarily coexist as designed; no production browser modified.
- Private candidate focused suite 86/86, build guard 5/5, public build green. Local evidence uses real product browser with synthetic trainer and monotonic station seeks, not a physical ride.

## Verification still open before wider release

- Continue broad real-road, terrain, and people clearance checks and maintain the exact spatial/instance acceleration invariants.
- Regional source anchors for fields, parking, footbridge/café, pass and actual brook water. These library exports are not evidence of mounted use.
- Native representative placement scope verified. No production push from this review. A final current-main composite integration and release verification remains the parent builder’s responsibility; no all-routes or 9/10 claim.
