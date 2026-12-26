# Existing-world junction audit and Pienza itinerary candidate (2026-12-26)

Review baseline `a10da515d786753eb253758815a57081e9e88205` (.22 after Codex
merge). Isolated candidate only; no main, no deployment, no version bump.

## Broad read-only audit

The production world contact preparation (exact harmonized graph, shared road
corridors, native poses, connector detours, Pienza/Borderlands surface fit,
crossing heights, street fans, road layouts and seam clipper) was sampled at no
more than 2m. 55 non-sand physical edges, 159,529 centre contacts, 104 compiled
circuits/fixed time trials, 185 unique directed travelled junction pairs.
No missing centre contact; largest 2m displacement 2.416m. Separate existing
pavement audit: 306,536 physical triangles, 1,564,947 lane samples, zero foreign
pavement between 0.1 and 2.8m above the evaluated contact. This is not a new whole
world terrain-mesh/support audit: prior actual browser tests are documented in
`routekwaliteit-2026-12-25.md` and `route-integration-audit-2026-12-26.md`.
Raw Flanders/Border/Leuven repeat-center crossings in a two-dimensional diagnostic
are mainly existing owner-reused shared pavement, not independent colliding
roads. One Border distinct high crossing is 12.19m. Pienza's standalone loop,
Pine Hollow MTB and native Valley/Leckhampton/Mountain of Death have no proper
nonadjacent centreline self-crossing in the sampled physical layout.

Remaining high-signal authored junction issues (turn measured through ±4m
centerline chords, not speed or steering angle):

- `tuesday-border-close -> -flanders-ridge-to-border-start`: 173.02° at
  Total Big 59,893m; reverse scenic-flanders-border-return 4,352m.
- `east-bay-to-pine-trailhead -> pine-hollow-mtb`: 149.68° at forest-mountains
  46,394m and reverse equivalent; Pine Hollow standalone remains a 15km technical
  MTB, with physical -24.48% measured near 14,968m (source/terrain review before
  any alteration). `pine-hollow-mtb -> pine-trailhead-to-hill` 143.20°.
- Leckhampton native edge `leckhampton-native-a-b`: sharpest 54.59° at 5,125.45m,
  radius estimate 4.22m; source-preservation required. Synthetic
  `tuesday-border-close`: 50.80° at 3,644m, radius estimate 4.53m.
- Border reassessment: close intentionally follows the original recorded loop
  tangent. Five arms at the junction, plus an earlier recorded pass beneath the
  north sector. 3,843 tangent-constrained cubic trial paths with min radius 8m,
  full 7m ribbon and physical-vs-logical length within 20%, all overlapped another
  road polygon (minimum 52.535m²); none proven safe without a new supported
  crossing. Eight alternate entry/loop/exit itinerary configurations F/R still
  have 150–173° max turns. HOLD, no arbitrary geometry/route change.

Local diagnostics (not source data, not publicly copied):
`vride-network22-audit.json`, `vride-world-crossings22-audit.log`,
`vride-border-junction-dense22.json`, `vride-border-junction-turnfit22-diagnose.py`,
`vride-pienza-finish-dense22.json`, `vride-world-route-alternatives22.json`.

## Correctable itinerary: scenic Borderlands & Pienza long link

At `pienza-finish`, the two existing south approach arms share the same graph
endpoints but face different directions. Old alternative itinerary enters via
`border-pienza-entry-south`, rides the complete Pienza loop backwards, and
exits via `-border-pienza-return-south`, causing two near-turnbacks (145.38° and
149.54°). A pure geometric bypass search yielded zero suitably radius/length
bounded proposals; **the better fix is the existing legal other pair of arms**.
Swap only `border-pienza-entry-south` → `border-pienza-return-south` and
`-border-pienza-return-south` → `-border-pienza-entry-south`. Every other leg,
complete reverse Pienza loop, Borderlands loop, exact graph, road ownership,
source roads and shared links stay unchanged. Reverse variant uses exact reversed
leg order and direction.

Two new explicit route IDs `scenic-border-pienza-alternate-v2` and
`scenic-border-pienza-alternate-v2-return` keep records/PBs separate. The legacy
IDs and exact original leg arrays remain directly loadable for saved rides,
old links and history. Normal selector uses existing `catalogHidden` /
`catalogReplacementId` mechanism so only the corrected named pair appears;
canonical restore maps only the two explicitly superseded catalogue IDs.
The original recommendation is not shown as a confusing duplicate.

