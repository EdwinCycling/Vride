# Additional precise BGT coast furniture: postboxes and poster column

Stacked candidate on bench commit 42e85df8, base main .21 / 0beb9794. No duplicate
library; two extra models in the same `simulated-coast-furniture.mjs` geometry
factory and same source-owner planner/chunk instancer. Existing 1148 source
records untouched. Added only six new unique active ground-level BGT point IDs:
five actual `brievenbus`, one actual `reclamezuil`. Same archived 88 public
PDOK BGT straatmeubilair source files (CC0), exact manifest SHA256
89fa783fee994e1b98cc91a6a55c48b45b3330a59820a8b06811cf1ba90b5dec
verified again. Point selection exactly the original 5–90m corridor, no terminated
or non-ground-level points. Reduced source module carries RD coordinates/class/
public object identity only, not imagery or raw source data. Original count
remains 1148 with separate additionalSourcePointCount/Accepted diagnostics.

New objects append after existing furniture, so cannot change earlier acceptance.
All corners must be confirmed existing BGT paved class 9, finite ground/slope,
clear route and excluded city/harbour/landmark owners, nonoverlap with all
preceding mapped furniture. No proposed new object moved away from its source.
Postal model is common Dutch orange two-slot street postbox (official
[PostNL orange street mailbox](https://www.postnl.nl/versturen/brief-of-kaart-versturen/hoe-verstuur-ik-een-brief-of-kaart/brievenbussen/)
and [two-slot explanation](https://www.postnl.nl/Images/postnl-handleiding-5-6_tcm10-18314.pdf?version=2#page=15)),
not asserted manufacturer/function status. Poster column is a modest
representative neutral coastal graphic display, no real/fake ads or branding.
Actual shape/orientation unknown from BGT points (not source asserted).
Both models inside conservative 0.66×0.44×1.43 / 0.88×0.88×2.24m volumes;
one instanced batch per type/chunk, no new texture, library or package.

CPU integration: six coast route fixtures with all currently used exact
city, Kijkduin, north cities, harbour, lighthouse, keeper homes and monument
exclusion planners. All six points accepted on both full directions plus
Hoek–Scheveningen and reverse; none in northern split (out of scope). Existing
BGT information board regression still passes. 8/8 tests, including precise
source IDs, full paved corner test, owner exclusion, shape bounds and compact
mesh budgets. This is source-based CPU geometry, not yet actual native rendering.

Recommended endpoint checkpoint:
- Full F: Kijkduin column s11097.994m, nearest road 5.876m; R s30692.633m, d5.891m.
- Full F: Scheveningen orange postbox s17345.383m, d5.543m; R s24443.258m, d5.498m.
- Native actual route owner, all paved corners and close/far screenshots per
  direction still required; no production enable or main merge from this branch.

Explicit unresolved source audit: 79 art points, 7 commemorative monument
points, 15 playground points, 29 gates, 2 fountains, 84 overhead-line masts
within corridor. Exact object names/shapes/physical footprint unavailable from
these type points alone; not an excuse to generate an arbitrary recognizable
artwork, fountain or gate. Extra fountain point nearest road 13m (Noordwijk)
is promising once accurate local basin/feature source is identified. No mapped
flagmasts (mast points all `bovenleidingmast`), no source-labelled terrace,
parasol, beach-entry sign, or exact boardwalk in the archived BGT furniture
files. Existing Noordwijk informational panels already have separate exact
four-point BGT owner, three pass native source gates; do not duplicate them.

No added route/road/terrain changes. Await native GPU slot later.
