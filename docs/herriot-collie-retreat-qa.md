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

## Native .18 actual solo / peloton revalidation (QA GO)

Exact actual candidate `e23e9e2ef79ef1435624e54732dfe46903ada90e` based on
.18 `9232fca2`; runtime code same `f9d86989`, runner-only correction applies
existing explicit local testtrainer solo/pacer-disabled settings and 1360×900
viewport. Initial uncorrected harness loaded the real placement scene with
220 owners, no ride exception, but no runtime initialized; correct fail-closed
behavior. The corrected test did not relax mode, ground or owner guards.

Actual NVIDIA Quadro T1000 Max-Q D3D11 renderer, canvas 1289×853, not lost.
Actual stage hidden outside the camera frustum, existing actual terrain and
fresh near placement/owner/road/visibility verification. Same collie model
UUID `efd8e6ba-9f10-4365-952e-6b32d46e891d` from hidden start through visible
near approach, startle and retreat. Real 24 km/h ordinary local testtrainer
after the authorized idle-only checkpoint (full 3.106 km approach was NOT
continuously ridden); no movement seek during active event. Full 8.000 m
same-side off-road retreat completed at actual source refuge
x -14634.764435477384, y 215.75324665786698, z -15540.103108095409.
Natural settle/rest, one spent; final was retired only outside actual camera
frustum, no model mounted, no error. Actual rider progress 3110.382776 m.
48 native stance samples max toe-contact error 0.000000518 m, min swing
positive 0.000001654 m. 187 real frames in 6582.3 ms, mean35.041ms, p50
33.3ms, p95 50.1ms. Native fixture locally planar under paws, no random IK
offsets invented. Four actual screenshots idle/startle/trot/retreat; real
small black/white collie clearly visible on the right field/road verge,
not on the road. Trot screenshot best; retreat naturally exits frame right.
Inspected screenshots show no obvious floating or clipping. Sampling is
not a claim of exhaustive per-frame visual review.

Local evidence `vride-herriot-collie-D85-solo18-20261231` (`collie-reverse.json`,
`collie-idle.jpg`, `collie-startle.jpg`, `collie-trot.jpg`, `collie-retreat.jpg`).
Separate actual native D85 group test observed `peloton:true`, `runtime:false`,
`mounts:0`, hardware context not lost, exit0. Local evidence
`vride-herriot-collie-D85-group18-20261231/collie-group.json`.
Both corrected native commands succeeded. QA GO for this exact source/route,
not a production activation. No native full approach/repeat laps/mode switch
claimed; scope and retirement lifecycle CPU-tested. Normal pilot needs
current-main rebase and native verification before root publication.