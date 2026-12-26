# Croix de Fer summit context and French route audit — 26 Dec 2026

The existing held public visual package already carries the independent vRide
summit-cross model (`assets/beta-route-packages/france/croix/summit-monument.mjs`).
It had only been used by native CROIX QA, not the actual public SIM course.
Its hardcoded old local XZ is for a different coordinate frame. Do not copy it
into the French SIM world. Verified the actual mapped historic cross from the
official OpenStreetMap API (node 2321104224 v4, 2026-02-10, `historic=wayside_cross`,
`ref:mhs=PA73000006`, `name=Croix de Fer`): WGS84 45.2277116 N, 6.2030793 E;
transformed with pyproj to EPSG:2154 E 951305.8338303133 / N 6463806.765138797.
Source: https://api.openstreetmap.org/api/0.6/node/2321104224, OSM contributors
ODbL 1.0, https://www.openstreetmap.org/copyright. Heritage record
https://pop.culture.gouv.fr/notice/merimee/PA73000006. Existing representative
model shape reference Florian Pépellin's “Croix et socle du col de la Croix de
Fer.JPG”, CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Croix_et_socle_du_col_de_la_Croix_de_Fer.JPG,
https://creativecommons.org/licenses/by-sa/3.0/. Original artwork geometry and
licence retained; no image redistributed. The source offer is also in the
public simulation NOTICE. Exact mapped XY, locally adapted grounding and
illustrative original model dimensions/orientation, not a reconstruction
certification or measured monument height.

The local ground-fitting foundation has 24 triangles beneath the original
7-mesh, 2,542-triangle cross geometry. Each footprint point has independently
checked real rendered-ground and cut clearance. The monument never moves from
its mapped horizontal position. A modest direction-facing 2.8m name board is
**authored visual scenery**, not a claim about a surveyed real sign location;
its two poles are independently sunk into grounded support points. The mark is
near the safe approach only; for the standalone reverse beginning at the summit
there is no before-summit station and no new board. All objects are hidden
beyond 1400m and cannot collide with the rider. Generic vegetation/building
placement is excluded only around the monument and board.

Eight compatible SIM variants pass pure placement checks (Croix east F/R,
Glandon–Croix summit connector F/R, complete Marmotte-Croix F/R, and its two
combinations). Unrelated Glandon, Télégraphe, Galibier, Sella, coastal routes
reject the landmark. The Glandon variant never detours to the cross position.
No terrain, route, distance, elevation profile, grade, weather, trainer, climb
gates or source release-gate change.

## Actual rendered proof

Offline Chrome, detail 75, real full virtual routes, actual normal saddle
views. Original baseline and after at identical station and camera positions.
Cross F visible on left bank at 25.96m; R the cross top is visible on right at
30.06m but pedestal partly obscured by the real simulated hill (no relocation).
The authored approach signs are actually readable from F/R at 23.17m/24.95m.
Full route station anchors 39166.618m F, 138787.862m R; mapped point 16.332m from
axis in both. Each full direction 105 actual pavement rays and 12 foundation
terrain rays, zero missed; 2 pole-ground rays each, zero missed; actual minimum
foot-to-axis 15.388m, sign pole clearance 6.000m/14.000m. Foundation maximum
0.311m, max terrain hit error .055mm/.015mm, sign ground discrepancy
.143mm/.021mm. The summit connector forward actual normal saddle also showed
cross (26.09m) and sign (23.21m), 84 pavement +12 foundation +2 sign rays, zero
misses, min foot clearance 15.351m and sign pole clearance 6.0m. Zero JS or
shader errors. Full distance/ascent 177954.48m/6043.4m F, 177954.48m/4911.4m R;
connector F 2878.38m/158.2m unchanged.

14 targeted placement/Huez/cache tests, TypeScript check and public Netlify
packaging build passed. Existing 56 routes/45 categorized/99 gates unchanged.
Reproduce `node --test tools/simulated-croix-monument.test.mjs` and
`python tools/simulated-croix-monument-browser.py --context --out <temporary-folder>`.
All browser requests were local and external services blocked; no trainer or
account/history changes.

## Other actual French route observations / prioritized remaining work

- Télégraphe summit in Marmotte-Croix F at 93.639km, road altitude 1564.3m:
  visible weather dry, native Télégraphe and France weather-zone opt-ins both
  false. This is code-proven: `stepWeather` only activates those branches for
  `TELEGRAPHE` and `FRANCE_QA`, not `SIM_ROUTE`. Correct future fix is a clearly
  optional authored local rain preset attached to the verified geographic
  Télégraphe summit, direction-independent geographic distance and smooth
  fade; respect explicit user `settings.weather`/manual override, blend through
  existing `visualWx`. Do not claim observed/live precipitation or change
  cycling physics. Test transition F/R and manual override.
- Galibier is already snowy: road vicinity at 2632.8m F has visual terrain snow
  weighting 0.793, R at 2629.0m has 0.781. Actual rider screenshots show white
  mountain tops but coarse angular silhouettes, shadowed dark embankment/cut
  edges and a sparse pass, not photoreal. Before altering grade or terrain,
  measure actual shoulder/support coverage where the dark edge appears; do
  not conflate shade with a physical gap. A finer public source terrain patch
  with explicit datum/clearance checks is a separate task.
- Glandon actual saddle near summit: bare green/snowy mountains and generic
  terrain. No detailed mapped real lake/dam/dwelling source for this particular
  pass in the shipped public French packet; require verified IGN/OSM building
  and water polygons with licence and safe actual DEM fit. No invented lakes.
- Télégraphe approach/valley actual screenshot is sparse generic conifers and
  few buildings. Public held `telegraphe190.json` includes 314 mapped BD TOPO
  building anchors, 83 authored roof/facade models on genuine mapped footprints,
  and three 45,000-byte spatial forest bitmasks (woods/conifer/open woodland)
  for the 599m/599-cell context (EPSG:2154 origin 972425,6463130; IGN Open Licence
  2.0). Highest-value next scenery step: actual virtual cut/grade screening of
  this exact public source subset, grounded representative geometry in the
  existing actual SIM engine. Do not copy measured preview road or height data,
  and preserve user-supplied route and physics. The package source scope is the
  190m approach near original station 272–462m, not the whole valley/summit.

Additional actual summit connector reverse check: cross at 30.12m; the authored
board and cross are visible together directly from the start, board distance
14.64m. Anchor 52.228m, cross axis distance 16.295m, min footprint 15.351m;
12 foundation and 2 sign rays all hit within .090mm/.040mm, sign poles 8m from
axis, zero JS or shader errors. Exact 2878.38m/12.7m unchanged.
**Existing finite endpoint probe limitation**, independently reproduced by
serving `.10` commit `5e2a650` ride.html and by current candidate: station 0.000m,
lane +2.4m, `sampleRoadContact` exists but vertical pavement ray on exact start
boundary misses at x=-3151.1601981026784, y=2067.300048828125,
z=-4752.599525669643. Remaining 83/84 route samples hit. Explicit finer probes
at 0.1m, 1m and 5m at that same lane all hit with zero Y discrepancy on both
baseline and candidate. This is a pre-existing endpoint-boundary ray precision
case, not an interior physical road gap or caused by the new landmark. It is
explicitly allowed only for that named route/station/lane/reason and those
successful interior probes in the browser regression; no pavement or foundation
repair was mixed into this visual commit. Reproduce baseline with
`python tools/simulated-croix-monument-browser.py --baseline --source-commit 5e2a650 --route sim-summit-connector-reverse --out <temporary-folder>`.
