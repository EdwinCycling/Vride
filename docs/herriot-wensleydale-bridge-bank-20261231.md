# Wensleydale long bridge bank refinement (candidate)

**CPU pass, native release HOLD.** Incremental base `f97219dc`; no owner, road axis, profile, library or planner changes.

The original 20.82m `yorkshire.1940.bridgeRiver` was rejected by the existing berth/grade guard in 11 of 24 independent coarse terrain grids (58–220m, four independent phases); the worst bank sample was 13.20m below the actual road. The original source analytic shelf exists but the fixed fine grid can interpolate the narrow shelf into the coarse depression. This is the same terrain representation problem as the short Swaledale beck, not a bad library model or a reason to weaken the guard.

Reuse the existing cell-aligned micro-patch, selecting a bounded 19m radius and <=0.35m spacing for the long bridge, retaining the short bridge's exact 12m/.5m settings. Parent cell faces are removed only in this rectangle. Every perimeter vertex lies exactly on its original parent triangle; 3m smooth transition, same source shelf and terrain attributes. The normal water channel stays open; no artificial filling or forced placement. Extra micro-patch allocation ranges up to 17,689 vertices across the tested grids (one local terrain draw, no extra material or global resolution increase). New audit field `bankRefinementVertices` makes that cost observable independently of the already existing regional terrain.

Actual unchanged placement guard: 24/24 approvals, bank deficits −0.35 to −0.792m, centre ground 228.447m / water 229.193m. Existing 20.82m library model on near and far LOD: 205 downward contact ray probes per LOD over the actual physical road ribbon and five transverse lines (±2.25m); no missing deck samples and no parapet intersections; separation 0.188–0.197m. Perimeter and centre terrain ray probes verify continuous triangles and <0.025m interpolation discrepancy. Swaledale short-bank regression also tested.

Native gate: test both directions at actual terrain detail, inspect actual library root, bank end XYZ/y and support, five physical lane probes, water/ground and farm owner unchanged; record real screenshot and frame timings. CPU tests alone do not authorize deployment.
