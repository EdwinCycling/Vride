# Huez far-context source-relative terrain inventory — 26 December 2026

Source-only candidate, no runtime mount. Public IGN LiDAR-HD bare-earth 8m WMS grid, Lambert-93 bounds `[936200,6442660,944200,6450660]`, 8×8km, exact source SHA256 `1a201bbeaefd9888cb3cbff8bdf8ba37aa6c3049145090e6e08cba6e80667a4b`. [Source WMS request](https://data.geopf.fr/wms-r/wms?service=WMS&version=1.3.0&request=GetMap&layers=IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93&styles=&crs=EPSG%3A2154&format=image%2Fx-bil%3Bbits%3D32&bbox=936200%2C6442660%2C944200%2C6450660&width=1000&height=1000). IGN LiDAR HD / BD TOPO, Licence Ouverte 2.0, https://www.etalab.gouv.fr/licence-ouverte-open-licence/. Raw source rasters and WFS feature geometry remain in local source inventory, not this repo. Existing public local ortho reference (Huez Bend 7/village) is visual context only, not a texture.

Twenty bounded official BD TOPO queries cover the 4 source 4×4km quadrants, each padded 15m, with five feature classes (hydrographic surfaces/lines, buildings, construction lines/points). All 20 returned exact `numberMatched==numberReturned==len(features)` and no rate-limit. 5,479 entries (overlapping query windows), 5,280 deduplicated features. Protect every 16m sample-grid cell intersecting the mapped feature geometry buffered 8m. 38,682 protected cells. Source URLs/SHAs and complete count metadata in source packet. Strict missing/out-of-source and protected-rect adapter also expands one sample cell.

Packet 501×501 samples on 16m grid, only decimetre differences from an unrecorded reference median, no source-absolute elevation, source road or native data. 721,572 bytes; SHA256 `3396401e26e0cb08ca941f325c34b78f42dab4b93c6eac65c1a5aa804974ac54`. Offline generator `tools/build-simulated-huez-far-relative-terrain-source.py`. Source adapter `assets/simulated-huez-far-relative-source.mjs` supports exact local horizontal relative sampling and fail-closed cell exclusion.

## Actual virtual route source fit (analytical, no browser/visual claim)

- Classic Huez forward 14.65069km / 14.65069km covered; reverse 14.71079km / 14.71079km covered.
- Marmotte via Glandon F/R 25.11593km total within source bounds (roughly early valley 0–7.335km and finish 157.879–175.236km; a small 0.424km intermediate segment also in extent).
- Marmotte via Croix F/R 25.11598km (similar shared regions).
- Actual d75 resampled 619-grid, exact whole-cell road distance 40–600m: classic F 2,023 possible cells, 1,109 mapped-source protected, 914 remain; R2,027/1,111/916. Full Marmotte via either variant4,299 possible/2,551 protected/1,748 remain. **Before actual cut, physical support and current representative water guards**, not an activated terrain plan.
- Geographic source bounds are disjoint from Glandon N source 30 tiles (Huez maxE944200 vs Glandon minE948000; Huez maxN6450660 vs Glandon minN6464000). No terrain ownership overlap. Six pure source/coverage tests PASS.

## Next implementation/verification gate

Reuse the connected relative terrain engine after the full Glandon candidate is accepted, not a duplicate authored hill engine. Keep individual source/quality budgets and global combined budget for full Marmotte; exact cut/road distance, representative lake/river extent, every source-protected cell and source-owned structures must stay original. Feed same fine sampler into all scenery roots, remove exact covered coarse triangles and mount spatial chunks with globally shared interior normals, taper only exterior/holes. No absolute source height import or road/profile change. Actual normal saddle A/B and motion F/R, terrain/coarse overlap, root/water/contact checks required before any mount is accepted. No claim photoreal or route 9/10 from source inventory alone.
