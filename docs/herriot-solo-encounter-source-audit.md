# Rare solo 1940 encounters: source path audit (not runtime-enabled)

Exact live `.14` source commit `22dfe01e`. `tools/herriot-solo-encounter-source-audit.mjs --targeted --verify` remeasures the two selected candidate sites; omit `--targeted` for the wider source scan. Machine-readable handoff `herriot-solo-encounter-source-candidates.json`. This uses current route samples/world layout, land height profile, production fine pad terrain triangles, actual generated support triangles and the local accepted source owners including both existing gravel drive reservations, field/cross-field/Fleet plans. It is a bounded **source proxy**, not full native browser scene proof; actual vegetation, complete shared placement reservations, road contact, camera visibility and all actor body/ground contact must pass again before activation.

## Two collie candidates

| Physical source | Directions | Path | Worst source grade/crossfall | Sight | Nearby existing context |
|---|---|---|---|---|---|
| `herriot-upper-dale` 1020, side +1 | F/R | 8 m, road-edge clearance center 4.70→12.70 m | 2.30% / 1.95% | 70 m both ways in both raster phases | Upper Manor hall, cows, approach and exit walls retained |
| `herriot-market-road` 360, side +1 | **F only** | 8 m, center clearance 4.70→12.70 m | 4.41% / 11.70% | 70 m F in both; R blocked in one phase, never activate R | Market farm house, barn and wall-370 retained |

Both candidates are measured with 65.217 m and 125 m source coarse raster phases, actual local fine surfaces, 0.18 m or finer along-path spacing, conservative 2.5 x 2.5 m complete actor footprint swept against existing owner reservations, lateral and corner ground/grade/water/obstacle checks. The nearest body edge stays ≥3.44 m outside the rideable road; no lane crossing or rider collision even if rider speeds up. Lower-offset 2.7 m centre variants were rejected by full body corner support; do not lower margins. The JSON gives source endpoints and exact physical IDs, not approved runtime heights. Recalculate y/heading/pitch/roll against actual rendered ground and require all reservations.

Existing shared `yorkshire.1940.collie` has true limb pivots (residents.mjs `Leg_FL/FR/HL/HR`) and distance-driven stride in index.mjs. Use shared `make` and `follow(item,sample,seconds,metres)`; it refuses missing/non-reserved samples and uses actual distance for gait, no new model or rig. Native leg movement + foot-to-ground proof required. Existing flock collie circling remains unchanged; do not duplicate or move it.

## Runtime contract for Luna

- The scene is optional/rare; allow only solo riding and an explicitly selected source site/direction. Never activate in peloton, TT, race, live nearby riders/pacers, unsafe view or any failed path check. No real trainer control, no collision body, no road blocking, no forced braking. Keep existing static scenery in all modes.
- Prepare/hide the optional actor before it enters any rider-visible frustum; show only when naturally revealed by terrain/distance/occlusion. Never spawn or disappear in visible near field. If no such staging interval, skip. On approach the dog turns and moves **away from the road** along this measured 8 m retreat at organic 1.4–2.2 m/s, without changing riding physics. After reaching refuge, stay/rest naturally; dispose only after outside visibility. Do not abruptly reset if paused, route switched, or changed mode: stop motion in safe offroad location then retire out of view. Stable physical site ID seeded once per ride (no repeated event every lap; at most one of the proposed dog retreats per ride).
- Recheck actual terrain, complete owner index, actual swept envelope and line of sight from the real rider camera at 70 m and a closer point. Dog's height used for sight is 0.55 m, not standing human height. Market reverse explicitly held. Candidate may still be rejected without override; preserve all stock owners and routes.

## Pedestrian crossing: HOLD

88 stations across Darrowby 105–390, Reeth 1190–1250 and Askrigg 65–145 (5 m steps, two actual source terrain phases) yielded zero acceptable paths: abrupt grade/step, crossfall or old physical owner corridor. Do not make a person jump or glide through the road lip, buildings, walls or grass. A true crossing would need an expressly audited naturally continuous walk/road/other verge seam, actual safe reservation and visibility plus dynamic time budget: finish wholly clear at least 2 seconds before rider arrives, use conservative actual speed including possible acceleration; skip if no verified sufficient time/distance. No collision, braking or unsafe scare. Lack of a source crossing is not a reason to bypass placement guards. No runtime edits in this branch.
