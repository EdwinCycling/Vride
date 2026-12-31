# Swaledale beck — targeted terrain bank refinement candidate

2026-12-31, isolated base `33606f0b`. Native F review in `swaledale-moor-F-3101-complete/proof.json` showed station670 road ribbon y242.239, terrain238.669–238.770 at all five lanes, no `swaledale-beck` root, rejected `bridge banks or grade`. This is a genuine missing bridge/suspension, not an acceptable bridge exception in the surface audit. The original source grade/farm/route geometry are not the cause.

## Exact diagnosis

The library `yorkshire.1940.bridgeBeck` span5.14m, clear width2.841m vs actual road2.75m, grade 0.000321347 (0.032%), valid. Analytic bank at both model road sockets is only −0.082m below source road. The actual regional fine mesh used a fixed 32 subdivisions per coarse cell for this non-urban patch; its narrow abutments can interpolate into channel bed. Reproduced unchanged planner's actual `bridge banks or grade` rejection at independent raster phases: coarse100m/.137 endpoint gap −1.677m, coarse125m/.137 gaps −2.457/−1.565m, coarse220m/.471 −3.166/−3.483m. The guard requires both banks within1.5m of road; source profile and reservation were sound. Previous CPU contact proxy assumed an approved bridge rather than testing real bank triangles and model placement: insufficient.

## Physical correction (not a placement override)

Refine an approximately 24–32m cell-aligned micro-patch only around short bridge banks to ≤0.5m locally. Replace original parent triangles only in that rectangle, interpolate exactly on parent triangle edges and blend over 3m to existing analytic terrain/cut. Same region owner, crossing frame, source water/channel, bridge model, bridge approval guard, farm pads, roads, grades, source stations and all other objects. No forced placement or loosened guard. Adds one terrain draw and approximately 3–5.4k vertices in tested cases, not a high-resolution whole region. Terrain height query and mounted triangles use same refined micro-patch. Existing beck water surface retained; centre bed remains ~−3.54m from road and water−2.8m so the arch remains open.

## CPU acceptance / native gate

- 24 combinations of 58/100/125/150/180/220m coarse terrain and independent x/z phases: unchanged actual planner approved bridge in **all 24**; endpoint gaps worst −0.603m (test requires >−0.7m), no source guard changes; bridge identity is exact `["herriot-swaledale","swaledale-beck"]`, same source model.
- Actual mounted terrain triangles compared by rays around the local patch and perimeter (no holes, <2.5cm height agreement). No artificial land platform under centre.
- Instantiate the approved existing library bridge at actual planner origin, rotation and grade, near/far LOD. At five stations through span and three lane positions per station, road ribbon is supported by actual model deck ray hits for both LODs (30/30), with less than 0.25m deck-to-road skin gap. Masonry abutments extend below reconstructed banks; water still visible through arch. This is native library geometry tested on CPU, not browser rendering proof.
- Next native gate must explicitly log bank endpoint ground/road gaps, `bridgePlan=true`, actual bridge root and its 3D geometry in near/far directions; verify old farm, flock, road axis and no visual terrain seams. The expected terrain gap at channel centre is intentional only if a real approved library deck spans it and bearings meet banks. No production push, GPU or version bump in this branch.
