# Reeth compact streetscape, second visual pass

Exact base published .14 `80e0f8bc119d44325a9508d89994cc360ab0f9b9`; private candidate runtime `e1469a7c0dfd54b83435448c892c7e47bc2fc0c5`. No version bump or push. User-visible route length, graph, road/grade, other Herriot villages, original terrain owner and shared library assets unchanged.

## Incremental design and physical safety

The initial six widely separated houses read as a loose hamlet, not a town street. Re-site the existing west row into five buildings at stations1190/1205/1220/1235/1250m with 15m source spacing, setbacks10.8–12m. Keep all original building IDs and asset types; two cottage variants are low, one taller and a restrained central general store is a new shared-library building. East cottage/terrace are brought closer at1199/1216m, then open to the existing stationary cart+horse and stone yard wall. Move existing west field boundary to1268m to avoid closing shop/doorway access. Add small shared bench and pot as separate physical IDs near the shop. No new route, no forced house density, no global model change.

Independent visual gravel/earth frontage strip, core1.4m, center offset5.8m, west1184–1260m with full1196–1245m, east1192–1232m with full1200–1224m. Only material and targeted plant clearance added; no additional elevation shaping beyond localized normal building/entrance pads. Measured center max longitudinal grade18.85%/11.08% in the two fine terrain detail tests: not a public accessibility claim. Short individual approach material stops off the road edge; horse/cart pasture decor is not paved. All old regional coarse-cell ownership signatures, old non-Reeth physical plan rows and decision rows are bitwise-equivalent in targeted CPU tests; one Reeth-only patch remains independently owned.

59/59 CPU tests passed (pre-rebase same four-file changes; exact .14 clean rebase). Existing original ten Reeth IDs/assets retained, three new store/bench/pot IDs, 13/13 accepted on both 58/125m actual fine terrain. All old world, placement, building variants/wardrobe/road/nonregression, roadside, shared geometry/stream tests green. Exact .14 public build passed. No road paint or model footprint intrusion. Material outer envelope >=0.7m clear from asphalt on measured west center samples.

## Genuine native physical F/R

Actual 85% NVIDIA Quadro T1000, 24km/h test-trainer ordinary render advancement. Matched source1165–1315m. One initial positioning seek, uninterrupted rider-camera videos and sampled frames. Harness explicitly selects physical reverse occurrence, so actual F range.reverse=false and R=true. Full untruncated post-clip checks and report both exit0.

| Proof | F | R |
|---|---:|---:|
| Frames | 954 | 1022 |
| Distance | 150.012m | 150.045m |
| Frame p95 | 33.4ms | 33.4ms |
| Max advance | .333m | .333m |
| Peak draws | 1039 | 1226 |
| Peak triangles | 3,306,717 | 4,099,587 |
| Requested groups actually mounted/visible | 13/13 | 13/13 |
| Missing / bad contact / context loss / runtime exception | 0 | 0 |
| Animated pivots | 1 | 1 |

Plans153/160 versus prior150/157: exact +3 physical IDs (store, bench, pot), zero old IDs lost or prior safe rejects changed, all previous 16 safe rejects intact. Global pavement audit exactly unchanged max -0.05456043m/count0 both, crossings2/patches7 stable, pads68→71, fine vertices318,040→308,387 (compact new patch footprint). Each new root actual physical contact. No claim more animated objects than the witness.

Evidence local `vride-reeth-compact-native-3050`: actual F/R WebMs, JPEGs, JSON report and all native logs. Before images from the previous Reeth runtime carried unchanged into .14, actual F `vride-reeth-native-3050`, genuine R `vride-reeth-physical-reverse-3050`; parent verified merged .14 true-R equivalent. Same interval/speed/detail capture. Comparison montage `vRide-Reeth-compact-voor-na-20261230.jpg` uses actual .23 F/.51 R progress shots at approximately source1200m/1239m, no synthesized imagery.

## Visual judgment

The close west row, one low cottage and red shopfront read as a short coherent hamlet street; actual opposite view shows closer eastern pair, new bench and a more varied silhouette. This is visibly better than the prior scattered boxy buildings. Path renders earthy/brown, not a neat grey pavement. The east side and field exit still open abruptly, broad asphalt and repeated stone textures remain; do not claim a complete village or graphical 9/10. A future narrow eastern continuation could use genuine lower front yards and one small period landmark if source terrain, yard access and existing horse/cart/wall reservations allow; not a new theme or a forced count. No follow-up implementation included.
