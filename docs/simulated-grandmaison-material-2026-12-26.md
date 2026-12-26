# Grand-Maison reservoir material refinement (2026-12-26)

Separate, visual-only follow-up to the verified source-based reservoir geometry
commit `02ea6415cc81b9561b96e52669b56ddcc6660c72`. No alteration to source XY,
terrain, route, contact, water surface level, lake footprint, scenery mask,
world graph, physical riding or shared coastal shader.

## Reference-first design

Actual `.15` normal compositor geometry proof showed a visible reservoir, but
shared sea/creek Fresnel reflected so much bright sky at grazing angle that the
surface was pale gray-blue rather than clearly recognizable alpine water. The
old actual d75 same-camera dry/water difference region had median RGB [145,146,159] F and [136,141,154] R (side-only changed pixels, not formal reflection measurements). The reviewed official 2 m IGN ORTHO EXPRESS2024 reference of Grand-Maison (see
source URLs and SHA in `simulated-grandmaison-water-2026-12-26.md`) has dark
blue-green water. A read-only analytical sample of 4,159 interior pixels on the
mapped water polygon at least 100 m from shore (image stride 8) measured RGB
median [29,48,57], 10th percentile [24,43,52], 90th [40,55,62]. This is aerial
reference character, **not** a measured cockpit color target: camera angle,
weather, sky reflection, light, fog and tone mapping differ. No aerial raster
or photo pixels are redistributed or applied as texture.

The local lake material keeps the shared water shader's uniforms, fog and
vertex stage (zero `aOcean`, no displacement or surf). It adapts *only* its own
fragment shader: restrained deep blue-green base, green-blue shallows and less
unobstructed bright-sky contribution to represent an enclosed mountain valley.
This is authored approximate shading, not a measured reflection map or
bathymetry. Soft, stable world-coordinate variation replaces rapidly drifting
short-scale color modulation; derivative antialias filtering reduces detail
where subpixel. Normal ripples retain very slow incidental visual motion;
no geometry movement, invented waves, animated shore or forced sun glints.

The shared coastal shader is not edited. Exact known fragment anchors must all
exist before applying local replacements. If an updated shared engine differs,
all local overrides are skipped rather than partially modifying an unknown
shader. A unique material program cache key prevents wrong material reuse.

## Serial integration

Cherry-pick only this material follow-up after the geometry commit/runtime mount.
The existing `patchWater` integration callback remains unchanged. The actual
`assets/simulated-grandmaison-water.mjs` loader query and SW precache entry need
one synchronized bump (root coordinates). No source packet changes or additional
runtime module. No product `ride.html`, `sw.js` or `version.js` edits in isolated
candidate. Existing route and other water materials are untouched.

## Verification

Focused shader tests use the actual shared `patchCoastalWater` implementation:
all replacements applied, original vertex shader and uniforms exact unchanged,
independent shared coastal instance unchanged, and drifted shader fails closed.
The existing geometry tests still pass. Offline actual browser A/B harness mounts
one lake, swaps material compile callbacks only in the same scene, captures the
same camera through the ordinary compositor, fingerprints the same geometry
position buffer, checks zero ocean flags, levels and dry road. It also collects
12 consecutive standard moving-camera frames (scripted 1.25m station advances,
not a trainer ride) with a tracked fixed world point to inspect flicker.
Final actual results recorded separately after GPU slot.

### Motion diagnosis, preserved failed runs

The first F material run captured 12 frames but its single 7×7 median sample
jumped by 112 RGB at frame4; the original assertion fired before persisting
its tracked world coordinates. Original PNGs and failure note are preserved
in `vride-grandmaison-material-proof-20261226`. Do not count as a successful run.

R2 keeps exact same camera/material A/B and preselects several spatially spaced
world points before motion. It raycasts all real visible scene foreground
(terrain, road, cut walls, props; excludes background sky and tested lake).
F top-ranked track reproduced the frame4 transition: actual foreground blocked
it from frames4–11; prior visible-pair delta max2. Seven other preselected
points stayed visible through all 12 and passed max15 (six max≤2). Original
point coordinates are unavailable, so do not claim exact reidentification.
R two of three continuous center-ray tracks had max1, but third had max30;
R2 therefore **fails** the defined max18 neighborhood threshold.

The full R2 JSON and all PNGs are preserved in
`vride-grandmaison-material-proof-r2-20261226`. The 12 annotated R track1 crops
`reverse-track1-crops.jpg` directly show its *7×7 sampled neighborhood*
straddling green slope, dark foreground embankment and a thin blue water strip,
while the geometric center point hits water. The shoreline moves through the
pixel neighborhood; a median colored by multiple surfaces is not a valid
water shader flicker measurement. Independent visual reviewer confirmed this
physical edge crossing and stable adjacent water, while noting persistent
stair-step shoreline anti-aliasing/cut quality limitations. No relaxation of
RGB threshold and no post-hoc filtering by RGB outcome.

