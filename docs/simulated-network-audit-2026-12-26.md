# Simulated network continuity review — 2026-12-26

Scope: generated virtual routes only. The existing fictional `WORLD_MAP_GRAPH`
uses its own local geometry/terrain and live junction runtime. The three
regional SIM datasets use three independent projected frames (RD New,
EPSG:25832 and Lambert-93) and the separate `course=custom&simRoute=...`
loader. No real-world connection between these datasets or the existing
fictional world is verified. Do not mix their coordinates or make a teleport
look like a rideable road. The source previews retain their 30 HOLD gates.

| Region | Existing bounded endpoint joins (XY gap / elevation gap / heading change) | Live continuation |
|---|---|---|
| Coast | Hoek–Scheveningen → Scheveningen–Noordwijk 0.4 m / 0.9 m / 20°; reverse 0.4 m / 0.2 m / 4°. Existing full F/R route covers both. | Independent point-to-point; no verified continuation into the fictional graph, no automatic reversal at end. |
| Sellaronda | Four pass pairs at 0 m XY, 0.1–0.5 m vertical, 10–26°. Existing 2/3-leg combinations present. Full rings close at 0 m XY / 0.20 m height / 10.25°. | The two full rings now have exact virtual closure, repeated laps and the existing explicit lap-goal/continue choices. Partial routes remain point-to-point. |
| French Alps | Télégraphe→Galibier 0 m / 0.2 m / 51°; Glandon→summit connector→Croix 0 m / 0.5–2 m / 6–10°. Already precomposed, but heading transitions beyond the selected Sella seam need separate ride verification. | Finite; Marmotte plus Huez descent joins by a 180° reversal and still ends ~141 m from the start. Not a closed lap; needs separate turnaround/connector review. |
| Fictional graph | Existing edges and nodes are its own authored world, checked via world-route runtime. | Its existing live junction behavior continues; no claim that coast/Sella/France SIM data is integrated into that graph. |

## Bounded repair shipped as review candidate

Only the two known full Sellaronda virtual ring IDs qualify for lap mode.
At load the endpoint gap, elevation discrepancy and heading angle are checked;
the 0.2 m height mismatch is shared between the ends and smoothly fades to zero
over 64 m each approach (maximum 0.1 m correction). Source XY, regional source
JSONs, nominal route lengths, broader elevation geometry and held road evidence
are unchanged. The duplicated final row remains an exact coincident endpoint;
there is no extra zero-length strip or invented link. The rendering seam uses
one shared tangent and shoulder width; station lookups and rolling grade use
periodic lookup only on these two verified loops. Trainer grade remains virtual.

The existing selector offers optional laps/stop after goal/continue, keyed by
the actual simulated route ID. Running through the line keeps total ride distance,
closes the preceding climb tracker before starting the next lap, and resets the
lap-specific ascent display without losing total ride ascent. At a stop goal the
existing finish dialog is used; there is no auto-save or hardware test here.

## Remaining connection work

A real cross-region connector would require a separately designed fictional
placement and terrain transform, route graph edges, road/grade/clearance checks,
and body-level route runtime integration. Do not infer this from overlapping
local coordinates. French Marmotte turnaround and the ~141 m Bourg closure
need their own route approach/ground design and directional verification.
Roadside source-model additions are visual only and don't release the source
route road elevation or external survey data.
