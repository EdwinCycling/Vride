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
| `inflatable` / finish arch | Integrated planner, but Track One and Greenfell actual junction/obstacle constraints reject arch; safe side markers retained; Ventoux summit grade prevents arch | Verify real suitable finish site (TT Stelvio); never force into junction/wall |
| `arch` / berg or 1 km arch | Greenfell existing summit gate remains visible; no duplicate gate imposed; new gate rejected at constrained summit | Verify shared arch on suitable physical source site |
| `grandstand` | Greenfell one measured candidate, actual stream allowed; no grandstand on Track or Ventoux when terrain/path fails | Verify actual loaded view on more race routes |
| `inflatableCanopy` | Shared planner anchors shelter behind actual accepted fence; actual tested sites mostly reject slope/object conflicts | Find verified dry flat shelter area, no forced shelters |
| `briefing` | Actual Track One second-lap fenced three-dachshund briefing; once per goal, removed in unbounded ride | Verify other suitable events without duplicates |
| `photographer` | Shared planner derives from measured race barriers, repeated-lap pass metadata preserved; no all-routes actual mount claim | Confirm actual camera operator placement on safe berm |
| `bench`, `flowers` | Existing measured 6m paved settlement square now uses shared Village Kit instead of legacy cube bench/planter with a clear 2m central walkway; native proof pending | Verify both directions at actual village; separate sloped roadside candidates still reject relief |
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
- Existing authored settlement square furniture uses shared Village Kit and keeps the original measured platform reservation. Central walking route remains free.

## Separate performance findings

- Initial actual Track plan after measured shoulders: 4.416 s, 48 barriers approved; scene p95 roughly 33.5 ms at sampled stationary positions. Actual finish side board and fenced briefing verified.
- Greenfell combined forward: up to 92 group roots visible and stable across detail levels; high/low actor count preserved. Before acceleration, initial plan ~2.0–2.1 s, with ~1.36–1.44 s collision probes on the measured native scene. Latest exact acceleration benchmark pending. High p95 ~50.1 ms, low ~33.5 ms on the dense same-position comparison while no other test was running. These are stationary sampled frame times, not an end-to-end ride FPS guarantee.
- Ventoux Bédoin baseline with no new placement groups had p95 ~116 ms; near summit with 2–7 visible groups, p95 ~150–167 ms. Native terrain performance is a separate major concern; no 9/10 assurance.

## Verification still open before release

- Exact current revision native Greenfell forward/reverse and TT Stelvio; actual village shared asset contact and identity; existing-browser service-worker .02→.03 update.
- Compare placement plan timing and exact accepted items after spatial acceleration, and high/low scene fidelity. Keep real road/terrain/people clearance.
- Regional source anchors for fields, parking, footbridge/café, pass and actual brook water. These library exports are not evidence of mounted use.
- No production push or release approval from this review until the current native evidence is checked.
