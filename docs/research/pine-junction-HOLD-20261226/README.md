# Pine Hollow authored world junction — geometry/orientation HOLD (2026-12-26)

Review baseline `b06fa2ffd2af82da615fc7b760755a7961719562` (.28).
Read-only CPU evidence. No route identities, catalogue, pavement, elevation,
trainer, account, or production changed. Pine Hollow is an authored 15km
technical virtual MTB loop, not a reconstruction of a real map. Do not
silently reverse it or invent a new connection.

## Existing loop orientation

Use actual harmonized physical world graph, shared corridor and apron/terrain
layout, clipping and contact sampler (matching prior world pavement audit).
Eight existing non-standalone circuits/directed choices traverse the loop;
evaluate both original and inverse loop leg orientation (16 itineraries).
All exact distance totals preserved; ascent differs negligibly. Bay→MTB
start and MTB end→Hill current joins measure 149.678° and 143.196° through
±4m physical contact chords. Reversing only existing MTB leg in six through
circuits changes them to 14.723° and 17.100° (F/R mirrored), but others remain:

| Circuit | Remaining max joint turn after flipping | Remaining joints >90° |
|---|---:|---:|
| `forest-mountains` | 106.850° | 1 |
| `ultimate` | 92.048° | 1 |
| `scenic-wind-pine-stelvio` F/R | 92.504° | 1 |
| `scenic-stelvio-pine` F/R | 132.218° | 2 |
| `scenic-pine-valley` F/R | 143.196° | 2 |

Pine-Valley both uses the same Hill approach/return; inverse leg orientation
only exchanges the sharp turn between approach and exit. The MTB original
signed slope over ±10m chainage is −24.400% to +14.809%; inverse changes to
−14.809% to +24.400% (forward technical climb). Maximum measured adjacent
slope change 3.435 percentage points per 2m. Through route inverse entry
can have 17.126% local absolute grade. Uphill/downhill rider burden is not
interchangeable due equal total ascent; explicit rider intent and trainer
validation needed. Retain all original IDs and loop direction.

## Bounded actual-pavement geometric alternatives

Extract 1,156 actual local rendered strip/fan triangle proposals at Pine
trailhead from current layout chunk/run sampling and actual seam clippers.
Actual triangular fan central radius 4.7m, base node (3564,528), height30.12m.
Local road owners Bay seven-metre connector, Hill seven-metre connector,
Pine nominal 1.3m trail (variable width; split start/end by ratio). The exact
owned triangle unions within the local 170m extraction are current authored virtual
pavement, not GPS approximated and not an independent hardware/browser test.

Search tangent-constrained cubic existing-route endpoint spans 4–80m in
4m steps with 3–60m handles (3m step), curve evaluated at 145 samples. Physical
length within20% of original approach arc (tolerance up to4m for short spans),
minimum analytic radius3m; test thresholds3/4/6/8/12m. Deny self-crossing or
unsupported center path/bicycle envelope (.45m buffer each side), and foreign
branch overlap outside the existing apron. This approach deliberately does
not place a new route across terrain. If no geometric fit, no grade/contact
claim should be made for unsupported terrain.

| Current junction | Simple proposals radius≥3 | Simple radius≥8 | Fully owned center fits radius≥3 | .45m envelope fits | Best unsupported area radius≥8 |
|---|---:|---:|---:|---:|---:|
| Bay→MTB start | 25,158 | 5,973 | 0 | 0 | 7.933m² |
| MTB end→Hill | 27,353 | 3,909 | 1 | 0 | 6.866m² |

Best near-fit at radius≥3 misses .446m²/.682m² of existing support even though
foreign overlap zero; no proposed curve carries the complete bicycle envelope.
Radius≥8 best candidates of radius8.224/8.053m shorten the local approach by
16.635m/14.056m; their existing-support center coverage is only84.14%/89.66%.
No terrain outside existing supported pavement was accepted. This bounded
discrete cubic experiment is not a mathematical impossibility proof.

**HOLD.** Do not substitute reverse orientation, smooth only the camera or
tracing, or introduce unsupported pavement. A future authored, bounded apron
extension/connection geometry would need actual terrain height and support
triangles, independent lane/crossing checks, smooth vertical fit/grade,
revision IDs if materially changing course identity, actual normal-frame F/R
movement and separate low-speed/braking/real-trainer validation. Other route
junctions still need separate repair. Pine-Valley left unchanged.

Local non-user-data QA evidence (not runtime assets):
`vride-pine-orientation28-audit.mjs/.json`,
`vride-pine-junction-dense28.mjs/.json`,
`vride-pine-turnfit28-audit.py/.json`. Only compact results kept here.

## Follow-up: bounded authored apron proposal (conditional CPU, HOLD)

Since Pine is fictional, a small new trail apron was screened as a potential
repair rather than merely reversing its steep technical loop. Reused the exact
prior 1,156 pavement triangles, road owner polygons, endpoint tangents and
existing physical approach height profiles. Recomputed all curve arc lengths
with vector norm per consecutive XY displacement (not norm across candidates).
A 1.7m riding ribbon, min radius 6m, zero foreign pavement overlap outside the
existing apron, added area <=50m², and all unsupported points <=20m from node
were required. Strict physical length change <=3% or 1.5m: of 4,768 Bay→MTB
and 3,946 MTB→Hill simple, foreign-clear candidates, **zero** passed local apron
limits. Do not treat this bounded discrete search as an impossibility proof.

A separate relaxed diagnostic (length difference <=20% or 20m) yielded
9,996 / 8,479 simple candidates, 9,899 / 8,454 foreign-clear, and only 26 / 181
small-apron fits. Conditional vertical profile screening of all 26 entry
proposals found no acceptable entry; the least steep still reaches 7.855%
(8m grade), adjacent 2m grade step 1.513pp, versus entry guards 6% and 1pp.
It shortens the approach by 13.391m, radius6.313m, added8.414m² within13.038m,
with 3.75m unsupported centre path. The exit has 50 conditional profile fits;
best envelope radius6.001m, length change −11.449m, added7.786m² within15.010m,
max8m grade5.519%, adjacent step1.095pp and same3.75m unsupported centre.
These are interpolated missing surface profiles, **not measured or actual
mesh-ground contact**. No complete pair passes the strict fit, and no new
pavement has been added. Exact runtime terrain includes iterative roadbed and
route-dependent placement, so naive height approximation cannot certify new
support. A future alternative must use an exact physical ground/mesh, shared
continuous road surface, consistent route identity/metrics, and actual normal
movement F/R. Preserve all originals and hold the authored apron.

Compact local QA artifacts: `vride-pine-fictional-apron28-pilot.py/.json`,
`vride-pine-fictional-apron28-relaxed-pilot.py/.json`,
`vride-pine-fictional-apron28-grade-detail.py/.json` (corrected norm, not prior
provisional output). No raw user or source data added to repository.