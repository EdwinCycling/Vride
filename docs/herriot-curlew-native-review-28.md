# Curlew native proof and universal retirement review (.26 → .28)

## Positive native evidence (exact .26 `d0ef3ca9`, D85, normal solo test trainer)
The complete 72-second current QA trajectory succeeded. Source 3,601 actual
samples, min ground6.493870m, actual road5.593227m (5.5m guard), shared owner
clearance4.708964m, padded reserve61.633803m, max physical step0.480767m.
224 complete owner identities before/after unchanged, actual route exact
`herriot-swaledale@herriot-dales-r2-a9f3703f246290f3`. No seek after arm.

Actual rider6m/s, entry station529.2666m at195.4047/195.1686m outside current/
previous frusta, actual closest at t2.0145s (rider613.3536m) horizontal0.801572m,
vertical above eye5.087996m. 218 sampled frames; 217 distinct wing orientations;
measured flight samples speed12.7929–24.1248m/s. 908 visible camera-frustum flight
frames. Actual pause t5.1298 freezes phase/root exactly, then resumes. Full
natural departure at t60 and rider961.4472m, range650.9426/651.0874m and both
frusta outside, actor removed only upon this gate. No errors or context loss.
Native screenshot visibly shows a real small winged silhouette in cockpit sky
above the route; no overlay, no opacity fade. Actual reports retained in local
QA evidence folders `curlew-overflight-native-F85-v26` (proof.json, overflight.jpg).

Native `--peloton` negative on same course and D85: actual race enabled; QA
armed; runtime HOLD 'Ineligible solo mode', survey null, entry null, no actor
mounted before/after, route key unchanged, 224 prior owner identities intact,
no errors or WebGL loss. Local proof `curlew-overflight-native-F85-v26-peloton`.

## Independent universal retirement review: normal feature HOLD
The QA source is NOT approved for normal activation. There are eight existing
real camera modes, and the rider may change camera, speed, lane, and settings.
The .26 positive only proves one 6m/s actual POV. The current QA hold at endpoint
if another camera still sees it would retain a frozen visible bird; that is
not acceptable production behavior. We do not force the camera, lock lane or
speed, change physics, use opacity or invent a retirement outside the source.

`herriot-curlew-camera-exit-audit.mjs` reproduces actual rendered road frame
and existing eight camera formulas using real course topology in .28. At t60,
42/54 source pace/lane/aspect combinations have at least one visible camera.
Even the exact 6m/s desktop centre case has the left-side camera in frustum.
Unaltered straight physical continuation to t200, near authored Herriot bound,
is still within at least one view in39–51/54 cases; D85 cameraFar8070m exceeds
4.3×4.2km authored region. Range alone is no visibility proof. No far-plane hack.

Test low real-terrain-occluded endpoints (not activated): t80 and t90 yielded
0/54 unoccluded fixed-pace/lane/aspect cases. Conservative terrain lower of
three source raster phases, entire 0.6m enclosure behind one section, no center
hit shortcut. More complete station corridor screens (all eight camera views,
three lanes, wide32:9, actual course frame) found high-camera t90 failures at
893–993m, and low t78/t80 failures near4093/4043m.

Actual source trajectory search `herriot-curlew-low-flight-source-audit.mjs`:
quintic C2 descent from t35 to candidate t78–90 keeps actual horizontal 18m/s,
starts with original +1.25m/s climb and zero acceleration discontinuity, ends
with bounded vertical velocity. All late candidates passed actual source terrain
min6.5m, no extra road/tree/owner conflict, pad guard, max step0.5m unchanged.
Examples t78 maximum vertical velocity7.25m/s/acceleration0.59m/s², t80
6.88m/s/0.54m/s², t90 4.28m/s/0.30m/s². But none has universal finite camera
retirement coverage. Earlier candidates (`--early`, begin24/30, end65–78) all
fail real terrain: best begin30/end78 min ground1.92m vs unchanged4.5m, worst
penetrates terrain29.79m. Higher visual descent smoothness cannot replace
physical support; none mounted or proposed as production.

Actual supported reachability source `herriot-curlew-reachability-audit.mjs`:
normal setTarget caps900W, windmax7 Bft×1.32=19.8m/s, mass floor48kg, UI
weight max250 but onchange stores the entered number, no actual max speed cap.
No fixed-speed assumption or forced state. Conservative source-grade envelope
ignores rolling resistance/corner trim; max normal power, constant maximal gust,
allows mass edits, minimum slope over reachable interval, 10m/.2%-point margin.
This is a numerical screening envelope, not exact continuous mathematical proof.
For t78 (90s total), supported mass48–258 solo upper station3709.84m;
unbounded mass solo4001.25m; ignoring negative aerodynamic drag to conservatively
include draft/mode changes4973.58m. t80 (92s) respectively3821.19,4155.35,5185.52m.
Hence late source-safe low endpoints do not certify every feasible user state.
The event cannot promise a safe natural hidden departure for all supported pace/
camera changes, and earlier exits that might fit a smaller corridor fail terrain.

Keep exact proven QA .26 and QA-only rebase .28, no normal activation or broader
route directions. Independent source checks run via the three audit scripts above;
production release would require a new universally occluded physical continuation
plus actual native all-view/pace/abort proof, not another blind source widening.
No new cache/version or SW changes in this branch; local runner blocks service
workers and starts only explicit testTrainer/qaHerriotCurlew on loopback. A later
reviewed normal candidate must use standard version/cache invalidation with
source/import pins, not silently publish QA.

Final subpixel counterexample: `herriot-curlew-subpixel-audit.mjs` uses actual
central articulated curlew near rig, 60 actual wing poses, real source camera
left at t78 endpoint (station4093/lane left unoccluded witness), ultrawide
3840×1080 at1678.827m. Maximum projected world bbox0.407994px, minimum per-pose
max extent0.381548px (>0.25px). Unknown maximum actual viewport/device pixel
ratio. No universal disappearance proof; normal HOLD definitive.
