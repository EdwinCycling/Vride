# Market Road: working Dales farmstead

Exact .19 base `77df149ee3864dbb8399a4fba86ca9b1a53de37d`. Private alternate runtime `84cececd0b4d5e806d8db6d02fd6004ba70e1d65`. No version bump or push. Separate rural scene; original Market Road physical route/grade and all other Herriot villages, terrain patches, existing market-farm/milkDelivery searches, existing physical owners and shared model library unchanged.

## Site and rural scene

A small coherent working farm beside the authored `herriot-market-road` curve: shared `farmhouse` at source420m offset-36m (x−14861.8/z−13659.4), `fieldBarn`440m/-24m, stationary `wagon` (cart+horse)430m/-12m, `repair` (period farmer at dry-stone wall)454m/-10m, and `hedge`455m/-32m. No moving vehicle/horse route, no new road or public accessibility claim. Two limited private gravel/earth approach strips stop off existing asphalt; no broad paving or new grade over the road. Four independent small foundation pads, rear hedge on measured natural ground. Period resident models/materials reused; no new model assets.

Source flatness and clearance checked: alternate farmhouse raw lot footprint relief .57m, ground +.8m vs road, real road slope roughly4%. Existing private approach material and model footprint safety preserved, actual fine terrain 58/125m both 5/5 accepted with no overlaps/road incursion. Private approach maximal longitudinal grade6.88% in tested center span. Original rural earthworks check found a new access-tail seam (raw .086→.999 at one point); fixed only farmhouse fade tail1.5→3.5m, no weakening of the original .95 limit. Original first wagon pad overlapping farmhouse was rejected and moved 3m roadward to source430/-12, small feather1.5m. All prior physical plan rows/decision rows and old region signatures exact, one bounded isolated farmyard patch.

Initial farmhouse source420/-24 rejected in actual native scene because of existing scenery (bounds center x−14867.945/z−13671.318, width2.088m/depth1.968m/height1.10m). Preserved old owner unchanged, no removal, filter, bypass, or altered probe. Move only farmhouse 12m farther lateral to -36m, new exact model OBB clear of that observed blocker and old obstruction outside approach outer edge (u6.1m >5.5m). All other four new asset rows unchanged. First F clip of incomplete scene remains HOLD; R stopped safely, no release claim. Alternate actual proof below.

## Checks and native physical riding

Original .19 full62/62 scope passed after access-tail fix. Alternate-specific rural earthwork+exact placement/old record/region tests passed after move; exact alternate public build passed. No graph changes. Ordinary Grand Tour named F physically reverse=true and named R=false, actual 120m source370–490m interval. 85% NVIDIA Quadro T1000, 24km/h test-trainer ordinary frame advancement, one initial positioning seek followed by uninterrupted actual rider-camera video. Full untruncated global road/runtime assertions both passed and exit0.

| Proof | Grand Tour named F | Grand Tour named R |
|---|---:|---:|
| Physical source direction | reverse=true | reverse=false |
| Frames / distance | 772 /120.119m | 839 /120.247m |
| Frame p95 / max advance | 33.4ms / .333m | 33.4ms / .333m |
| Peak draws / triangles | 1092 /3,359,394 | 1040 /4,108,776 |
| Core farmhouse/barn/wagon/repair actually near-mounted and observed | 4/4 | 4/4 |
| Rear hedge physically accepted | yes | yes |
| Rear hedge actually visible in rider frustum | no | yes |
| Bad contact / context loss / runtime exception | 0 | 0 |
| Moving pivots | 4 | 5 |

F all-five visual scopeAccepted=false specifically because rear hedge approved but out of frame; R all-five scopeAccepted=true, all5 visible. Do not claim all5 visible both. Core actual root contact .015-.021m, static roots no XZ drift. Nested actual names include wagon/cart/horse and repair/wallLow/farmer/boulder; existing hedge actually witnessed R. New historical union adds specifically wagon and repair, if not already counted in cumulative accounting. No force-all need.

Plans164/171 vs .19 base159/166; actual old physical IDs equal union of prior manor and east Reeth witnesses, exactly +5 and none lost in both directions. All previous16 safe rejects exact. Global pavement audit max -0.05456043m/count0 both, old crossings2 retained, pads74→78, patches8→9, fine vertices326,076→339,376. Original old Swaledale HOLD unchanged.

Evidence local `vride-market-farm-alternate-native-3050`: actual F/R WebMs, JPEGs, JSON report and all native logs. First rejected lot diagnostic `vride-market-farm-native-3050`. Actual rider-image montage `vRide-Market-Road-boerderij-20261230.jpg` uses decoded genuine R approach frame and F/R actual moment shots. No matched production-before images captured at the new scene; no synthetic image comparison.

## Visual judgment

The alternative gives a legible short working farm scene on a natural curve: farmhouse and field barn grouped on one side, stationary horse and cart near the turn, and farmer repairing a stone wall, with a rural field/vegetation transition. The farmhouse is side-framed at some rider positions, rear hedge hidden in F but observed R. Modest rural life and useful visual variety, not a fully enclosed farm compound/complete village or graphical9/10. No forced additional objects or more micro-tweaks. Integration owner can accept core visual scope with the explicit F hedge limitation and run exact merged smoke.
