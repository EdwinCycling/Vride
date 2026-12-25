# D902 2307460 observed-deck-only candidate — HOLD

This is deliberately **not** a corrected full road or a rideable bridge mesh. The source route and [point-cloud diagnostics](TELEGRAPHE-LIDAR-BRIDGE-GATES.md) remain unchanged. No road or trainer grade has been altered. The only candidate is the 21.170m raised D902 feature `2307460` (Pont construction `77484`), whose independent labelled class17 observations consistently differ from original photogrammetric road Z by about −2m.

The separate JSON records each of 12 measured sample heights (class17 median, original road Z, difference, point count and p10/p90) at the exact original-road station. It is not a continuous road profile: no new points are interpolated, no mesh or transition ramp is created, and no heights outside this bridge are proposed. All 12 stations have ≥123 class17 points within 1.5m, maximum p10–p90 spread 0.147m, local observed slope 2.08–4.16%, maximum adjacent difference change 0.026m. This coherent, high-density independent deck evidence supports a proposed comparison segment, but does not establish exact tyre contact or survey accuracy. Source XY precision and capture dates still matter.

## Why it cannot be activated

The original source road outside the bridge is not changed. Direct replacement would create approx. 2.07m jump at the first mapped bridge station and 1.99m at the last. The point-cloud deck extends smoothly into the approaches, but no independently certified asphalt alignment covers the full transition to the unchanged road. Class2 ground observations cannot be used to fill the missing road surface. Therefore the explicit continuity gate **fails** and the proposal cannot be interpolated/extrapolated, used as trainer grade, or connected to original geometry until approval and native F/R verification. Do not mask the gap with a synthetic ramp.

The other four mapped bridges and station 5594m remain hold-only evidence: do not infer corrections for partial/absent class17 or at-grade ground discrepancies. The artifact is outside the public product assets. Source attribution and Licence Ouverte 2.0 references are in the preceding audit; independent measured observations come only from the public IGN LiDAR-HD class17 data, not user GPS or private QA.

Reproduce the exact review candidate from the pinned audit JSON:

```text
node tools/derive-telegraphe-bridge-deck-candidate.mjs docs/route-candidates/telegraphe-north-lidar-bridge-gates.json docs/route-candidates/telegraphe-2307460-observed-deck-candidate.json
node --test tools/telegraphe-observed-deck-candidate.test.mjs
```

A different audit snapshot requires a deliberate review. Future acceptance requires independent road-surface/XY evidence across both joins, actual bridge lower clearance and supports, native scene contact and direction checks, then explicit review before any product activation.
