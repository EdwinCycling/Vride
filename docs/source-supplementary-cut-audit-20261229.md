# Shared supplementary cut fold audit – 29 December 2026

CPU audit of 32 source route variants at graphics detail 85 from release 1.20261229.16 / 18cf1fe8. Rendered fillet points and rights, source width policies and actual triangulated parent terrain sampler are used, not simply raw course points. The existing Galibier correction is retained. The source-owned D1091 and Croix roundabout patches and lower-Pordoi modeled source terrain are excluded from generic prioritization.

## Narrow candidate for native review (not a general smoothing pass)

| Physical region / local coordinates | Representative course stations (km) | Baseline inverted supplemental triangle area |
|---|---|---|
| Sella / Campolongo, x 4180–4205, z 940–950 | Full F 44.435, R 7.083; Pordoi–Campolongo F 12.246, R 1.041 | up to 19.94 m² per span; crest 7–9.4 m above road |
| Huez lower hairpins, x −15140 z 13450, x −15074 z 13346, x −14759 z 12477 | Marmotte Glandon F 162.978, R 12.251; Huez F 2.377, R 12.230; all four full Marmottes | up to 20.85 m²; crest 4–11 m above road |
| Croix east, x 4891 z −5206, x 4663 z −5294 | Croix east F 8.816 and 9.941; R 19.556 and 18.430; full Croix F/R | up to 12.36 m²; crest 6–14 m above road |

These are six isolated, geographically bounded scope rectangles across exact matching route IDs and exact source datums, not blanket route changes. Reuse the existing fail-closed supplemental width guard that caps inner bank before adjacent row normals intersect. Existing pavement and shoulder width, axis, distance, grade, source elevation, D1091 and roundabout ownership remain authoritative. Both generic terrain cut and wall use the same corrected widths. At all other rows widths remain identical. Synthetic-only opt-out for native A/B: query qaRouteCutFoldGuard=off. Existing Galibier QA switch is independent.

At detail 85, 12 actual route variants: 141 inverted three-band triangles eliminated, 112 supplementary width entries adjusted, 3,870 existing lane footprints remain covered. Old folded centroid multi-owner counts fall. All 13 targeted tests and 29 existing targeted cut/road/source tests pass. No claim of live readiness until native rider-view A/B, lane and rim ray QA, and release integration verification.

## Other observed sites, intentionally not changed

Coast F/R x 8412–8417 z −9989 near Noordwijk has a smaller fold (up to 1.42 m²). The whole reverse failed closed within the trial rectangle and requires narrower or separate source scope. Coast x 1903–1907 z 150 has minimum shoulder folding in one direction; reverse x −4161 z 5816 has minimum pavement folding; a supplemental-width cap cannot solve those. Investigate actual source turn topology and matching directions before any change.

Further Sella x −3797 z 1467 and −3672 z 1602, Huez x −14672 z 12994, Croix x 4837 z −5334 and Galibier/Glandon minor cut sites remain separate candidates. Near crossings, count overlapping projected envelopes as diagnostic evidence only; a vertical road/bridge crossing is not automatically wrong. Standalone Galibier North F, both Télégraphe and summit connector variants have no cut folds in this audit; standalone Galibier North R has one small supplementary fold. Sella Gardena–Sella F/R also show none.

Native QA needs actual rendered visual confirmation and no new lane/terrain holes. Geometry counts are not a visual score.
