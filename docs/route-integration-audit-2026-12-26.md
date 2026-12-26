# Periodic route integration review — 2026-12-26

Baseline: `fc2a60eea84355955a058ef439ce4d9fd33b6142` (v1.20261225.39),
review candidate `4e44c33e7b4ee6fd1605457f74050618b53441d8` (v1.20261226.06).
The review branch is isolated; main and Netlify were not changed by this audit.
No external API, account or physical trainer was used.

## Broad integration tests

207 local test files (world/virtual route geometry, terrain, material, route
library, road contact, cadence/physics, climb timing/HUD, scenery, native
source gates, laps) produced **919 subtests: 902 passed, 16 failed, one private
fixture skipped**. The identical failing test files were run against a separate
detached exact main checkout: **45 subtests, 30 passed, 15 failed**. The same 15
baseline failures predate the review; no suppressions or runtime changes.

| Baseline failure family | Number | Evidence |
|---|---:|---|
| `bay-pienza-reroute` | 1 | hardcoded old `world-circuits.js?v=34`; actual `v35` is consistently imported and cached |
| `borderlands-bedding` | 5 | extracted `terrainH` VM fixture lacks existing `SIM_ROUTE` global; explicit `false` restores all five original assertions without editing terrain runtime |
| `hill-gate-trajectory` | 1 | historic two-route scope; four new scenic routes/TTs use the identical certified Greenfell↔Stelvio junction in the actual F/R direction |
| `native-mountain-death-world` | 1 | expected 38 circuits, current 56; subsequent native F/R geometry test still passes |
| `recorded-world-grade-transitions` | 1 | former 41 official-route assertion now examines 104 circuits/TTs. All legacy (no `catalogueKind`) recorded ascents and all distances are identical; only 10 new generated scenic/TT entries intentionally read smoothed virtual elevations, 1.97–5.21 m ascent delta |
| `ride-diagnostics` | 1 | its three executable direct-start path assertions pass; final static regex expects obsolete `pedalStartAboveSince` rather than the tested `warmupPowerGate` |
| `world-atlas-standalone-entry` | 1 | forbids standalone `valley` in normal library, but current catalogue explicitly includes the independent Alpine Valley practice route plus its distinct connected world version. Atlas still has no standalone graph entry. Duplicate display name is a minor UX ambiguity; no false connection |
| `world-bridge-runtime-wiring` | 1 | static single-line regex no longer matches multiline support call; actual `acceptedCrossings`/`pavementVisible` arguments and browser terrain/bridge support are intact |
| `world-locales` | 2 | count 38→56 is stale; independently 32 new route strings lack NL/DE dictionary entries (keys already chiefly Dutch; German translations incomplete), and five unrelated `index.html` copy strings lack translations. Existing localization debt, not route geometry |
| `world-race-setup` | 1 | old exhaustive race-list fixture excludes new verified scenic circuits; road-only eligibility and exclusion of trail/sand tests pass |

Only new regression: the isolated original source-ribbon pose test dynamically
extracts `at()` and omitted the new `RIBBON_LOOP` global. This was corrected in
the test fixture (true for the original source closed ribbon); the assertion,
runtime and existing source data are unchanged. That test now passes. The Borderlands native-terrain extraction fixture was also corrected with
`SIM_ROUTE:false`, matching its existing intended non-SIM test context; all
five original terrain assertions pass, no terrain code touched. The resulting
pass-equivalent count is 908/919, 10 pre-existing unresolved failures, one
private skip. No UI or production version bump is appropriate for test-only
adjustments.

## Pienza current-route audit (not the older GPX loop)

Existing main has already replaced the old duplicated GPX loop using authored
virtual east/west arcs in `pienza-forward.js`, retaining the original GPX
(27.563 km) separately. Actual circuit is **22.539691 km**, with 239.09 m
ascent F / 239.08 m R, exact endpoint XYZ closure. Route controls preserve
named recorded climb *profiles*, not original surveyed map geometry.