| Physical itinerary result | F prior → revised | R prior → revised |
|---|---:|---:|
| Distance | 93,068.6913m unchanged | 93,068.6913m unchanged |
| Ascent | 1,046.43 → 1,046.44m | 1,047.05 → 1,047.06m |
| Max junction turn (±4m) | 149.540° → 50.796° | 149.539° → 50.794° |
| Pienza-finish max | 149.540° → 34.507° | 149.539° → 34.514° |
| Junctions >90° | 2 → 0 | 2 → 0 |

All original 54 unrelated circuit definitions byte-equivalent canonical JSON
SHA-256 `d95ef219c3f01184f194ac93808447b94456d030d58de9df34edb927246a019e`.
All 34 scenic point-to-point definitions unchanged; world graph, geometry,
terrain, physical road layout, source data unchanged. The virtual standalone
Pienza loops are unaffected. The 18 visible scenic circuit cards remain 18;
20 definitions include the two hidden exact legacy routes.

Two new regression tests were first red on exact `.22`, then passed with the
new candidate. Actual production surface F/R join calculations derive from
existing source graph and runtime, with zero missing contact. 21/21 targeted
scenic/route-library/alias/itinerary checks passed; 18/18 targeted time-trial/
alias/itinerary checks passed. The isolated candidate includes module cache URLs
(scenic itinerary v2, world circuits v36, time-trial v10); parent must increment
product version and shell cache once on serial integration. Browser QA still
required for the new F/R itinerary at the exact two Pienza-finish junctions
and selector, with normal movement. No user routes removed and no production
release implied.

## Integrated review .25

Exact itinerary patch `12a500b4` applied on review `.24` + Glandon HOLD docs
`4e2ddf6`. The only merge conflict was the service worker cache list. Preserved
all current routes, source scenery, terrain/rail/tunnel/water/architecture
modules and Codex main `93a7fcf`; added the three new exact module URLs and
advanced shell 346/product `.25`. All versions of still-referenced prior
modules remain cached. No Strava/analysis changes. 97/97 targeted tests
passed, including unchanged route definition/hash checks and catalogue aliases,
TypeScript noEmit and public build passed (including exact source/regenerated
route gates, 5/5 weather tests). All six changed public module/HTML/cache/version
file hashes match the allowlisted public build tree. Actual normal offline browser test
uses `tools/pienza-alternate-browser.py`; the working tree is not published
until F/R route-picker and moving junction proof are confirmed.

The existing selector computes ascent from its unharmonized library graph,
whereas the physical route runtime uses the harmonized surface graph. The
selector's raw ascents are 1,048.668→1,048.677m F and
1,049.110→1,049.115m R, both <0.01m changes. As before, approximately 2m
higher than harmonized physical sums. This existing difference is explicitly
not corrected here because the itinerary change does not alter physical roads
or the common elevation algorithm. Selector and runtime agree exactly on
93,068.6913m length.

### Integrated actual browser proof: PASS (scope: revised itinerary)

Chrome offline, actual route picker: searched Pienza, clicked the normal
cards and details for both new IDs. Exactly two alternate rows returned; the
legacy pair is absent from catalogue but preserved by code/tests. Both show
93,069 km, +1,049 m; ETA F 3u35/R 3u36 and max grade 11.8/12.7%. No UI
errors. Actual new route engine loaded both exact IDs and native runtime
advanced with test trainer 40km/h (not hardware) across both changed physical
joins, 11 consecutive normal detail35 frames per joint. No direct renderer
capture bypass, no manually stepped camera or fabricated frame. The actual
runtime distances and ascents match the harmonized pure regression exactly.

| Dir | Changed join station | Max ±4m chord turn in captured sequence | Max actual 3-lane ray contact discrepancy |
|---|---:|---:|---:|
| F | 52,100.000m | 28.771° | 5.676mm |
| F | 74,639.691m | 32.666° | 4.824mm |
| R | 18,429.000m | 32.721° | 6.208mm |
| R | 40,968.691m | 28.683° | 4.415mm |

132 actual pavement rays, every hit present, all four measured edge transitions
correct. 44 actual frames, all 40km/h and normal direct-path at detail35, no
JS/WebGL/context loss. Local durable proof
`vride-pienza-alternate25-smoke-20261226` includes actual route picker PNGs,
44 moving PNGs, `picker.json`, both route report JSONs and `browser.log`.
Fresh independent F critique confirmed continuity/no visible teleport or
open road; hard triangular asphalt/gravel material seam, sparse/coarse
landscape and blocky low-detail spectators remain. This is a bounded proof of
the edited junction sequences, not entire route/curvature/FPS or landscape
quality 9/10. Independent reverse visual critique also scoped PASS: connected roads with no
holes, fence or visible obstruction. The pale branch is the existing intentional
Pienza white gravel surface, not a wrong route color; the boundary needs a
more believable tapered material transition. Reverse sun exposes repetitive
oval road specular stains. No general landscape quality signoff.
