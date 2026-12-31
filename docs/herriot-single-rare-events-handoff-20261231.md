# Herriot solo encounters

Base .08 8aea89518cf5c275af2e0502670bd2a50bb937c6. No coordinator, graph, version, service worker or public activation changes. Passive grazing is a separate commit in this branch.

The planner requires physical surface, ownership, clearance, sightline and rider-lane probes. Positive lane is right in the travel direction. The caller must project the actual fitted rider pose. Supply mounted wall meshes and original source sites to createHerriotWallPerches. Bird poses use the existing articulated kit.

Playback requires a single free ride and an explicit route and ride ID. Supply live pathClear, viewClear for birds, and passClear for vehicles. Vehicle spawning and predicted despawning require visibleAt to return false. Stop and dispose on pause or mode change. No hook is installed.

The CPU source survey reconstructs the local terrain triangle lattice and road surface and mounts the authored Herriot kit. Its pasture context is inferred from placed sheep within 80 m. Other scene owners and live traffic must still be supplied by the integrator. The source survey currently approves zero events on Swaledale at detail 60 with the left lane setting. Do not activate until the physical rejection causes and a genuinely safe source location are verified.

Run node --test tools/herriot-rare-encounters.test.mjs tools/herriot-passive-graze.test.mjs. The source audit can be run by importing createHerriotRareSource from tools/herriot-rare-source.mjs and passing its result with the single session to planHerriotRareEncounters. GPU verification remains unperformed and requires coordination.
