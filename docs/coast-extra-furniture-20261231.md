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
## Native combined bench and extra furniture proof runner

New compact test on the existing actual coast runner pattern (same native
simulation route, diagnostic camera at exact source RD, direct physical mesh
sampling; no source override or new route). Separate baseline/candidate
worktrees, one explicit authorized hardware-GPU slot; no SwiftShader fallback.
The Python tool can run from a candidate worktree against a supplied baseline
root. Validate current source hooks and transformed JS syntax CPU-only:
```powershell
python tools/coast-extra-furniture-native.py --root . --out C:\Users\Edwin\AppData\Local\Temp\coast-furniture-validate --mode candidate --validate-only
```
After GPU is available:
```powershell
python tools/coast-extra-furniture-native.py --root BASELINE_WORKTREE --out BASELINE_EVIDENCE_DIR --mode baseline --native
python tools/coast-extra-furniture-native.py --root CANDIDATE_WORKTREE --out CANDIDATE_EVIDENCE_DIR --mode candidate --native
python tools/compare-coast-extra-furniture-native.py BASELINE_EVIDENCE_DIR CANDIDATE_EVIDENCE_DIR
```
Full Hoek–Noordwijk F/R D100 noon 1360×900. Two frames (approach/close)
each at exact BGT poster column and nearest mailbox, plus actual selected
promenade bench by documented native source vicinity. Six frames per direction,
12 baseline and 12 candidate. The existing actual owner gate closure exposes
read-only paved/clearance/overlap checks. Match exact mounted instanced world
matrix by the existing source item's transform (no invisible synthetic marker).
Candidate new items must have one mounted visible mesh and lie within camera
frustum, every corner paved and clear, terrain ray matches native ground. Old
bench same source ID and actual world matrix, 408→488 tris. Compare all
previous owner IDs/transforms and road contact/native terrain/raycast rows
with 0.05mm tolerance, same camera/station/route length/ascent; no old owner
removed or moved. Preview images still require human visual gate.

Dry-run passed on current candidate. No actual browser/GPU execution yet.
During integrated release bump version/SW cache; this source module is under
general assets cache-first, so old `simulated-coast-furniture.mjs` must not be
silently served. The normal new shell version controls freshness; add source
module to optional precache documentation if used, not CORE_SHELL.

### Native browser check (main .23 exact, 7f7b79ff)

NVIDIA Quadro T1000, D3D11, D100 graphics, noon, 1360×900. Baseline/candidate each 12 captures at Kijkduin poster column, Scheveningen mailbox, existing promenade bench, both directions, approach/close. QA camera moved to minimum 11 m for close framing (identical baseline/candidate; production unchanged). Exact comparison: 270 road/terrain rows per direction, no deviation above 0.05 mm; 829 F / 809 R old native owners, exact identities and positions preserved; six additional native BGT source owners in each direction. All six captured mount tests per candidate direction pass single owner/matrix, frustum, terrain/contact, and clearance; mailbox/column pass existing native paving classification. Bench transform exact, actual native geometry 408 to 488 triangles, smaller height. Both browser sessions complete and exit. No frame-rate measurement; do not claim FPS parity.

Visual judgement: bench refinement clearly better, mailbox recognisable adjacent to path. Kijkduin advertising column looks isolated in a grassy dune scene despite source paving class. BGT confirms its location but does not prove that the rendered nearby built environment looks realistic; recommend retaining as source candidate until promenade/entrance context is improved if strict visual credibility is required. The overall landscape remains sparse in these views. No full-route visual grade implied. Local evidence: `coast-extra-furniture-baseline23-FR-v2`, `coast-extra-furniture-candidate23-FR-v2`, montage `coast-furniture-23-FR-compare.jpg` (Windows temporary directory).

### Selective release after native image review

Runtime allowlist now contains **only** the Scheveningen mailbox (`G0518.107e75757e2b46c88e61c5284c7d5466`, RD 78102.62,456824.89), with the bench refinement. Four other mailboxes have no individual native visual context check; the column is visually isolated. All five are HOLD, preserved in the full audit feature branch and earlier commits, and not instantiated by current production source. Existing geometry library remains reusable. Six-route CPU proof replays the *same* planner with the full audited six-source set and verifies deep equality of every remaining item (coordinates, source, heading, height, tint, ownership) against the selected one-source plan after filtering only the five explicitly held IDs. The original source file is untouched. Thus removal cannot change the approved mailbox or prior furniture transforms; the native .23 24-image comparison above is pre-selection and should not be mislabeled as a second native run of selected data. The selective native runner now targets only mailbox and bench. No shared Flanders, ride, surface, or cache edits in this branch.
