# Vride World Map: build plan

## Product shape

The GPX files are source material for route geometry and elevation profiles. Their recorded geography is not the virtual map's geography. The world is a code-authored graph of connected fictional roads, with altitude and landscape set by this project.

## Milestones

1. **Readable atlas and graph** — separate coast, bays, low hills, inland track and mountain area; keep roads and labels legible; map nodes correspond to graph junctions. *(Map paths separated and return road split at its real graph junction. Review visually in the local browser.)*
2. **Rideable world seed** — add a distinct `world` course; construct route geometry from graph edges and profiles; start at a chosen node, travel either direction, connect to the 1 km track and hill loop, and allow continuous riding around connected loops. Keep coast at sea level and the track approach near 100 m. *(Implemented in the local ride; map graph supplies the editable roads, profiles and landscape tags.)*
3. **Trainer-friendly junctions** — announce junctions in advance, show a colored decision strip, default to left, and select right when cadence stays below 3 rpm in the final 24 m. Make turnarounds/reverse travel behave consistently. *(Cadence split selection and a mid-road Turn around control are implemented; turning back cancels the active climb timer.)*
4. **Climb events** — define climb start/summit gates and category from distance/ascent, show the live timer and available power/heart-rate/cadence/speed data, reset when the rider turns back, and save completed climbs into the ride report. *(Greenfell Cat. 3 provisional live metrics and completed-climb report data are integrated.)*
5. **Verification** — use an isolated local server and generated test-trainer telemetry to exercise route selection, both directions, junction choices, climb start/finish/reset, and saved ride results. Report Bluetooth hardware checks separately; a simulator cannot prove trainer resistance behavior. *(Ten route-runtime tests pass. Browser verified the ride, scenery, route selection, cadence diversion and Greenfell climb HUD; verify new road chalk and turn control in the final browser pass.)*

## Scope guard

First playable delivery is one connected seed region with the coast, track, one climb loop and return links. New regions and GPX-derived climb profiles are added as data on this graph. A dynamic global world with arbitrary hand-authored content is not part of this first seed.

## Status

- Atlas graph and data: coast, 1 km track, foothill connectors, Greenfell climb/descent and return links are represented in code. Scenic terrain sits beneath the road mesh; the browser view shows land and trees beside the road.
- Route runtime: integrated with cadence-based branch selection, forward/reverse traversal, mid-road turnaround, endpoint height continuity and endless loop traversal. Ten focused Node tests pass.
- Ride integration: world start and direction selection, visible cadence decision strip, graph-following ride, Greenfell climb gates/HUD/report, randomized Tour-style road chalk and mid-road turnaround are implemented. World roads are smoothed between authored control points, camera lean is capped to keep the horizon stable, and terrain is sampled more densely beneath the roads.
- Browser ride acceptance: simulator confirmed the graph ride, cadence diversion, climb metrics, chalk decals, Dutch turnaround control and reverse direction. The latest scene shows the road set in green land with trees and a level horizon after smoothing route control points and capping camera lean. A simulator does not verify real trainer resistance.
- Deployment: not in scope.