R3 keeps the original deterministic sampled triangle points first and adds a
fixed half-stride candidate grid before motion, independent of RGB. The same
geometry ranking and spatial spread selects up to eight world points. For a
7×7 median RGB measurement, its center and four conservative screen-ray corner
samples ±4 pixels must all hit real lake before actual visible foreground.
Track eligibility is geometry-only; all occluded/mixed neighborhoods and RGB
metrics remain in the output, including failed assertions. At least two
continuously fully-water-covered tracked neighborhoods must have max adjacent
RGB <18 across all 12 ordinary moving-camera output frames.

### Final R3 actual F/R standard compositor: PASS

Local evidence `vride-grandmaison-material-proof-r3-20261226` includes four
same-camera A/B PNGs, 24 actual adjacent normal-render motion PNGs (12 each
Glandon F/R) and complete projection, geometry, neighborhood and RGB JSON.
Process exit0. No user account, trainer, external network or ride history writes.

- Identical material-A/B position buffer fingerprints in each direction:
  18,054 vertices, 32-bit test hash 3590496424, one unchanged UUID per scene,
  min/max y both 1688.0450439453125, zero nonzero `aOcean` attributes. No change
  in water footprint or physical route. 108/108 road contact rays (27 each
  frame) no missing, burial or water; maximum contact delta 2.274e-13m.
- 768/768 water surface **and** underlying mesh rays (192 per each of four
  static frames), retained visual water-to-floor gap 26.55–45.04mm, water
  elevation max error .044mm. No JS or shader errors.
- Fully water-covered same-camera RGB neighborhood median: F eight strict
  samples `[151,151,162.5]` shared → `[92.5,102.5,115]` reservoir; R two strict
  samples `[137,142.5,155.5]` → `[77,91.5,107.5]`. All terrain-center-visible
  samples also darkened (15 F, 5 R); strict pixel coverage is the relevant
  measurement, not mixed shore/foreground.
- F eight original preselected tracks (same exact points from R2), five fully
  water-covered continuously through all 12 positions, all max adjacent RGB1.
  Three geometric exclusions logged (actual foreground and mixed-neighborhood
  corners). R three original tracks plus two deterministic additional source
  centroid points; two fully water-covered continuously 12/12, both max1;
  all other tracks recorded geometric corner failure. Previous high RGB delta
  tracks are confirmed mixed screen neighborhoods, not qualifying water patches.
  Motion spans 13.75m staged route progression at normal renderer, not a rider's
  performance test. This is a bounded visual stability test, not exhaustive
  proof of every camera angle, lighting state, weather or material edge token.
- Independent visual reviewer: darker slate depth genuinely improves the former
  milky artificial sheet, closer to blue-green reference; still a featureless
  matte wedge with hard shore seams, little visible grazing specular detail,
  dominant barren/faceted terrain, repetitive central road crack and flat cut
  banks. Independent reviewer confirmed R2 contaminated pixel neighborhood
  crosses physical shore/foreground, adjacent water appears stable. This is
  **limited material improvement**, no claim of photoreal or whole route 9/10.

Only reservoir fragment tuning changed. Existing source geometry, cut/terrain
and shared coastal shader file untouched. Integrate serially with one synchronized
module cache/version release and verify actual route in current combined build.

## Serial review integration .23

Exact isolated material `bbe6878e4a285f64de979537f84e333b5d27ae83` on
`a10da515d786753eb253758815a57081e9e88205` (.22 combined review). Only the
reservoir material module and versioned import/cache change runtime. Geometry
source, France data, terrain, route, shared coastal shader, Codex weather /
render guard / sources and all other source mounts remain unchanged. Version
1.20261226.23/cache344, module v2. TypeScript, 20/20 targeted material/geometry/
weather/fog and 5/5 guarded build checks pass; built module SHA-256
`44c08c8718257640ae9d0e7a0f3cc304ebf4316d90f81af0d081f73a67c12a7a` exactly
matches source. QA now instruments the existing actual production mount and
normal `.22` `rideRenderGuard.render` path, not a duplicate mount.

Actual integrated R3 strict A/B and 12 movement frames per direction exit 0:
position buffer 18,054 vertices/hash3590496424 and exact same UUID within each
pair, unchanged stationary y and zero nonzero ocean attribute; 108/108 road
rays and 768/768 lake+underlying mesh rays pass, zero burial/missing/water on
road, gap 26.55–45.04mm, max elevation error 0.044mm. Strict median RGB F
[151,150.5,162.5] to [93,102.5,115] (8 samples), R [137.5,142.5,156]
to [77.5,92,108] (2 samples). Five forward and two reverse qualifying continuous
water-patch tracks each have maximum adjacent RGB delta 1 over all 12 positions.
No JS or shader errors. Exact evidence local
`vride-grandmaison-material23-smoke-20261226`, four A/B and 24 motion PNGs,
two JSON proof files. The darker blue-gray lake is visibly better than its
milky prior surface; coarse hard-edged shoreline, barren/faceted mountains and
road texture still need more work. This is a material improvement, not a whole
route acceptance or physical trainer test.
