# vRide Mobile Companion concept

## Goal

Create the first reviewable `/remote` screen for a phone mounted on an indoor bike while vRide runs on a desktop. This is an interactive UI concept with fictional values, not a paired or connected product feature.

## Visual direction

Mobile-first portrait bike computer. Use a deep navy/charcoal background, high contrast off-white text, mint green for active state, amber for pause, and red for ending a ride. Make duration and power prominent, use tabular numerals, and avoid generic SaaS cards. Follow the supplied dark controller references. Use local/system fonts and no network-loaded imagery, fonts, or libraries.

## Screen content

- Header: “vRide REMOTE” and persistent “DEMO · niet verbonden”.
- Fictional duration `00:42:18`.
- Four large metrics: `32,4 km/h`, `218 W`, `148 bpm`, `22,8 km`.
- Junction card: “Kruispunt over 150 m” with large Links / Rechtdoor / Rechts choices.
- Pause, Start/Hervat, and red Rit beëindigen with a confirmation dialog.
- Smaller audio, camera, map, and settings actions explain that they belong to a later phase.
- Screen-awake action requests Wake Lock only on a user gesture, and reports unsupported or denied states honestly.
- Clear text that controls affect this local demo only.

## Interaction and accessibility

- Pause/resume toggles local demo state. Direction choice is visibly selected and announced.
- End requires confirmation; cancel leaves the preview active.
- Show browser network online/offline status without claiming a desktop is connected.
- Touch targets at least 56 px; semantic buttons, visible focus, accessible live announcements, reduced-motion support, safe-area padding, and no horizontal scrolling at narrow iPhone widths.

## Output

Application files: `remote.html`, `assets/companion-controller.css`, `assets/companion-controller.js`. Do not add dependencies, a live transport, account flow, deployment config, or production connection. Keep all values fictional and the disconnected state explicit.

