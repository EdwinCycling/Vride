# Historical collie fleeing gait prototype (inactive)

Existing `yorkshire.1940.collie` asset, period palette, collar, ears, body and tail.
No new model or dependency. Non-encounter collies and flock scenes keep the default
old rig, unchanged manifest, animation and draw budget. The optional articulated
instance has separate elbows/stifles and paw joints, still built by the shared library.

```js
import {collieGait} from './assets/landscape-objects/herriot/collie-gait.mjs';
const actor = await kit.make('collie',{articulated:true,lod:'near',seed:id});
let phase=0;
// Runtime owns path, translation, yaw, and measured ground; call AFTER kit.follow.
phase += deltaDistance / collieGait(speedMps).stride;
actor.userData.update(elapsed, distance, 'gallop', {
  speed: speedMps, phase, lookSide: -1,
  footY: {FL: .01, FR: -.015, HL: .02, HR: 0}
});
```

All optional modes take the same fourth argument. `startle` = 0–0.5s
stationary crouch/head turn/ear tuck, time measured from startle begin. `trot` and
`gallop` blend by pace, not merely the mode string; 2.4–4.4m/s smooth transition,
max supported 5.5m/s. `settle` decelerates toward zero on reserved route, then
`rest` restores passive. Stance toes are solved in the sagittal plane, with pace-
dependent stance/swing fractions and offset limbs, fore/hind opposite joint bend.
Provided phase is necessary for consistent graphics replan/LOD swaps and variable
pace; without it clone-local distance accumulator is used. Do not reset phase while
moving. `footY` is measured ground height relative to the *local tangent plane* at
each foot contact target (order front-left/front-right/hind-left/hind-right). For
nonlevel ground the caller must convert using root orientation, validate slope and
contact; arbitrary offsets are not a permission to cross a terrain lip.

Root never translates or jumps; torso lowers to keep reach knees anatomically
possible, shallow bob and head/tail/ear movement; no false sliding body animation.
At near stop or rapidly changing speed/turn, procedural blended foot trajectories
are not exact world-space locks; slow turns and pace transitions, skip poor paths.
A full galloping spine flex/suspension and paw orientation on irregular ground
remain visual acceptance checks, not claimed solved.

CPU contact proof: 2400 sampled paws per LOD for six speeds 0–5.5m/s, toe targets
within 4mm local-plane tolerance, measured offsets +/-2.1 cm; identical near/far
pose, root unmoved, independent clone, startle turn, settle. 17 draws / 3008
triangles near; 17 draws / 620 triangles far. Legacy birds and wardrobe tests pass.
New model resting extent near [-.151,0,-.692]..[.151,.761,.585] m. Existing
clearance remains valid for normal stance; reserve swept toe reach and heading
for actual dynamic path. Never activate in peloton, TT, live/group. Native
continuous offroad clearance from source planner is still required. Initially-
on-road sites HOLD for terrain lips; do not lower or weaken that gate.

No runtime integration, no main publication and no GPU/browser proof in this
branch. Test locomotion along actual approved offroad path before use.
