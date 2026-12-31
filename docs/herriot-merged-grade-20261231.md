# Combined Herriot release candidate 31 December 2026

Baseline 742c8266 (.03 progressive route loading), combined physical route updates and Luna feature 0b28f5dc, with each public route compiled from the same world graph. Three independent physical browser gates passed before integration: Park Rash 1,677m max F/R 9.062/9.109%, 10 rendered positions and 2,508 CPU rendered-road triangle checks; Buttertubs North 2,985m max9.84/9.76%, 40 native checkpoints, 120 tyre/centre +200 lateral rays, max terrain gap5.975m with actual earth support 0.105–0.115m below road; Fleet Moss 2,086m max9.35/7.36%, 41 native checkpoints,123 tyre/centre+205 lateral rays, actual junction continuity and max terrain gap2.148m. All three have zero metres continuously over 10% at 1m sampled centered 10m elevation windows, original end nodes/elevations intact. Native images are actual browser views, not previews. Tan Hill and access are HOLD due fixed Inn/terrain ownership; no unsafe edits included.

Two previously rejected fixed-route village objects recovered (b9488dcb, exact source): 183 accepted vs181 in .02 D85, all 181 prior item records byte-identical; 21 vs23 holds, two real clips 250/308 frames, no JS loss or new pavement-ground violations, XZ owner identities preserved. Existing Askrigg rock Y follows changed local ground +0.294m; CPU fine-triangle support coverage unchanged. Grocer root gap0.164m is within existing threshold but remains a refinement point, not a 9/10 scenery claim. Existing other objects never removed.

## Exact combined route lengths and remaining grade work

Measured 1m steps, centred 10m grade window (clipped at endpoints), signed uphill direction, actual compiled profile legs. Metres and ascent compiled from graph, not stretched or fabricated. Percent of entire route above 10% includes only uphill windows. Asterisks: route revisions now hash actual directed legs and elevations. Remaining short/long >10% portions exist on other edges; do not imply all routes satisfy the user's short-only threshold.

| Route | Distance km | Ascent m F/R | Max F/R % | Above10% F/R | Longest uninterrupted >10% F/R m |
|---|---:|---:|---:|---:|---:|
| Swaledale | 19.511 | 839/839 | 15.28/15.38 | 10.7/22.5% | 937/1207 |
| Tan Hill | 23.478 | 1084/1084 | 15.29/15.38 | 20.8/20.0% | 985/1208 |
| High Dales | 24.155 | 1100/1100 | 15.38/15.29 | 19.8/15.5% | 1207/985 |
| Wensleydale | 27.295 | 1157/1158 | 15.38/15.29 | 8.9/22.3% | 1208/986 |
| Park Rash | 20.274 | 848/848 | 15.17/15.29 | 15.6/16.2% | 754/985 |
| Grand Tour | 18.835 | 822/823 | 15.28/15.38 | 23.1/16.9% | 937/1207 |
| Snowridge | 26.235 | 791/790 | 15.23/15.11 | 9.9/5.9% | 1544/1544 |
| Dales Classic TT | 21.291 | 892 | 15.28 | 9.8% | 938 |

Combined targeted 117/117 tests, TypeScript and allowlisted build5/5 passed, generated base=124, trials=155, beta=30, simulations=105. Public UI new progressive loading preserved. Native combined route selector, circuit/TT and cache checks are separate release gates. Continue physical corridor improvements (Moorland next, Swaledale, Wensleydale, Askrigg, etc.) without artificially changing trainer resistance. The three physical edges addressed are only 3 of 13; Dales was already <=10%.

Native integration first pass: all 14 actual cards visible with exact route lengths; Dales Classic real runtime advanced the final 12m through ordinary frames, finished exactly at 21291.340579327014m, then discarded without database writes. Cross-engine comparison exposed records key mismatch although physical arrays matched in shape and nonnumeric fields. Across all 15 routes, 34 directed leg tokens and 13,358 numeric scalars, maximum Node/Chrome absolute difference 1.819e-12m (length max9.095e-13, node5.685e-14). All 15 matched at 1e3 through 1e7 fixed-point precision. Use 1e4 integers (0.1mm) only for the fingerprint; no actual geometry/profile/length rounding. Regression demonstrated old failure, new identical key under floating noise and changed key for 1cm route length/alignment/elevation change. Revised build native proof still required. Historical timing remains correct; no release with mismatched record identities.
