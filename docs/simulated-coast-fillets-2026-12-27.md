# Coast tangent-fillet road geometry, 27 Dec 2026

Baseline skyline `dc5da70` on original `.43` 06929bb. This is separate from the
HOLD dune appearance and future actual boulevard material. The old coast SIM
runtime used raw quantized ~8m control rows as the actual pavement (no spline).
F had 67 turns >30 degrees (max 128.94), R 62 (max 136.95). F visible zigzag
at station 20,289/20,304m came from 33.7/21 degree adjacent raw corners. The
existing exact-anchor bounded Hermite helper is not safe here: with 0.6m offset
its minimum radius fell to 0.55–0.60 m and it expanded ~5,200 rows to ~24,400.
Broad smoothing shortened measured horizontal line by hundreds of metres.

## Bounded tangent fillets

Round only local corners with tangent circular arcs of radius >=6.5m, using at
most 44% of either adjacent chord, step <=1.5m and original station knot exactly
retained at each curved corner. Ground guard excludes bridge/tunnel/high-gap
areas; local sampling checks nonadjacent route clearance. Exact triangular
pavement (7.0m) and shoulder (8.1m) envelope checks remove affected fillets if
any changed strip overlaps or flips. Lane-contact triangle coverage checks all
changed spans, 5 subspan positions x 3 lane positions; reject any missing sample.
All six coast variants CPU verified, no introduced overlap/flip/contact failure;
one additional Noordwijk-Scheveningen arc excluded on contact. Raw route and
terrain bytes retained. F 395 accepted (44 of 67 sharp), R 379 (35 of 62 sharp),
F target 20,289 radius11.4m /20,304 radius18.8m; R target20,779 radius8.38m.
Max station-aligned displacement .821m F/.812m R. Min accepted radii6.593/6.836m.
Physical **rendered horizontal** lengths shortened 25.378/22.541m (~0.06%);
reported route lengths/grade/chainage/ascent and original horizontal profile
remain unchanged. Separate render-row map delegates original profile/grade.
Piecewise-linear profile exact between render knots, error <2e-13m in CPU checks.
Original start/end untouched. Every changed tangent, camera/pacer position,
pavement and support/cut/shoulder use one P geometry. Existing original source
3 pavement/6 shoulder overlap intersections F and R remain exactly unchanged;
severe 128/137-degree reversals require local route revision, not this fillet.

## Fix discovered in actual browser

First F render had 234/234 road rays, profile/grade exact, but actual player
center sample could drift 0.149m relative to the pose center on rotating
cross-sections. The old triangle diagonal barycentric lane interpolation caused
that, not an actual gap. Coast contact now starts at the same `at(s)` control
XY+requested lane and resolves its actual triangle Y with `heightAt`; original
physical contact fallback remains for unresolved spots. No geometry/profile
change from this fix.

Actual Chrome F2/R2 graphics75/noon, 5 consecutive normal rider-camera frames
around each corner (F 20,266/282/289/296/309m, R 20,756.54/772.54/779.54/
786.54/799.54m); source city52 retained in both, existing harbour water retained,
no bridge/tunnel rows and no page/GL errors. Each 234 actual pavement-ray probes
(motion window & representative arcs), zero missing, max triangle contact error
1.78e-15m, pose/player center drift exactly 0m, max source profile error
3.91e-14m, grade error0, inverse station <=3.64e-12m. Exit0 both. Reported F/R
41,930.03m/111.1m and 41,789.70m/107.8m unchanged. Actual visual inspection F
previous skyline at 20,266.42m and new at20,266m shows conspicuous reduction in
angular road zigzag; R new sequence shows smooth tangent corner without visible
pavement gaps. Not a complete coast quality-9 certification. Procedural generic
landscape placement currently seeds on render rows, so densification changes some
representative trees/houses; source exact assets remain unchanged. Preserve old
ctrl seed in distinct follow-up, not part of this geometry proof.

Focused CPU: `node --test tools/simulated-coast-fillets.test.mjs` (six variants,
contact, exact station mappings, source grade, unchanged bytes/metrics, old
intersections not worsened). Actual browser `python tools/simulated-coast-fillets-browser.py --out <directory> --route <full-direction-id>`.

Separate scenery stability follow-up (no additional GPU): representative generic
landscape sampling uses original `ctrl` rows for coast fillet routes, preserving
old deterministic row seed and placements except where the new actual road/cut
or previously accepted source assets legitimately exclude them. `nearest`,
`ground` and `clearance` still use the current actual rendered terrain/road
index; all source-local city/harbour/dune assets and cut geometry unchanged.
This is one code-line placement input change after F2/R2 geometry verification;
JS syntax checked, no repeat broad browser run claimed.
