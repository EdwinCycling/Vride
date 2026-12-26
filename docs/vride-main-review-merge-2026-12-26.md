# Review merge of Codex main, 2026-12-26

Review version `1.20261226.22`, shell cache `343`.
First parent review `.21` `72403848162192959d28415411efcebfc3c3c99c`;
second parent Codex main `6b816b4028141a806c492cf800f4ac5347b79654`.
Normal merge, no force, no main deployment. The local review worktree did not
edit or overwrite the user's main worktree.

## Conflict resolution

- Route loader retains canonical Cuines geometry revision, periodic loop closure,
  virtual exact station interpolation, generated climb gates, regional transforms,
  source-map correction and all existing combinations. Codex's 15 independent
  ascent thirds run through that same exact loader and HUD. These are virtual
  route thirds, not official climb results. No synthetic thirds replace the
  verified complete route climb gates. The compact catalogue expands from 56 to
  71 entries, 99 to 104 valid terrain-derived timing gates; all 56 previous
  records exactly equal `.21`. The five extra gates passed the same validation.
- Browser picker uses approved complete virtual rides and native recommended rides
  before combinations and separate climbs, downhill and times. The independent
  climb parts remain accessible even below 5 km; short non-climb connector cards
  and non-startable source betas stay hidden from the normal ride list per Codex.
  Existing precomposed continuation choices remain static, not live routing.
  Route shape remains in the detail card when available; the profile artwork is a
  fallback. Virtual categories stay explicitly labelled. Source description and
  review attribution are not discarded. Codex's single `#credit` was moved into
  the Sources panel and all existing source credit append calls still address it.
- Codex weather options and controls, precipitation, night transition, HUD layout,
  climb gradient/telemetry and route map zoom are retained. The complete weather
  menu also works in quick ride settings; explicit manual controls disable the
  automatic Télégraphe rain scenario. Native Christmas preset remains snow.
- Roof weather shelter uses actual station-to-row mapping and requires emitted
  source-confirmed French roof spans, never an omitted unsupported ceiling.
  Existing rim, normal, bridge-support/rail, wall, tunnel, Grand-Maison geometry
  and all other source-guarded regional mounts remain unchanged. No road or DEM
  file altered by the merge.
- Codex black-centre render recovery is retained. Its direct render callback is
  the reviewed French SIM ACES display-fog path only for that region; otherwise
  original direct rendering. Composer normal path is unchanged, and retry/fallback
  must pass the same callback (including test of synthetic failed compositor).
- Merge import revisions: loader v11, structures v10, route library v16. The shell
  preserves both builders' asset paths. Seven earlier browser harnesses adapt to
  actual new render guard while remaining usable with earlier frames.
- Strava, analysis, native/private HOLD manifests and other builders' content
  are not rewritten. Main remains its own branch and deployment.

## Verification

86/86 combined unit/source/route/HUD/weather/graphics tests passed. A subsequent
new render-guard callback test passed (4/4 weather module), and the combined
selector/weather checks passed 17/17 after final selector treatment. TypeScript,
guarded public build and 5/5 build weather checks passed. Browser QA follows
serially with the actual merged runtime; no deployment approval is implied.

## Latest Codex HUD follow-up

The fresh pre-commit fetch advanced main to `93a7fcfe8a7cb7b6822b44b7ba8e62ad7e9dcb60` (.02). A second normal merge preserves that exact parent and its metric group CSS/ResizeObserver update. The first merge `2b54dc1f6c853f7a8b9f9cf5151917c503d90585` is not pushed independently; this single `.22` release retains review cache343 and includes the HUD v12 CSS/v6 JS cache URLs.
Final `.02` HUD integration: 31/31 targeted HUD/metric/visibility/ETA/selector/weather/fog tests; TypeScript, guarded build and 5/5 build weather checks all pass. The two HUD asset files exactly match Codex `.02`.

Actual merged final `.22` browser smoke, offline isolated contexts, normal guarded render path (exit 0): real catalogue returned 71 SIM IDs, 15 independently startable thirds, 10 continuation base IDs and 17 weather options. Only one credit element is in Sources, including correct regional source credit. Croix d75 at exact lake retains 1,221,996.742m²/6018 triangles and 94 retained/353 suppressed French roof rows. Rain at open D1006 is 0.869+ and shelter false, while the source-confirmed Grand Tunnel shelter is true and rain exactly zero. Glandon part 2 loads as 6644.79m and d35 direct cloud weather. Sella Colfosco d75 light snow retains all 30 source buildings and 361 source plants (349 LOD registrations) alongside four complete named climbs. Across five frames, 135/135 actual lane contact rays pass with no missing/buried contact, max error 2.274e-13m; no JavaScript/shader/context errors. Evidence folder `vride-merge22-final-smoke-20261226` contains JSON/PNG and `library.json`. This verifies the actual integrated runtime and not a physical trainer or production deployment.
