# Télégraphe geographically anchored virtual rain scenario — 26 Dec 2026

The existing native Télégraphe and France weather presets were restricted to
private source QA routes, not the public SIM runtime. Public Marmotte riders
had only global virtual weather. The new authored scenario deliberately uses
no live/observed/historical forecast. Source is the actual geographical pass
point: official OpenStreetMap node 60726578 version 9, 2017-09-25,
`mountain_pass=yes`, `natural=saddle`, named Col du Télégraphe, WGS84
45.2026999 N / 6.4446143 E, verified via
https://api.openstreetmap.org/api/0.6/node/60726578, OSM contributors ODbL 1.0
https://www.openstreetmap.org/copyright. Transformed using pyproj to EPSG:2154
E 970365.6212926218 / N 6461829.309000054. Source also credited in public NOTICE.

The actual virtual centreline must pass within 75m of the mapped summit; both
Marmotte-Croix directions pass within .845m, both Marmotte-Glandon directions
within .809m, standalone Télégraphe north directions within 4.880m. The Galibier
north profile also starts/ends at the Télégraphe summit, so that geographic
portion appropriately gets the same preset. Its actual higher snow region is
outside the rain scenario. No scenario on unrelated regions or courses. This
uses an authored 220m full-rain core and 1100m outer radius, with cubic smooth
geographical fade. Both directions use identical world coordinates and actual
physical-station interpolation, not a directional climb timing interval. The
rain strength is recalculated from course position; no remote API polling,
weather forecast, rider GPS, or source route geometry change.

## User control

Reuse the existing summit-rain checkbox in Settings, now clearly labelled a
virtual preset on eligible SIM courses, and identify the preset in the warm-up
summary. Default for legacy/unspecified preference is on only if global
weather is the default Golden. Existing non-Golden preference wins. An
explicit weather selection, including Golden/clear when already Golden,
turns the scenario off and remembers that preference across reloads. Global
manual rain remains manual rain even when the scenario itself is off. The
checkbox can re-enable the preset; its off preference remains off across
restart until explicit re-enable or normal Settings reset to defaults.
Existing weather conditions, scheduled/random weather and manual choices
remain authoritative unless the rider explicitly enables the scenario.
No new live-weather UI or selector redesign. Existing native QA controls and
weather behavior preserved. The windkloof, wind setting, road grade, trainer
resistance, route profile, distances, climb timing and other virtual settings
are not changed.

The preset blends only the existing `visualWx` visual values (rain particles,
wet asphalt, fog/light/sky, sound) and leaves the base `wx` object unchanged.
Outside the zone or with override, `visualWx` is exactly the base weather.
The existing Galibier static altitude snow shader is not altered. Route source
preview heights/roads remain HOLD and are not imported.

## Verification

Five scenario-focused tests and six existing version/cache tests pass;
TypeScript and public Netlify packaging build pass. Source coordinates,
symmetric F/R fade, unrelated rejection, explicit off/manual precedence,
base weather non-mutation and shell import checked. Actual Chrome tests are
run offline with physical trainer and account writes disabled, external
requests blocked, actual rider views and real virtual weather controls.

| Actual SIM course | Anchor station / axis distance | Rain at summit / base | Manual clear / off / re-enable | Galibier snow outside zone |
|---|---|---|---|---|
| Marmotte Croix F | 93691.752m / .845m | 1 / 0 | 0 / 0 / 1 | .793 |
| Marmotte Croix R | 84262.728m / .845m | 1 / 0 | 0 / 0 / 1 | .781 |
| Marmotte Glandon F | 91263.419m / .809m | 1 / 0 | 0 / 0 / 1 | .793 |
| Marmotte Glandon R | 84260.851m / .809m | 1 / 0 | 0 / 0 / 1 | .781 |
| Télégraphe north F | 12040.380m / 4.880m | 1 / 0 | 0 / 0 / 1 | not on profile |
| Télégraphe north R | 0m / 4.880m | 1 / 0 | 0 / 0 / 1 | not on profile |

All tested full Marmotte directions show visible rain particles and wet tarmac
at mapped summit, dry at ±2000m from anchor, with gradual mirrored fade (e.g.
Croix F -1000m .136, -500m .848, +500m .781, +1000m .053; reverse swaps those
values). Every tested route keeps its actual grade, wind 1 Bft, 80% trainer hill
setting, total length and total ascent identical at the same station across
manual clear, manual rain, checkbox off and re-enable. Manual normal rain is
1 with preset amount 0; manual clear returns 0. No JavaScript or WebGL shader
errors on successful route runs. Full routes unchanged:
177954.48m /6043.4m F/4911.4m R; 175524.27m /5741.1m F/4609.1m R. Standalone
12040.38m /882.8m F and 36.6m R unchanged. The six-course first browser batch
passed the first five routes, then failed to expose the test-only harness on
the sixth concurrent-loaded page; separate offline standalone R pass has the
full same scenario/manual proof. The actual standalone F reload test clicked
the existing Golden button while base was already Golden, confirmed persisted
false in localStorage, reloaded and re-entered summit: checkbox unchecked,
scenario/rain both 0, warm-up summary without the preset (before override it
explicitly included “Télégraphe rain preset”). No external service writes.

Visual evidence: natural-saddle rain streaks and wet road at full Marmotte
summit, dry view at the same location with preset off, dry approach 2km before
the standalone summit. The standalone F endpoint picture can look beyond the
pavement since the finite course finishes there; do not infer a road failure
from that test-only end camera. The distant mountain snow remains glaringly
white and some angular/black cut walls, a dark tunnel-like approach and visible
sky seam remain in the existing renderer. No visual terrain/sky change was
made in this weather commit; these need a separate source/geometry/material
review, with actual road-contact proofs before any correction.

Reproduce `node --test tools/simulated-telegraphe-rain.test.mjs` and
`python tools/simulated-telegraphe-rain-browser.py --out <temporary-folder>`;
for actual saved-preference restart use `--route sim-telegraphe-north-forward
--reload-check`. Scenario on/off captures are actual local renders; there is no
new live-forecast or route-selection feature.

Final isolated standalone Télégraphe R rerun after final localized existing
checkbox/reset and packaging: exit 0, actual summit-at-start rain 1, same
visible rain and wet road, fade +500m .844 / +1000m .134 / +2000m 0, actual
Golden-button manual override 0, chosen rain 1, clear 0, same checkbox/warm-up
and grade -1.25519%, wind 1, trainer realism 80%; zero JS/shader errors. The
final 11 focused tests, TypeScript and public build passed again. Thus both
full Marmotte variants F/R and both standalone directions have verified actual
browser behavior, notwithstanding the first concurrent batch's last test-only
harness startup failure. Galibier-only and windkloof were checked by code/pure
scope protection, not additional full browser sessions in this change.
