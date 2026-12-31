# Ambient car complete-stage search .22 (HOLD)

Base `12dfa0a6cf7b1a77ddb7fa4038e184a371892c7f` (.22), includes Flanders
route improvements, untouched by this survey. No ride mounting or production
runtime changes. The .21 overtake/continuation proof is preserved; exact
.22 physical WORLD width scan still 165/162/max7m, 4/4 policy tests pass.

## Hidden→visible→hidden timing

`--ahead-timing` examines a different initial hidden timing at safe car
stations, rather than backtracking a visible→hidden candidate across failed
physical grade/edge guards. Buttertubs North F: 15 source-hidden starts
(counting first version speeds), no complete path; Fleet Moss no hidden
starts. `--ahead-timing-wide` rechecked 29 distinct source-hidden starts
on Buttertubs with car/rider 4–12 m/s combinations, maintaining at least
120m longitudinal separation, two current actual terrain phases. Zero
complete hidden→visible→hidden nominations. Fleet Moss no hidden starts.
Nothing mounted. Do not keep a stationary car visible on the road until
activation, or activate visibly after loading. Initial source hidden from
Tan Hill reverse route startup is promising (predicted 969m distance,
169 degrees), but not enough when source near trigger cannot establish
natural visible motion and full later exit.

## Pre-mounted car already visible before first ride frame (last alternative)

Fleet Moss F is actual first edge of `herriot-high-dales-reverse`;
source rider1.5m, a car already 200–520m ahead. `--ahead-first-frame`
scanned two ground-grid phases, actual visible first-frame source, plausible
natural full terrain-occlusion, sustained hidden verification and 20m
further actual road continuation. 12 visibility nominations (car starts
320,340,360m; speed10/12 m/s, rider4/6/8), all require continuation to
physical528–536m in the less favorable phase. All 12 fail at actual
station517.5m, moving road grade7.00206% > unchanged7% cap; direct
full sweeps of initial six also stop in517.5–517.93m. No use of timer,
fade, hard disappearance at grade threshold or reduced reserve.

The physical source can conceal the car briefly at the crest, but without
safe sustained continuation there is no complete horizon event. No actual
native runtime or testTrainer-only mount implemented. Distinct from true
overtake; no publication on main/Netlify. This bounded source survey ends
HOLD pending a materially different naturally safe source, not a bypass.