We built the exact current world render-preparation pipeline (node heights,
shared corridors, connector detours, Pienza/Borderlands surface connection,
crossing heights and street fans). We sampled runtime centerline at 4 m,
checked nonadjacent pairs with cyclic separation at least 40 m, and tested
actual planar segment intersections. Findings:

| Check | Forward | Reverse |
|---|---:|---:|
| Nonadjacent centerline pairs within 20 m | 0 | 0 |
| Self intersections (interior segments) | 0 | 0 |
| 20 m-window maximum climb grade | 12.83% | 6.56% |
| Last 2 km maximum grade | 0.00% | 0.34% |
| Maximum grade change across 4 m samples | 1.50 pp | 1.45 pp |
| Named climbs | La Balza 2.770 km / +160 m; La Rampa 1.364 km / +79.1 m | Two directional virtual climbs, +78.3/+152.9 m |

The maximum forward grade of 12.83% occurs at km 2.664 within the retained La Balza climb, not in the final road. The largest short grade change also occurs there; its source profile should not be silently flattened.

Thus the previously reported *self crossing* and *steep synthetic final climb*
are not present in this current route geometry. Source partial climbs are kept
as provisional virtual categories, not official race categories.

External connections differ from a self-crossing. We sampled nearest external
road at 1 m, and found no uncertified same-level overlap <7 m away from the
shared junction regions. At edge stations 7153–7185 m and 8759–8772 m, the
Pienza close arc passes above the separate Bay-to-Pienza-high connector with
86.28–87.04 m and 49.04–49.09 m elevation separation. Existing explicit
viaduct declarations cover these spans; the prepared graph construction test
(with a controlled ground fixture) verifies two bridges 7100.7–7239.7 m and
8710.3–8819.4 m with 85.35 m / 48.03 m headroom, unsupported span 39.76 m /
43.44 m and six/five piers. The remaining close neighbors are shared junction
approaches at circuit start/finish and the high gateway, not independent
crossings.

### Repair recommendation

Do not rewrite or re-synthesize the corrected Pienza loop based on the old
ride report. First verify the actual current browser/production build and
review the two intentionally high external viaducts with their terrain
supports. If the user still dislikes those bridges or sharp short grade
transitions, scope a separately designed fictional connector alignment with
no new intersections, preserve the two named climb profiles, update only
its impacted world graph/bridge certifications, and re-test both directions,
all linked circuits, terrain/road clearance and timing. Do not edit surveyed
source data or pull the original GPX geometry back into the new virtual route.

## Actual offline browser integration smoke

Chrome 158, separate ephemeral context, no APIs/account/physical trainer.
The full coast and Marmotte Glandon routes loaded as independent SIM networks
with no fictional world graph, no available lap goal or graph-continuation IDs;
all three contact samples each passed. Real test-trainer frame advancement on
a staged 2 m approach reached exactly 41,930.03 m and 175,524.27 m respectively,
stopped with the existing finish dialog and did not generate teleport climb
records. No full-distance trainer ride is claimed.

Pienza loaded as the actual separate authored world circuit: eight sampled
positions including both viaducts, final approaches and exact finish had road
contact, no JavaScript errors, no optical-vs-logical world elevation difference.
The actual renderer's `physical-contact` audit at graphics detail 35, five
lanes with ≤8 m station spacing, produced **14,100 checks**, zero missing
pavement or pavement below ground and zero uncovered centerline spans above
its 2.5 m elevation threshold. Pienza-close: 7,710 checks, 151 elevated centers
(120 earth-supported, 31 bridge). Pienza-route: 6,390 checks, 312 elevated centers
(all earth-supported). Actual rendered bridge headroom 85.38/48.07m, unsupported
span 43.33/43.44m, five piers each. Above-threshold support checks are not a
guarantee for every centimeter or every graphics setting.

