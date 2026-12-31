# Dales curlew flypast: revalidated source pilot (.19, CPU only, not active)

Baseline main `760c5bd5` (1.20261231.19), Astra source `ec6a5f22`.
Run `node tools/herriot-bird-overflight-audit.mjs` (exit 0 verified).

Only route `herriot-swaledale@herriot-dales-r2-a9f3703f246290f3`, first
physical leg `herriot-dales-road` forward, station 601.9997671355651 m.
Anchor XZ (-15585.435401239394,-13072.650434818319), tangent
(-.9992163538675538,-.039581285522726745), Y 258.0545884136383 m.
Use existing articulated `kit.make('curlew',{articulated:true,lod:'near',seed:encounterId})`,
flight mode and continuous wing phase; no new model, no perch/takeoff at this site.

## Continuous position and departure
For t=-12..60 seconds, let smooth be clamped cubic smoothstep.
Let u=max(0,t-16), Q=1.125*u² for u<8, otherwise 18*(u-4).

- along = -25+18*t-Q
- lateral = 2.1*(1-smooth(t/2.5))+.7+65*smooth((t-4)/8)+Q-95*smooth(-t/9)
- x=anchorX+tx*along-tz*lateral; z=anchorZ+tz*along+tx*lateral
- y=anchorY+9*smooth(-t/7)+H; H=0 for t<=3; .625*(t-3)^2 for 3<t<4; 1.25*(t-3.5) otherwise.

The departure turns smoothly from forward flight toward an open field without
slowing to zero. Follow actual tangent for yaw and pitch, mild bank from curvature.
No retargeting. The entry and exit are physically connected; the earlier 22 s
path was not enough because the actual cockpit could still see its endpoint.

## Exact source evidence, current .19
3,601 swept samples every .02s, maximum 3D step .480767 m. Conservative maximum of
shaped relief and 58m/65.217m/125m terrain lattice; 963 tall tree candidates and
227 current planner owners (rather than the old 221). Minimum terrain 5.394253 m,
road 5.718854 m (retains the existing 5.5m airborne road guard), tree crown 3.990512 m,
owner clearance 5.415287m (wall-620), pad exclusion61.633803m; no other road hit.
This is source evidence, not native terrain/owner/air clearance proof.

A source road-frame interpolation and actual cockpit pose convention (eye1.52m,
lookahead9m/+0.3m, vertical FOV62+0.75*speed) produce:

| Rider m/s | Entry range m | Closest pass t s | Lateral m | Vertical above eye m | Centre visible within 150m s | Exit range m |
|--:|--:|--:|--:|--:|--:|--:|
|4|215.65|1.9|.96|5.15|2.5–11.4|721.37|
|6|195.98|2.1|1.15|5.00|2.9–13.5|650.69|
|9|169.59|2.7|.18|4.43|3.7–19.4|641.73|

Both tested aspects 9:16 and 16:9 end outside cockpit FOV. The exact flyover is
above the rider view, then the bird enters forward view; do not lower to fake
an immediate view. 150m is the existing library visibility range, not a licence
to visibly pop out. In-flight model must remain continuously posed rather than
using the normal static range-cull if it would still be visible; retire only
when outside actual camera frustum AND range. The 60s extension proves this for
the fixed-speed cockpit projections, not arbitrary camera changes.

## Fail-closed integration and native proof plan

- Separate forward opt-in scope from existing reverse bird pilot, exact route key,
  first forward Dales edge, normal single free-ride, no peloton, pacers, live, TT,
  race, warmup or existing rare actor. No later laps/repeat activation. Never
  change route, lane, rider motion, power, speed or trainer. Stage before station
  493m (9m/s start), trigger at station601.999767-12*v only with stable 4–9m/s,
  measured speed/acceleration and sufficient time, route still on same edge.
- Preload same asset ahead. Require native actual current and prior camera
  (including chase/rear) cannot see the airborne entry, real road contacts,
  actual terrain ray and full tree/owner/air corridor samples (at most .5m),
  conservative .60m sweep. Never bypass generic protected ownership/air clearance.
  No start when load incomplete, geometry/version changes, sight failed or camera
  is already exposing entry. User lane may change; do not steer it.
- In flight use accumulated active unscaled time with pause freezing both bird
  pose and wing clock, safe continuous resume, no seek or checkpoint respawn.
  Rider acceleration may change intercept but cannot alter bird trajectory.
  A changed mode prevents *new* events; do not disappear a visible existing actor.
- Native verify both detail settings, cockpit/chase/rear and camera switch,
  4/6/9m/s, rider acceleration/braking and pause, normal and repeated lap,
  real visible forward wing strokes from behind then away. Stage/entry and exit
  must be outside current and previous actual view at the frame of creation or
  removal. Check native owner/terrain/tree contact along true full path.
- **Production HOLD**: if a different camera/accelerated rider can still see the
  endpoint even at 60s, do not delete, freeze or extrapolate an unchecked path;
  design and revalidate a longer actual departure before enabling. Likewise
  hold if native air terrain/view proof or existing pilot preservation fails.

No runtime route, graph, terrain, library asset, placement coordinator or
ride.html changes were made. Source audit and handoff only.

## .21 native gate first attempt and bounded repair
Exact .21 first attempt HOLD at t=3.44s actual road clearance before mounting.
CPU reconstruction of the same rendered `createWorldRoadLayout` and actual
`createWorldRideSurface.sample` confirms 5.498777m against 5.5m guard,
minimum 5.493226m at t3.52; raw source road height omitted the physical mesh
lift and interpolation. Raise entire trajectory by 0.10m, no geometry/guard
change. New actual rendered road minimum 5.593226m, raw proxy5.718854m.
Source 3,601 samples and cockpit projections rerun exit0; native retest required.
No actor was spawned in failed attempt, existing pilots unaffected.
