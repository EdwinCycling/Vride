# Swaledale source regression

Base .26, 85399f3c46909e6268cc31ae0c210865c67c36bb. The original zero-event
survey is superseded by the bounded source pilots already present on main.
The existing .18 bird pilot uses the Dales wall quarter perch, and .21
contains the separately gated Upper Dale collie retreat. Neither authorizes
all routes or all encounter kinds.

The CPU source harness now handles baked bridge textures without a browser
image element. It continues to measure the actual geometry. The new
regression checks the Dales perch and complete same-side flight in both
Swaledale directions at D85, using a fresh source scene per direction.
Expected path length is approximately 33.85 m and road-edge clearance at
least 2.5 m. No terrain, placement, timing or production gate is changed.

Run `node --test tools/herriot-rare-source-regression.test.mjs` and the
existing rare encounter and collie tests. The native acceptance evidence
for the bounded pilots is recorded in the existing bird and collie plans.
Uninterrupted native full-route rides remain unverified. Vehicle visible
exit, pedestrian crossing and additional sites remain HOLD. GPU testing
requires coordination.
