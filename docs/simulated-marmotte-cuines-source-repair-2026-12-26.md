# Marmotte Glandon: verified virtual-only Saint-Étienne-de-Cuines spur correction

## Evidence and scope

The held IGN beta `assets/beta-route-packages/france/manifest.json` route `beta-marmotte-glandon` is unchanged. Its map has exactly reversed parts 295 & 296: junction `[19694.7,-33809.205]` to `[19776.9,-33930.105]`, then exactly back, before continuing from the same junction. Each is 146.197 m, so a source-data excursion of 292.395 m. Old simulated course shows a 179.012° reversal at physical km56.622, published station 56,683.726m. Old actual normal detail35 renderer shows a self-overlapping road-edge line across the cockpit. This is not a designed hairpin.

Official [Oisans Tourisme itinerary](https://www.oisans.com/equipement/la-marmotte/) dated 24 June 2026 specifies D927 into Saint-Étienne-de-Cuines and D74 to Sainte-Marie-de-Cuines. The public [GPX](https://static.apidae-tourisme.com/filestore/objets-touristiques/plans/46/252/28703790/4065791.gpx), 2,853 points, was read only for independent comparison; no source GPX coordinates copied or used in runtime. EPSG2154 distance from original junction (957694.7,6476809.205) to official trace polyline **0.149m**, spur endpoint (957776.9,6476930.105) **146.310m** from trace. The official route passes the junction directly. [Savoie road authority order 22 June 2026](https://www.savoie.fr/upload/docs/application/pdf/2026-06/marmotte_granfondo_alpes_28juin206.pdf) independently confirms D927 and D74/D1006 junction route. The source path fingerprint (`sha256` canonical mapParts) is `5d60d2d37f911e7e1848ce9adf0ec207020ac6c62c5fe3a32aa9728302ba7167`. The held raw package SHA256 `5081f334c7b477f2dc29b862633b7070d8751c8a88bfe492570124407172705d` was not altered. Existing source licensing and all HOLD release gates remain unchanged.

## Correction and exact verification

Python `tools/simulated_route_source_repairs.py` only matches this source ID, exact mapParts SHA, count, exact pair and neighbouring endpoints. It returns a virtual-only shallow-copy with pair omitted, retaining original data. Changed source fingerprint or exact pair/gap fails closed; other routes are passed unchanged. No general source correction or private route exports. New revision `marmotte-glandon-cuines-spur-v2`. Full route generator uses same correction; targeted regeneration command:

```
python tools/build-simulated-routes.py --repair-marmotte-only
node tools/build-simulated-route-climbs.mjs --repair-marmotte-only
node tools/build-simulated-route-climbs.mjs --check
```

The original Copernicus tiles were acquired again. DEM extent, dimensions, tile names and full serialized 60m terrain byte equality were verified first. Then original pre-repair entire axis, entire profile and all index metadata were reproduced byte-exact from the original 30m DEM before targeted replacement; failure aborts without writing. Other 29 serialized axes/profiles are byte-identical. Terrain itself byte-identical. The source correction is resampled and uses the original altitude model: old and new exact endpoints 720.1/1852.1 m and max grade 15.93357% identical. Independently interpolated old elevation at nearest previous road segments outside a 300m local correction region: 21,831/21,906 new rows within 0.6m; mean absolute elevation change 0.002m, max0.1m, p95 0.008m. Thus source geography outside repair remains. Raw physical new max heading 88.12° (local max 64.99°; still angular real turn). Nearest corrected path to old spur endpoint >146m, junction within 4.19m. This is not the separate adaptive C1 road-resampling correction.

| Virtual route | Old distance | Corrected distance |
|---|---:|---:|
| `sim-marmotte-glandon` | 175524.27 | 175236.21 |
| `sim-reverse-marmotte-glandon` | 175524.27 | 175236.21 |
| `sim-combo-marmotte-glandon-huez` | 190235.06 | 189947.00 |
| `sim-combo-marmotte-glandon-huez-return` | 190174.96 | 189886.90 |

−288.06m each due smoothed geometry rounding. Forward gain 5741.1→5736.5hm; reverse 4609.1→4604.5hm. Both directions re-evaluated from actual corrected profile and original endpoints. Virtual route mapParts omit duplicate spur, while raw beta source preview has original held route; selection/ETA use new distance/profile and climb catalogue. Derived routes inherit geometry revision (reverse suffix). Targeted gate regeneration validates other catalogue entries and preserves all 52 unaffected entries exactly; all 4 affected IDs have revised stations and existing profileKey hash, so old climb Top3 results do not compete with new geometry. New activity object includes `simulatedRouteRevision` if applicable (no archive/storage/Strava change or live account test; persistence path needs normal integration QA). Existing historical activity records not changed. Held source preview gate and source route remain untouched.

## Tests and normal browser inspection

4 Python source correction regressions pass (copy-only, fail-closed fingerprint/pair, untouched other sources). 18 focused JS route loader/map/derived/real geometry/climb gate tests pass; targeted catalogue check passes; `git diff --check` clean. Actual baseline D35 browser normal renderer, original .15 `france.json/index.json/climbs.json` overridden exact historical data, old junction stations56535.6/56543.6/56551.6 plus old spur endpoint56683.726. Zero JS/WebGL/context loss, old incorrect distance and ascent. Candidate normal D35 direct route junction56532.585/56540.585/56548.585, new geometryRevision verified, correct distance/ascent, zero JS/WebGL/context loss. Geometry and heading intentionally differ at junction; cannot claim same camera pose after removing route. Evidence `vride-spur-before-20261226` and `vride-spur-after-20261226`. Compare old source endpoint frame (painted white edge intersecting asphalt confirmed) against direct candidate town connector. Collisions and 179° reversal are fixed for the specific false spur, not all other bends or crossings. Terrain and sparse town scenery still far from professional quality. Reverse smoke planned; no live trainer, timing persistence, full route or production deployment claim. Existing rail repair separately managed by parent .18; do not combine this data patch with rail, roof, lake, Strava or analysis changes. Integration version to be incremented separately.

Reverse actual normal D35 smoke completed at corrected published stations118687.625/118695.625/118703.625 (exact same physical camera positions as F sequence in reverse order, within floating precision), geometryRevision suffix `:reverse`, length175236.21m and gain4604.5m, zero JS/WebGL/context loss. Evidence `vride-spur-after-reverse-20261226`; reverse central junction image shows the remaining sharp real 65° transition, not self-overlap. This needs C1 refinement, as described above. No second town detour or blank turn is rendered for corrected route.

## Shared review integration .20 — targeted only

Exact isolated correction 8cc8f93 integrated onto .19 `3792019`; prior .15 rim,
.16 precomposed route selection, .17 Sella normal correction, .18 rails, .19
France mapped tunnel guard/source data all retained. Loader v10 cached in
cache341 with other modules intact, version1.20261226.20. Both held source and
unrelated route/map values are explicitly preserved. Verification against exact
.19: 29/29 unrelated serialized axis/profile strings and full terrain blobs
identical, 29/29 index entries identical, 52/52 unrelated complete climb-catalogue
route records identical; only four affected IDs differ. All revised climb
profile keys are disjoint from old geometry keys; raw beta package manifests
byte-identical. Current virtual picker retains .16 continuation logic and
canonical selected revision, new activity metadata optional only for repaired
SIM. Historical archive persistence/live trainer not exercised.

Offline exact reproduction from the cached original Copernicus 30m DEM
1321×1321, using existing generator's terrain fingerprint and old/new source
axis/profile checks: `repair_marmotte_only()` returns already exactly generated;
both France/index file bytes unchanged. Git-normalized source repair is
idempotent; no network call needed for this verification. Runtime data hashes
from the local reproduction: France acc9e8f2f9e26bba5a992e5fe918e8fd9f91a02629ddcd503da3ce0404f63431,
index e6d66df0f6c36078216f9abd675348176f5c6fe321e53ddf20c2af53c6334ae8.
`node tools/build-simulated-route-climbs.mjs --check` passes, 56 routes/45 with
climbs/99 gates. No adaptive C1 smoothing integrated. Separate C1 audit reported
corrected Glandon candidate F/R zero overlaps but 58 held; Croix 17 preexisting
unrelated overlaps. These remain independent follow-ups. This patch removes
only the demonstrably invalid Cuines spur and does not claim visually smooth
or globally collision-free route quality.

Fresh integrated .20 actual normal detail35 frames at corrected Cuines F56540.585
and R118695.625; exact same physical camera positions to 1e-11, normal direct
renderer, no JS/WebGL/context loss, revision `marmotte-glandon-cuines-spur-v2`
and `:reverse`, length175236.21m, ascent5736.5/4604.5hm. 75 road lane rays per
direction all hit, no burial, residual ≤5.69e-14m. Prior .18 rails and .19
French source roof audit active. F source spur is no longer traversed; R genuine
remaining sharp transition visible. Evidence folder `vride-cuines20-smoke-20261226`:
`sim-marmotte-glandon-35-golden-0-56540.585.png`,
`sim-reverse-marmotte-glandon-35-golden-0-118695.625.png` and JSON alongside.

One existing chainage regression used the old published station 152332.1m;
trusted old world coordinate independently matched corrected axis at
152044.544970m (horizontal residual 1.55e-13m). Updated test station to
152044.545m, retaining the original uniform-vs-physical sampler grade-sign
assertions unchanged (>7/<−7 including smoothing); not weakened or skipped.
31/31 focused JS tests, 4/4 Python source correction checks, TypeScript and
public guarded build passed. No live trainer/save/production test by agent.
