# Upper Dale solo collie retreat: separate local QA candidate

Current integration base `9232fca2` (.18), separate collie feature worktree.
The shared library prototype is Astra `ab1d9259` (opt-in articulated paws,
legacy static collies unchanged), measured source candidates Askbaro
`781f38db` and `3ccb0cf4`. The .17 pasture boundaries are also included in
the updated physical source survey. No production flag or normal mount.

Bound exactly to High Dales reverse `herriot-high-dales-reverse` record key
`herriot-high-dales-reverse@herriot-dales-r2-485ae6673f934f6b`, length
28837.287371616414 m; this itinerary traverses `herriot-upper-dale` forward.
Physical source station 1020 m, route progress 3105.5841095524393 m, side +1.
Source route sample at starting 2 m: 1678.8 m from the dog, predicted
relative direction 64.09 degrees. Only 2600–3610 m within 500 m on complete
route. This is a source diagnostic, not native actual camera acceptance.
Market forward and Upper Dale reverse remain future source candidates;
road-to-verge escape and human road crossing are still HOLD, not enabled.

`node tools/herriot-solo-encounter-source-audit.mjs --retreat-ik` remeasures
8.000 m path, full 2.5 × 2.5 m body envelope swept <=.18 m longitudinal,
<=.5 m lateral/forward subgrid, current sources including accepted pasture
owners, existing road support meshes. Two actual authored CPU fixture grid
phases 65.217 m and 125 m: worst grade 2.2914%, worst crossfall 2.9940%,
minimum swept road-body clearance 3.447744 m. Both complete 421 × .02 s
frames with 1214 stance/idle paw checks each, max stance contact error
0.000001428 m, min swing positive. Local actual fixture triangles are planar
at the paw footprint, so computed nonplanar offsets happen to be zero;
separate CPU unit test with curved ground checks measured nonzero offsets.
Do not confuse fixture with native terrain, vegetation or safety proof.

Actual movement: stationary .5 s startle, smooth ramp to 1.8 m/s trot,
smooth settle at exactly 8 m farther into same field, stable distance phase.
Root orientation uses measured tangent-plane pitch/roll; each paw ground
offset solved iteratively before moving the actor, no fake elevation and no
trainer or steering commands. Actual scene adapter tests all physical owners,
wall multi-segment reservations, private access ribbons, water, pad protection,
legacy scene meshes, and real road/terrain occlusion. Revalidate same path at
100–36 m before trigger (35 m lead). Hidden actual startup required, same
actor through near approach, no pop, natural rest until verified outside
actual full camera frustum. No activation group, live, TT, races, pacers, or
unknown mode; pause freezes existing state; optional QA-only idle checkpoint
cannot move an active actor. Repeated laps no repeat. All static owners remain.

Native local QA command (GPU slot only, actual NVIDIA renderer required):

```powershell
$env:HERRIOT_COLLIE_QA='1'
$env:HERRIOT_NATIVE_GPU='1'
$env:HERRIOT_DETAIL='85'
$env:HERRIOT_DIRECTION='reverse'
$env:HERRIOT_SKIP_CHOOSER='1'
$env:HERRIOT_EVIDENCE='<local evidence directory>'
node tools/herriot-native-check.mjs
```

Separate group guard: set `HERRIOT_COLLIE_GROUP=1`, distinct evidence path.
Must verify actual hidden stage, same model, near fresh owner/ground contacts,
ordinary 24 km/h motion after one idle seek, visible real startle/trot frames,
actual stance/swing ground clearance, full 8 m retreat then actual invisible
retirement, no errors. Actual near scene may reject; preserve HOLD if so.
Unit lifecycle and source CPU proof are not native route/camera proof.
No production enablement, no publishing, no version/cache changes here.
