# Existing-route regression guard for Herriot integration

The exact .08 (`e5dd0df8`) and original .09 (`17beb632`) public builds were
run serially on the ordinary Greenfell named route with the test trainer and
an actual initial ride. Instrumentation seeks monotonically to the same
63,928.138 m event station. These are native Chrome/GPU observations, not a
full physical ride with a trainer.

The original .09 regressed the established object plan: 212 → 229 items,
49 original IDs gone and 66 added. 37 visible groups changed to 40 new
ones (92 → 95). Retained 163 records were exact. All 6 road contact rays
passed in both builds, route length and legs were equal. Actual drawing
calls high/low 1591/1330 → 1681/1397, p95 33.5/33.5 → 50/50 ms in this
sample. First frame 60.49 → 63.20 seconds. Five remote fine Yorkshire
terrain meshes added 166,661 vertices and 329,728 triangles even on a
fixed, distant route. Coarse grid unchanged (687,241 vertices).

This correction reinstates ordinary small support AABB obstacle semantics,
with exact triangle queries allowed only for explicit Herriot access, with
support-height measurements as before. Conventional race/village placements
continue with legacy clearance on Herriot routes too. The new conservative
terrain demand gate keeps full fine patches and their matching coarse masks
for all free/unknown/trial and nearby fixed routes; only distant known fixed
circuits can omit the remote shared fine ownership, leaving the coarse terrain
intact. A six kilometre broad envelope preserves the entire adjoining district.
No physical road graph or source elevation changes. The native follow-up must
confirm legacy identities, actual contact, coarse ownership and measured cost.

First correction `9d9ea80b` removed all remote fine terrain on the native
Greenfell run and restored p95 33.5/33.4 ms, but 216 items with 54 lost prior
IDs, 58 new IDs and 94 visible groups remained. HOLD. The remaining exact
diff showed original .09 had marked every WORLD detail terrain and gravel
verge as `placementGround`, bypassing prior collision obstacles globally.
They now carry a separate `herriotGround` tag, ignored **only** by explicit
Herriot access-ground probes. Standard small bounds and large triangle
obstacle tests remain intact, including accelerated repeated queries.

Second correction `96ace859` restored 211/212 original records exactly,
with no replacements and 92/92 identical visible logical IDs at both levels.
The remaining 3-km board's original acceptance was timing-dependent. In an
independent instrumented .08 native run, both .08 and corrected .09 produce
**identical full 211-item arrays and all six exact rejected footprint queries**.
The real board-position rays show the road gravel verge / earth support
0.083–1.153 m above the underlying terrain at these six points. The formerly
approved board would be buried; no unsafe placement is forced. All contact
rays still pass. One already-rejected wildlife candidate is absent in .09.
The previous .09 still incurred 35 more actual primary-pass draws high/low
and ~74k more triangles (same camera, instrumentation; no timing claim).
Remote unculled two-triangle Tour slogan decals were 3 → 37 actual draws.
The shared habitat planner globally caps plants at 18,000; all-world generic
shrubs/rocks/flowers use a sequential RNG and unculled instancing, including
remote new edges. The following correction scopes only these **scenery**
generators to the existing distant fixed-route demand predicate, preserving
free/near routes, and excludes modern Tour slogans on all 1940 Herriot edges.
Exact old/new source geometry CPU comparison: .08 146 vs James 159 segments;
demand-off scenery uses the same legacy 146 in exactly the same ID order,
kind, length, map points and elevation profiles. All graph edges remain for
routes, navigation and catalogue. Native follow-up required for performance.
