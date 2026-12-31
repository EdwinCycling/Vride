# Overtake and distant historic traffic: exact .21 source proof

Base `0beb9794` (.21), original Askbaro audit `a3e17919`. No production
runtime, route geometry, actual riding controls, trainer, user lane settings,
static vehicle models or existing placements modified. True overtake HOLD.

## Upper Dale source continuation

`node tools/herriot-solo-overtake-source-audit.mjs --verify` reproduced 12/12
normal physical passes and 20/20 bounded acceleration aborts on the two
current authored terrain grid phases. The source fixture includes existing
field/cross-field/pasture/private-road owners and .19 Wensley enclosure;
missing/out-of-grid ground cannot be treated as valid or flat. The passing
window remains Upper Dale 1180–1360 m physical reverse, car Austin Seven
central rig, width5.6 m road, fixed actual rider left lane. No van or new
wider road.

`--continuation` extends the *ordinary* left-lane post-pass motion in 0.45m
physical steps, whole padded body grid <=0.5m inside road, owner reservation,
all four wheels and actual road/terrain support, separate moving 7% road
grade cap (static placement guard unchanged), no hard despawn/fade.
Both source phases reach physical station823.55 m safely; next sample
823.10m exceeds moving grade cap (7.314098%). The full nine-roof-point
actual terrain cross-section or conservative predicted full frustum exit
never persists before the rejected next sample.

| Rider / car speed m/s | Continued car travel | Gap after continuation |
|---|---:|---:|
| 4 / 8 | 423.45m | 243.725m |
| 6 / 10 | 396.45m | 190.580m |
| 8 / 12 | 369.45m | 155.150m |

Min padded body edge .175903m, wheel .806377m, wheel plane .044307mm,
all actual ground below tyre road. `--continuation-accelerated` adds smooth
+1m/s² ordinary acceleration to 12m/s with unchanged physical path, safety
margins and curve acceleration: still no verified natural exit at gaps
311.633m (rider4) or229.225m (rider6). Never disappear at grade limit;
no supported continuation to horizon in this physical source.

## Actual lane-target abort proof

`--lane-switch` tests exact physical source with actual UI smoothing
`lane += (target-lane)*min(1,dt*3)` and normal left-to-right pass. Bounded
early fixed-speed lane-only abort: 24/54 forecast-eligible cases per phase,
48/48 actual ground/body/wheel traces pass, including centre/right target,
rider4/6/8 m/s and trigger0/.5/1/1.5 s. Car brake <=2.2m/s², left merge
6s with full actual longitudinal gap>=8m. At low speed, returning at1m/s
caused padded corner yaw failure; corrected to >=3m/s, which still falls
behind rider4m/s. Guards not relaxed. Later target changes do not qualify
for conservative rear merge; arbitrary braking/speed target input has no
certified rider speed floor, so early forecast is conditional only.

Actual parallel source test gives the car an **optimistic impossible**
instant lateral shift to maximum legal1.4805m and +1m/s² acceleration
before normal vehicle reaction. Middle target loses 1.5m lateral gap at
.15s. Right target loses gap at .10s and body intersection at .30s
(lateral clearance ~-.140m) for all three actual rider speeds. At that
point longitudinal vehicle+rider bodies still overlap. No forced steering,
locking rider lane, shoulder jump, fading/hiding or collision is acceptable.
`node --test tools/herriot-overtake-abort-policy.test.mjs`: 4/4; strict solo
left/target/known pace, conservative conditional rear abort, optimistic
side-by-side contradiction, all historical current road widths.

## Broader WORLD ceiling

`node tools/world-overtake-width-audit.mjs --verify`: 165 actual physical WORLD
segments, 162 ordinary (track/trail/sand excluded), real layout widths and
five actual `row` samples each. Maximum ordinary width7m; only >8.519m is
9m athletic track-loop, not motor traffic. Historical maximum6.5m Dales.
To fit the actual narrow Austin body without collision when parallel and
rider right-target1.75, minimum road width8.519m; unchanged1.5m passing gap
requires11.519m. Indeed even a zero-width car needs7.6m before any vehicle
geometry (1.75 lane + .45 rider +1.5 gap+.1 edge). No ordinary current WORLD
road can guarantee unrestricted right target change while alongside. A
modern car only consumes additional envelope; never widen/lock the rider.

## Separate ambient already-ahead vehicle (not equivalent to an overtake)

`--ahead-search`: 20 filtered source nominations, six independent sites
fully checked on both current physical grid phases. Two initial visible to
fully hidden source candidates exist, using exact same Austin vehicle in
normal lane on real authored road:

- Buttertubs North physical F: rider130m/car370m, initial gap240m, ordinary
  6/10m/s. Full nine-roof-point terrain occlusion at car403.654/rider150.192m
  after3.365s, actual safe continuation to car430.577m after6.058s. Min body
  .177169m, wheel .807962m, grade4.835%, plane .071mm. Preferred real crest.
- Fleet Moss physical F: rider530/car770m, gap240m, full padded envelope
  outside predicted frustum at car821.570m after5.157s; continuation to
  car848.475m after7.848s. Min body .157937m, wheel .802595m, grade5.418%,
  plane .089mm. Predicted bend only; actual camera still required.

Both candidates remain **HOLD for stage**: `--ahead-entry` tracing backward
from the exact timed visible trajectory finds no genuine hidden stage
before a physical guard. Buttertubs station345m grade7.150% (>7); Fleet
Moss station695m full padded body edge .088m (<.10). Do not stage a visible
parked car, let it fade in/out, invent terrain or claim these are complete
horizon events. Need independently measured hidden→visible→hidden timing,
actual normal start/camera, dynamic rider catch-up gate, native four-wheel
contact and preserved solo mode. No published or mounted traffic runtime.
