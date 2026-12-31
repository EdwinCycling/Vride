# Herriot rideability audit / Park Rash candidate

Baseline f5114b33 (includes Darrowby and lower Buttertubs hamlet). Raw elevation is authored, not surveyed Yorkshire terrain. Central 10 m grades measured every metre using the runtime's Hermite sampler, in both directions. Run `node tools/herriot-gradient-audit.mjs` for current numbers.

| Physical edge | Length m | Ascending direction / max % | Longest uninterrupted >10% m | Remaining work |
|---|---:|---|---:|---|
| Dales | 1570 | F 8.1 | 0 | leave existing exact villages |
| Swaledale | 1205 | R 15.1 | 363 | preserve farm and bridge; contour extension |
| Buttertubs North | 945 | F 15.3 | 818 | endpoint rise 118.8 m requires ≥243 m additional even at constant 10%; ridge corridor redesign |
| Buttertubs South | 1245 | R 15.3 | 488 | preserve 692–748 m hamlet frontage and foundation |
| Wensleydale | 1188 | F 15.1 / R 13.7 | 510 / 170 | preserve farm at 165m; longer contour approach |
| Askrigg | 2000 | F 15.1 / R 15.2 | 383 / 985 | preserve frontage 44–148m and Darrowby junction |
| Tan Hill | 1203 | F 15.1 / R 15.2 | 940 / 187 | preserve Inn at 1140m and summit, longer contour road |
| Moorland | 3206 | F 15.3 / R 15.4 | 653 / 1207 | redesign separate high/low relief portions |
| Fleet Moss | 988 | F 15.2 | 513 | contour approach |
| Upper Dale | 2170 | R 15.3 | 753 | contour approach, farm/pasture/crossing checks |
| Park Rash (old) | 910 | F 18.1 | 460 | candidate below |
| Market | 961 | R 15.1 | 286 | preserve Darrowby approach; relief-aware redesign |
| Access | 2167 | R 15.1 | 1544 | endpoint fall 252.6m requires ≥360m additional even at constant 10%; world connection redesign |

## Park Rash result

Aligned longer physical lane around the eastern/northern contour, with existing Buckden and Park Rash exact elevations. Length 1676.7 m (+766.8 m). New 10m sampled max 9.1% each direction, zero over 10%. Raw terrain cut/fill deviation at the sampled centreline +2.90/−3.62 m (previous max absolute 15.90 m). Existing non-Park route geometry, terrain, and fixed sites unchanged. Native geometry tests included no unplanned crossings and bend radii ≥15m. The route has a longer physical distance; update affected itinerary revision and timing/record keys, rerun browser ride and visual terrain support checks before integration. No production publication or version bump in this branch.

## Remaining design constraints

Do not clamp the displayed/FTMS grade: grade, physical geometry, distance, elevation and road support must remain congruent. Keep shared node positions and heights. Design contour alignments that avoid crossings and preserve exact village and bridge approach stations, fixed building lots, access walkways and frontage. Allow only exceptional short >10% bursts (50–100m) and working cap approximately 12–13%; use a 10m rolling grade check both ways. Test relief departure, lateral road support, radius, junction tangent, anchor contact and before/after scenery; verify all route combinations and revision keys when distance changes. Two roads require longer lengths by endpoint arithmetic alone; other cases require terrain-aware geometry to avoid deep embankments. Do not blanket apply a new grade cap to existing paths: old profiles already depart up to 110m from raw terrain in places and further clamping can worsen roadbed appearance.
