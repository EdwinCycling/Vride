# Rare vehicle overtakes: .26 source ceiling across WORLD and SIM

Base `85399f3c` / 1.20261231.26. Earlier WORLD audit `cc40e6e8` measured 165
physical road layouts, 162 ordinary motor-road candidates, maximum ordinary
7m. Actual smallest Austin Seven body requires conservative 8.519m paved width
to avoid conflict under unrestricted rider right-lane target, 11.519m for the
unchanged 1.5m passing gap. That proof also rejected genuinely continuous
horizon retirement on the Upper Dale reverse candidate and found no hidden
entry for already-ahead Buttertubs/Fleet vehicles. Those HOLDs remain.

## Independent simulation scope
`node tools/simulated-overtake-width-audit.mjs` measures all six Coast source
axes using actual local width provider and verifies the *active* runtime width
policy for each group. Catalogue: 30 base+32 combos+43 climb variants =105.
Coast 6, Sella 40, France 59. Six loaded Coast source axes 20,939 rows,
14,439 source-classified rows; all width plans cap at 7m; measured BGT-classified
cycleway width max4.925m (classification is paving, not motor-road access).
All six actual source axes have minimum plan width 2.501–2.836m. Their source
fillets/bridges/roof exclusions cannot widen beyond the nominal width.
Kijkduin owner calls the exact same `planCoastCycleWidths` provider. Its
.55m physical shoulder on either side is not a certified driving lane; even
counterfactually adding both shoulders gives only8.1m. The old cosmetic terrain
strips descend from pavement into the verge; never treat them as traffic lanes.

Other genuine public simulation road ribbons are bounded by active code:
- Default rendered pavement:3.5m half width, 7m total.
- Sella/Gardena bridge width `Math.min` with3.5m; only narrowing. Lower Pordoi
  modeled profile/fillet does not widen pavement. Combo/part slicing does not
  add a new traffic corridor.
- Croix actual source ring2.75m half width and transitions3.5-.75*v; junction
  ring is not a separate overtaking lane. France per-source overrides use
  `Math.min(..., roadHalfWidth)` and cannot widen the nominal ribbon.
- Private direct QA sections (not ordinary published SIM), athletics track,
  unclassified GPX/user paths, ornamental terrain, crossings and shoulder
  meshes are not certified new motor lanes. No unverified external/private API.

Actual unrestricted indoor steering stays at [-1.75,0,+1.75]m and live target
updates with `lane += (target-lane)*min(1,dt*3)`; no forced move/lock. Recompute
minimum using current manifest Austin body1.48m and padded width2.438m:
8.518m collision-only and11.518m with required gap; previous more conservative
actual measured2.439m enclosure gives8.519/11.519m, retained. Even absurd
zero-width traffic requires7.6m for the same gap and legal continuous edge.
A modern car or van only consumes more width, so it cannot make up the deficit.
This mandatory eligibility gate fails before longitudinal grades/corner/owner/
wheel/support/horizon checks; testing a pretty unobstructed horizon on these
infeasible roads would not establish a safe overtake. **No production mount,
no geometry/rider changes, no hiding or fake fade.**

## Requirement for a future supported event
A demonstrably genuine, continuous motor-road ribbon wide enough for exact
vehicle envelope + all allowed rider targets (at least11.519m for current
smallest, more for others), source-confirmed drivable lanes/ownership including
real legal access and right side of the road, actual continuous four-wheel
support/edge margin, no forced steering, robust acceleration/braking including
user stops, full owner/vegetation clearance, and real hidden entry followed by
visible passage and safe continuous natural terrain/occlusion exit. A separate
source-supported parallel traffic road with a physically disjoint corridor can
show ambient motion without competing with rider lane, but must be described
as traffic alongside/ahead, not as this requested same-road overtake. Neither
new geometry nor disabled user controls are an acceptable workaround.
