# Upper Dale country house: bounded period landmark

Exact .17 base `d0116e6b92954b656f6399233c8bfddfe4b823ab`; private candidate runtime `e77eb5430d6a4bbe44a6785be8d7ad3c5856e88b`. No version bump or push. Independent of East Reeth; no changes to shared model geometry, old owner/source scenery, existing route/profile/grade, other historical villages or world placement rules.

## Source and placement

On the authored `herriot-upper-dale` at source1050m, offset-26m, x-14584.423/z-15530.070, shared period `yorkshire.1940.hall`: a Georgian-style country house with portico (23m facade), not a claim of a surveyed actual estate. Raw 24×18m footprint relief .24m; authored grade 1.4%, ground +.17m above road, original pavement clearance >14m; no existing foundation within 1.1km. Shared terrain-following historic dry-stone flanks at1037/1063m offset-7.4m length14m each, leave open middle approach. Mature shared `oak` at1104m offset-36m. One isolated fine manor pad and connected local grade approach; 2.7m core visual gravel/earth lane, fades before road edge, no new routable road or vehicle/accessibility claim. No gate across the measured access, no massive 46×34m composite estate plateau. Native oak remains ordinary natural terrain placement.

Initial 1075m lot was CPU physically plausible but actual native plan rejected hall due existing generic scenery object, bounds centre x-14579.266/z-15514.863, width/depth2.144m, height .949m; reject accepted, no owner removed/retagged/bypassed. Re-site hall and two new stone flanks 25m earlier to source1050, clear measured original obstacle OBB. Existing accepted oak left in its initial position. Original owner stays in scene, no global scenery suppression. CPU test includes exact blocker nonoverlap. Source raw relief still .24m and approach max longitudinal grade2.71% both 58/125m actual fine terrain detail. One isolated extra terrain region; all old regions, old physical plan rows and acceptance decisions exact. Original route and old safe terrain/object skips preserved.

## Checks and native physical riding

Original .15/.16 candidate full focused60/60 tests passed prior to alternative re-site, alternative-specific exact fine terrain/old plan/contact test passed after move and exact .17 clean rebase; exact .17 public build passed. Both resolutions 4/4 new groups accepted, no interference with original pavement. Harness selects actual physical traversal for Grand Tour F named (reverse=true) and R named (reverse=false); initial named F no capture with incorrect mapping was rejected, fixed only QA direction query.

Actual 85% NVIDIA Quadro T1000, 24km/h test-trainer ordinary render advancement. Matched source1010–1145m, one initial positioning seek followed by uninterrupted actual rider-camera clip. Full post-clip road/runtime assertions both passed, exit0.

| Proof | Grand Tour named F | Grand Tour named R |
|---|---:|---:|
| Physical source direction | reverse=true | reverse=false |
| Frames | 902 | 896 |
| Distance | 135.118m | 135.008m |
| Frame p95 | 33.4ms | 33.4ms |
| Max advance | .333m | .333m |
| Peak draws / triangles | 933 / 3,043,270 | 1149 / 4,337,219 |
| Requested groups actually mounted/visible | 4/4 | 4/4 |
| Missing / bad contact / context loss / runtime exception | 0 | 0 |

All new roots near detail, ground gap .015m, zero XZ drift. Plans157/164 vs prior compact Reeth153/160 exactly +4 physical IDs in both directions, no old IDs lost, all previous16 safe rejects unchanged. Global pavement audit exactly unchanged max -0.05456043m/count0, crossings2 retained, pads71→72, patches7→8, vertices308,387→326,076. Historical type union adds newly witnessed hall, subject to prior cumulative accounting; no need to force all asset types.

Evidence local `vride-upper-manor-alternate-native-3050`: actual F/R WebMs, JPEGs, JSON report and all native logs. Two-direction actual rider-image montage `vRide-Upper-Dale-landhuis-20261230.jpg` uses F moment shot and one unmodified decoded R WebM frame. No matched before image was captured at this source (initial rejected placement had only plan evidence), hence no fabricated image comparison.

## Visual judgment

The 23m portico country house is a clearly legible, materially different landmark within miles of open Dales scenery, visible in both actual rider directions. Dry-stone flanks frame a restrained drive without obstructing road; solitary oak maintains rural transition. The rest of the landscape remains sparse and approach material looks earthy rather than manicured gravel, so call it one distinct country house, not a fully modeled estate with gardens or graphical9/10. No additional unverified density or estate expansion in this candidate.
