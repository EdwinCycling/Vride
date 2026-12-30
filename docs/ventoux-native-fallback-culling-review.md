# Ventoux: scoped native vineyard/vegetation fallback culling

This release changes only fallback instance batching for non-registered coarse
native tile lists of at least 1,000 instances. The 500 m world-anchored buckets
use the original model geometry, material, transform, colour and count.
Registered/near trees and small fallback lists retain original behaviour.
Route, elevation, land-use, DEM, village, landmarks and physical road data are
unchanged.

## Exact native evidence

Ordinary Bédoin TT chooser, synthetic trainer, native renderer on Windows
(4.090 km; same station and 30 settled tiles). Test A was reconstructed in
the same browser from the exact previous whole-list instancing formula; B used
the actual candidate partitions; A again restored whole-list visibility.
Both alternatives contained the same 141,971 native fallback matrix/colour
instances, with zero mismatches; all 714,765 context woodland instances were
unchanged. The exact pre-change public build was separately rendered and its
25,520,972 triangles / 3,015 draws matched both same-session A passes.
Candidate B reduces these to 24,394,236 triangles / 3,024 draw calls
(4.4% fewer triangles; +9 calls); rotated view separately reduced 22,754,285
to 20,783,173 triangles at identical 2,160 calls.

| Detail | Frames per phase | A/B/A mean frame ms | A/B/A p95 ms | A/B/A frames >50 ms |
| --- | ---: | --- | --- | --- |
| High 85 | 120 | 34.60 / 30.29 / 36.82 | 83.4 / 83.3 / 83.3 | 18 / 13 / 18 |
| Low 35 | 120 | 38.07 / 35.01 / 48.08 | 83.4 / 66.7 / 83.4 | 30 / 15 / 41 |

Mean improved 15.2% high and 18.7% low relative to the average A runs; the
low B p99 was 149.9 ms versus 100/133.4 ms, so this is not a guarantee of
uniform tail latency or a full route performance score. No browser errors.
Native image comparisons forward and rotated showed no discernible change
to vineyards, woodland, road and ground silhouettes. A separate actual
20.066 m resume run passed all 12 native asphalt contact probes and bicycle
fit checks; pre-existing host/native surface offset is unchanged.

The prior blanket 1 km context-cell partition experiment remains HOLD, not
included. Native terrain streaming/LOD hysteresis, full route appearance and
further actor/landmark reviews are separate work. Evidence is representative
station/window proof, not a full ride or a 9/10 graphic quality claim.
