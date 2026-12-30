# Coastal legacy shoulder: mapped dune-only suppression

Source baseline: `e5dd0df8` (1.20261230.08). Candidate: `c21dfe77`.

## Witness and ownership

On Hoek van Holland–Noordwijk at station 9,156 m, actual normal rider camera rays hit the obsolete standalone shoulder overlay ahead of the restored AHN terrain (five dark wedge points). This overlay is decorative and does not own road contact. The exact emitted gravel shoulder remains unchanged. The source classification is dune class 2 on the left wedge and paved class 9 on the right, with adjacent dune cells.

The candidate suppresses the obsolete visual ribbon only on the correct side and original indexed row when the real shoulder quad was emitted, both bridge rows are clear and all three outer-edge source samples (both ends + midpoint) are sand/open dune/closed dune. Unknown, paved, built, water and other mapped classes are retained, as are existing narrow-width omissions. No route center, station, grade, road mesh, shoulder mesh, terrain, material, other route or graphics-quality setting was altered.

## Native evidence

On the exact built candidate, the normal hardware WebGL composer rendered A/B at 9.156, 13.500, 17.080 and 41.699 km forward, and four source-matched reverse stations (RD matching error 0.034–0.190m). The test trainer and deterministic stationary station seeks were test-only; the existing renderer and native road/terrain were not mocked. Across eight positions, all 72 pavement rays and 48 solid side rays were identical before/after; no page or GL error. 39 RAF gaps per mode per station, median 16.6–16.8ms. p95 ranged 17.5–22.8ms; no claim of general performance improvement. F masks 69/68 spans, R 68/63 spans (left/right). In the decisive F frame, the three dark left wedge rays now reach the actual terrain. Roughly 6,643 pixels in the scene strip changed >10 RGB units. The right wedge remains intentionally retained because the source class is paved. The two other forward controls and actual reverse source-matched frames remain visually stable. This is a demonstrated, bounded improvement, not a claim that every coastal verge is corrected.

Focused tests: 7/7 (including all six coastal source classifications; actual emitted shoulder ownership vs skipped span guard, malformed geometry and mixed class protection). TypeScript and allowlisted Netlify build passed, with all five built-in verification tests green.

Native evidence directories on the builder workspace: `coast-shoulder-native-F-3048` and `coast-shoulder-native-R-3048`, each containing proof.json and before/after captures. Production release remains the integration owner's responsibility. No claim of release/version or physical trainer validation from these stationary native checks.
