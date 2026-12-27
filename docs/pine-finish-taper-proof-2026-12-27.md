# Pine Hollow virtual finish run-out — 27 December 2026

Candidate `54ab7e7`, isolated from current route review `3baeaeb` (.03); no
Netlify/main change in this checkpoint. The authored virtual Pine Hollow loop
now eases the final 200 m descent into its trailhead and connected paved road.
The final 50 m gradually level out. This is not a recorded or surveyed route.

## CPU evidence

- Exact 15,000 m, 640 m ascent, start/finish 30 m, same map geometry (SHA256
  `45aa6e8bce51f1fcb3aa137c8ab5fa5c357827e21437895783bde1fa26a1adf9`),
  exact original elevations through 14,800 m. Same endpoint and road plan;
  the existing ~145-degree trailhead turn is **not** repaired here.
- Last logical grade approaches -0.114% rather than -12%; compensating peak
  max 14.162%, max 0.293 percentage point change between 0.5 m samples.
- Eight affected itinerary joins (5 F and 3 R) have maximum short-window
  logical grade difference 2.10 percentage points, formerly ~14.0. Actual
  36 m trainer grade sampler max change at +/-3 m 1.02 percentage points.
- Physical surface road-row max grade in final 200 m: 34.72% before versus
  17.52% after. This is the existing flat fan plus new taper; the physical
  short approach remains steep. Rendered height and sampled surface agree;
  gate endpoint is exactly at common pavement height. No new climb/ascent.
- 69 focused CPU regressions passed, including original native Valley and
  Pine contact support geometry; explicit F/R property corrected and four
  focused taper tests rerun successfully.

## Actual offline normal-render browser proof

Chrome headless, detail 60, normal composer, 36 km/h synthetic test trainer,
80% hills. No account/network requests, save, real BLE/Tacx transmission.
`tools/pine-finish-browser.py --out PATH` reproduces the short gate. It loads
`scenic-pine-valley` normally; after its crossing, a QA-only in-memory reselect
compiles `scenic-pine-valley-return` and constructs the same production world
runtime with the identical prepared physical graph, rather than a new UI
reload. It changes no mesh or profile between directions. Proof is selected
range checks plus actual short motion across the join, **not** a continuous
200 m physical full-ride test.

| Check | Forward | Reverse |
| --- | ---: | ---: |
| 220 m range sampled every 2.5 m | 89 | 89 |
| Analytic road surface lanes across range | 267/267 | 267/267 |
| Actual final 200 m dirt-road support audit (4 m x 3 lanes) | 153/153 | 153/153 |
| Below ground / missing / uncovered | 0 / 0 / 0 | 0 / 0 / 0 |
| Elevated centers supported | 12/12 | 12/12 |
| Adjacent moving frames crossing endpoint | 3 | 3 |
| Actual visible road mesh rays | 9/9 | 9/9 |
| Max moving ray difference | 0.00000084 m | 0.00000084 m |
| Rolling grades near join | +0.174, +0.263, +0.349% | -0.432, -0.349, -0.263% |
| Derived FTMS packets (not sent) | +0.14, +0.15, +0.16% | -0.17, -0.17, -0.16% |
| Full-range simulated command max step | 0.36 pp | 0.45 pp |
| Decoder mismatch / WebGL loss / page errors | 0 / 0 / 0 | 0 / 0 / 0 |

Initial longer forward QA established eleven real moving mid-taper frames
(14,945.5–14,950.5 m), 33 actual pavement rays within 3.6e-14 m, rolling grade
-13.87 to -13.44%, derived FTMS -5.55 to -5.48%. Its later 11-frame junction
wait hit the 90 s software-render limit; the bounded 3-frame repeat above
crossed the junction successfully both ways. No additional GPU run needed.

Local QA artifact filenames and hashes (not deployed):

- `scenic-pine-valley-short.json`: `6cfb975d87fcba7cfc5a59c77cae65fc60154ccab401c607dfa8d95f794f0671`
- `scenic-pine-valley-return-short.json`: `d70f2fc2844a9baffe753b65c7f3e38ebaec3f82ef8fe92e0ddb994371804ff3`
- Actual starting/ending frame pairs `scenic-pine-valley-short-0.png`,
  `scenic-pine-valley-short-1.png`, `scenic-pine-valley-return-short-0.png`,
  `scenic-pine-valley-return-short-1.png`.

Release integration: bump all versioned `world-map-graph.js?v=44` references
consistently in `ride.html`, `sw.js`, `assets/world-circuits.js`,
`assets/world-time-trials.js`, and `tools/bay-pienza-reroute.test.mjs` (cache
assertion), including dependent module cache keys as needed. Aggregate version
bump only by the integrator. Preserve other Codex changes and .03 meadow.
