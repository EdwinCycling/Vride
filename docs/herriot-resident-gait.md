# Opt-in 1940 resident walking rig (inactive)

Central existing resident library and wardrobe. Six existing role IDs, four
wardrobe variants, both LODs; the default static model/scene/manifest remain
unchanged. An explicit articulated instance reuses original clothing and head
geometry, splits the existing straight legs into hip/thigh/knee/shin/ankle and
period shoe meshes. Far still uses the original simplified garments/arm shapes,
but separates moving joints only for this rare instance. Knee cover avoids the
visible disconnected rod ends during flexion. No new external object or package.

```js
import {residentGait} from './assets/landscape-objects/herriot/resident-gait.mjs';
const actor=await kit.make('visitor',{variant:1,articulated:true,lod:'near',seed:id});
let phase=0;
// External world/path owner controls position and heading and native contact.
// call after kit.follow(), not before.
phase+=deltaDistance/residentGait(speedMps,false).stride;
actor.userData.update(elapsed,walkedMetres,'walk',{
  speed:speedMps,phase,footY:{L:leftLocalGroundY,R:rightLocalGroundY}
});
```

Stance cancels external forward movement on a straight path at steady pace.
Swing lifts smoothly, joint IK follows measured local surface height, rigid
shoe remains horizontal in local tangent plane. Opposite arm swing and slight
torso bob/head movement. Root never moves on its own. Modes start / walk / settle
use same continuous options; ramp speed to/from zero (not abrupt mode jump) and
keep a single distance-phase clock through LOD. Quiet rest restores passive
behavior. Foot offsets must be native measured in the actor's tangent plane,
not world elevations. The runtime must reject invalid/unreachable foot contact;
this gait does not make discontinuous ground safe. Rapid acceleration and turns
remain approximate (no explicit absolute world-space foot lock); at very low
speed the gait amplitude fades smoothly. No jump/curb bypass or main-road crossing.

Source candidate from Eddy's branch 4e3daf81:
`yorkshire.1940.visitor` variant 1, Darrowby Market side-lane at source station
271, 4.0312177883m endpoint distance, 1.25m/s. Validated that same visitor at
the exact pace/length with ±0.003m local offsets (conservative local crossfall
proxy) over 203 gait samples; each ankle meets target within 4mm and swept asset
bounds stay within reserved 1.3m enclosure. All 24 wardrobe instances at both LODs,
four speeds/50 gait phases, two feet, ±1.8cm local offsets; equal near/far pose,
outer root unchanged, rest within original manifest. All existing static
wardrobes/animated birds regression tests pass. Maximum optional cost 3760 tris,
12 draws near; 796 tris, 10 draws far. Only the rare walker uses that cost.

Male trouser variants support <=1.8m/s; the skirted women have intentionally
shorter steps and pace capped at <=0.7m/s to avoid knee/skirt clipping. **Do not
use skirted models at the 1.25m/s source path**. Female wardrobe visual fit still
needs further native review. Vet's bag-side arm has restrained swing. Current
character style is unchanged, and the walk is still stylized rather than mocap.
CPU diagnostic uses actual near meshes/colors in four phases (visitor and
skirted resident), no native textures/shadows or GPU:
`python tools/render-herriot-resident-gait-cpu.py FILE.jpg`.
Cost report: `node tools/herriot-resident-gait-cost.mjs`.

Remain HOLD production until Luna's native continuous staging, foot-contact,
visibility/clearance/path and retirement checks on the actual side-lane pass.
Solo ordinary mode only; not peloton, TT, live/group. Main rider road is explicitly
HOLD: no paved cross-road continuity; do not extend the approved side-lane path
onto it. No default walk activation or production changes in this branch.
