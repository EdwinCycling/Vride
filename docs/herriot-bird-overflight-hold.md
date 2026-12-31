# Source pilot: Dales flypast (CPU-only, inactive)

Source baseline: 1.20261231.14 / 22dfe01e.
Run `node tools/herriot-bird-overflight-audit.mjs` (about 12 seconds).
One candidate, forward **herriot-dales-road**, station 601.999767 m:
world anchor (-15585.435401, -13072.650435), tangent (-.99921635,-.03958129).
World Y anchor 257.504588. A true shaped relief/source geometry check, not a fictional
flat test field. The initial Swaledale alternative was rejected because it crossed
existing oak-1030 and missed a speedy rider by 4.5 m. The first straight Dales entry
also failed the pad exclusion gate; lateral sweep/high entry resolves that.

Use existing `kit.make('curlew',{articulated:true,lod:'near',seed:encounterId})`.
Use the already airborne flight pose; wing clock starts at t+12 (continuous).
For t=-12..22 seconds, smooth(v)=clamped cubic smoothstep:

- along=-25+18*t
- lateral=2.1*(1-smooth(t/2.5))+.7+65*smooth((t-4)/8)-95*smooth(-t/9)
- x=anchorX+tx*along-tz*lateral; z=anchorZ+tz*along+tx*lateral
- y=257.504588+9*smooth(-t/7)+max(0,t-3)*1.25

The last vertical-rate hinge should be smoothed over a brief interval **and
re-audited** during integration, without introducing a downward dip. Yaw/pitch
follow path tangent (finite difference); mild bank from curvature, not abrupt
movement toward cyclist. This is a flypast, not a pursuit. Longitudinal 18m/s,
max combined lateral speed approximately 24m/s in the entry; curlew in a direct
flight is preferable to a soaring/hovering songbird. Initial elevated entry
descends gradually from field-side behind, momentarily passes above rider and
climbs away into another field. The bird should never remain fixed above road.

CPU measurements (341 samples at 0.1 seconds, actual route and terrain, maximum of
shaped and 58m/125m lattice samples, all 963 generated tall vegetation candidates,
221 existing placement owner objects, conservative cylinder/owner extents):
- Terrain minimum 5.449 m under centre; road minimum 5.455 m; no other road hit.
- Closest tree vertical clearance when within crown+margin 3.441 m.
- Closest authored owner vertical clearance 4.865 m (wall-620).
- Closest pad edge conservative clearance 61.638 m.
- Rider speeds 4/6/9 m/s: nearest pass 1.9/2.1/2.7 s, horizontal 0.96/1.15/0.18m,
  eye vertical clearance 4.70/4.55/3.98m (road sample eye height 1.6m).
- Not proof of full native scene, road supports, dynamically inserted scenery or actual frustum.

**Runtime safety/visual gate**: solo ordinary ride ONLY (never peloton, TT, live/group).
Forward physical edge, actual upcoming route remains on it. Preload model well
ahead, estimate start rider station = 602 - 12*riderSpeed and begin only if rider
speed 4–9m/s and entry position outside previous/current camera visibility; start
actor at t=-12, not at t=0. If estimated intercept no longer suitable before entry,
skip encounter rather than teleport. Once flying do not reposition, restart, or
retarget to a rider who accelerates. Snapshot/check full swept corridor with native
terrain/trees/placement owners and frustum, not only terrain CPU proxy. Reserve
0.60 m radius plus clearance. Maintain entity beyond t=22 until genuinely out of
camera/frustum and outside the library 150m visual range; if camera can still see the
actor, don't delete. Verify a safe extension of the trajectory before enabling; no
unchecked continuation. If group/TT/live changes during event, prevent new events,
retire existing only out of view. Pause/seek handling must not create jump cuts.

Test fixed cockpit and chase views, late load, 4/6/9 m/s plus acceleration/pause,
graphics preset switch mid-flight, route reverse (must remain suppressed), repeated
laps/cooldown and simultaneous vehicle/pedestrian events. No spawn if path gate or
asset load fails. Only after native browser proof should this be activated.