Initial diagnostic screenshot immediately after jumping 12 km ahead showed a
green strip at km21.04, because the real road streaming loads one chunk per
frame. The same rider view after diagnostic prewarm shows the continuous gravel
pavement; this was a large artificial teleport/loading artifact, not proof of
a normal cycling defect. Existing true pier geometry was also inspected in
side-view screenshots. No ride saved and no source release or world graph
connection invented. Tests are reproducible via `tools/route-integration-browser.py`.

## Borderlands physical contact (existing world circuit)

Actual offline Chrome 158 renderer, detail 35, five lanes at <=8 m spacing:
**21,190 checks** (18,905 main + 2,285 close), zero missing pavement, zero
buried pavement, zero uncovered centerline spans above 2.5 m. Main has 520
earth-supported and 9 bridge centers; close has 128 earth and 6 bridge centers.
Two accepted bridge headrooms 11.285m / 4.385m; maximum unsupported spans
24.96m / 28.39m. Last 2 km max grade 0.54%, recorded range -15.59% / +13.23%.
Maximum visual vs recorded elevation difference 8.44m is the existing shared
road owner alignment from physical deduplication (trainer retains recorded
profile); not an uncovered pavement defect. This sampled audit is limited to
this graphics setting and does not guarantee every centimeter.

## Periodic review after Codex main merge (.22)

Review `e32eb4a3f3642008fe72b06b00c451896a65dbcc`, exact current Codex
main `93a7fcfe8a7cb7b6822b44b7ba8e62ad7e9dcb60`. The wider local route/scenery/
terrain/physics/HUD/source-gate run selected **234 tracked files**, not live
account, API, training history or analysis calls. Node test concurrency 2;
no browser, trainer, external network requests or production changes in this run.
Raw results: **1,042 subtests, 1,029 passed, 12 failed, 1 private fixture skipped**.
The selected test list, TAP log and a current-main failing-file replay remain
in the local evidence directory (not published):

| Item | SHA-256 |
|---|---|
| `vride-periodic22-files.txt` | `aec6ad38bfec90bc93fcf599943a3117f8e10704930445633de8b61049d1bf9f` |
| `vride-periodic22-full.tap` | `f4cf6aa2a1f37313c3d0f7396a22489864d3b532ddb2d076d1a69e76d058d9d4` |
| `vride-periodic22-main-failset.tap` | `77c70e595c6bc4a4d0227abcc64f650251ca02ed12af9236131821cc1a1965da` |

Exact current-main detached baseline replay of the ten common failed files:
**42 subtests, 31 passed, 11 failed**; the same named failures occur in review.
Ten are the previously documented baseline failures excluding the repaired
Borderlands extraction fixture. The extra baseline failure is
`ride-split-profile.test.mjs` asserting the old `center` dock list contains
`#rideTimeClock`, whereas Codex intentionally changed the layout. No attempt
was made to repair these 11 known failures. The optional Glandon private source
coverage fixture remains skipped intentionally.

One review-specific failure is the static runtime assertion in
`simulated-telegraphe-rain.test.mjs` requiring raw `visualWx.rain` in the
shader uniform, obsolete after merging the deliberate Codex shower and roof
shelter behavior. All four scenario tests for geographic fade, F/R pairing,
source scope and manual precedence passed before any change. The stale static
assertion is replaced by executing the actual production precipitation slice:
virtual or geometric cover must yield zero, exposed rain scales by shower,
clear air remains zero and the visual weather input is never mutated. Original
source blend, option precedence and cache assertions stay present. Actual `.22`
normal frames independently measured open D1006 rain 0.869+ and source-confirmed
Grand Tunnel rain 0, as detailed in `docs/vride-main-review-merge-2026-12-26.md`.
No runtime code, source asset, version, terrain, route, or other builder's
assertions are changed. This is a test-only adjustment, not an all-green claim.
Targeted rerun after the semantic assertion update: all 15/15 weather, regional
Télégraphe and source-confirmed tunnel tests pass. Pass-equivalent count for the
periodic run is 1,030/1,042 with 11 explicitly reported baseline failures and one
private skip; the entire broad suite was not unnecessarily rerun after the
single test-only adjustment.
