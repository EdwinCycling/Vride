# Darrowby market frontage walking pilot (.19, CPU only)

Base `760c5bd5`; initial source audit `4e3daf81`, optional Astra gait `6cfcd073`.
The prior 4.031m side-lane path passed broad body/ground clearance but FAILS actual
foot sole relief at 0.20s. Of 18 alternative broad source paths, none passes the
entire more stringent sole test unmodified. Alternative 0 is flat until 3.22s;
shortening the existing walk by 0.40m ends safely before the problematic edge.
We do NOT weaken the 25mm relief guard or pretend a road crossing; main rider road
crossing remains HOLD. This is a short movement across paved market frontage.

Exact current source path: physical `herriot-dales-road` station271, XZ start
(-15254.928040386998,-13112.669808870254), end
(-15258.455476907802,-13111.816684208217). Length3.6291362743m, continuous paved
pad influence 1, no panel needed. Body 1.3m enclosure; centre min road clearance
3.746981m, conservative body clearance3.096981m. Grade0%, crossfall2.308%.
Both source lattice phases65.217m/125m verify the whole body/old reservations and
40/60m sight in both route directions. Existing exact flat paving reservation
exception only, not buildings, trees, road or other owners. No new terrain/graph.

Actual central visitor variant1, opt-in articulated near and far, 162 time
samples at 50Hz each phase and LOD =648 actor poses, 18 sole points each. Worst
sole relief0.108915mm (25mm rejection unchanged); max computed ankle target
residual below1e-9m. The earlier approximately flat gait fixture is now a true
source support sample. This still does not prove native runtime contact.

`rare-pedestrian-pilot.mjs` is an inactive, local-only QA contract. It requires
explicit QA, exact Swaledale forward/reverse course record keys and one physical
source occurrence, session solo/free-ride/pacers/peloton/live/TT/race absent,
first lap, clear and hidden staged actor, no other encounter. Exact route anchor
271m forward and route distance minus271m reverse. Walk speed1.25m/s with
.3s linear accel and decel; integrate motion over ~3.203309s, add 2s buffer and
2m/s² acceleration forecast before reaching the site. Start 2..6m/s near 60m
only if this measured timing passes. No teleport, mode or trainer changes.

Native integration must independently verify actual combined placement/owner
index and terrain/foot ray provider at every sample, include actual whole body,
current and previous camera and whether actor can stage invisibly (near 60m is
already visible at source, so preload farther before crossing). A loaded actor
rests before/after the walk on the two safe paved end points; if timing becomes
unsafe before start it rests rather than crossing. Do not delete when visible;
when paused freeze phase/root consistently and resume continuously. A moving actor
cannot enter the rider lane no matter how user accelerates. If pending source,
visibility, active pace, actual foot ray or reservation proof fails, skip it.
Do not activate ordinary route dispatch until independent native F/R near/far
and start/abort/retire/graphics-switch proof. Existing bird and collie stay separate.

CPU verification:
- `node tools/herriot-pedestrian-paved-source-audit.mjs --targeted --verify --gait` exit0
- `node --test tools/herriot-pedestrian-pilot.test.mjs tools/herriot-resident-gait.test.mjs` 7/7

No ride.html/coordinator, main, version, GPU, terrain, or actual route changes.


## .21 native gate first attempt and strict opacity follow-up
D85 forward actual route/record key booted, no errors or context loss. All ten
approach stations11–191m (range259–79m) contain the stage point in the actual
cockpit frustum. No actor spawned, native HOLD. The separate QA-only follow-up
requires the entire 1.3m ×1.9m actor enclosure (eight corners plus centre) to
be occluded by an actual terrain cross-section or already-mounted fully opaque
scene meshes on both current and previous views; planned/transparent/not yet
mounted objects cannot hide a spawn. If no such view exists, hold rather than
stage visibly. No camera movement, fade or new geometry to hide the actor.
