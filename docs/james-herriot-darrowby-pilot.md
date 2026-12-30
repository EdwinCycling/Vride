# Darrowby pilot – connected 1940 village

**Private review candidate, not published.** Base `17beb632` (PR 31). Darrowby is fictional; these are authored vRide stations, not surveyed Yorkshire geography. The existing physical main road, elevation, route graph and ordering remain untouched.

## Site plan

- 24 distinct new building lots along source edge `herriot-dales-road` at 80–444 m, 12 per side. The existing Drovers pub (125 m), market square (280 m), Skeldale surgery (330 m) and cars remain. The local visual progression is sparse cottages → terraced street and corner houses → market/surgery → wider setbacks and two field barns. Front doors face the actual source road. Model variants are fixed per anchor; opposite directions and repeat laps retain physical IDs and seeds.
- Two visible short side lanes at canonical stations 179 and 271 m on the opposite side, with existing `drive` and `setts` library panels plus continuous stone/gravel ground into their back yards. These are non-ridable village forecourts; no invented ride branch or changed main asphalt. Independent road and water clearance apply to every panel.
- 9 garden/frontage walls are generated using the existing shared terrain-following wall path and exact source stations, not fixed copies. WallT, hedge, shrub, birch and produce-yard placements are candidates using original Astra asset IDs. No duplicate geometry or new model family. The existing square contains the church tower and shops/stalls; a full church nave is not present in the existing library and is not claimed.
- `james-herriot-darrowby-plan.mjs` stores explicit source coordinates and fixed identities. `james-herriot-pads.mjs` provides physical foundations, each front entrance grading to its own verge, and the continuous paving influence. `james-herriot-water.mjs` preserves coarse-cell boundaries and refines only the Darrowby ground patch (1.35 m maximum grid spacing at low/high coarse resolution). Cached frames and nearby tests bound per-vertex work. `herriot-placement.mjs` uses the existing ObjectIndex, actual measured footprint and road/terrain/water/sight checks; reserves validated entrances so later decor cannot close them. No resident, stream implementation, version or service worker changes.

## CPU checkpoint and known limitations

- Actual triangulated terrain builder exercised at 58 m and 125 m coarse cell sizes; all 24 new building pads accepted on both. Fine patch 93,096 / 208,507 vertices, one regional patch. Actual eligible groups 52 / 51 of 54; safe skips include produce yard (ground slope), shrub (reservation) and one low-detail lane mouth panel (terrain relief). The square already contains market accessories and the lane ground remains continuous. Rejection stays fail-closed. No forced complete coverage.
- Accepted objects have shared reservation non-overlap, footprint road clearance, foundation height contact and stable IDs/variants under reversed input. Original rural earthworks slope and approach tests remain green.
- Native Chrome ride-view proof is still required: actual rider view both directions at 95–155 m pub/entrance, 175–215 m row and pub-side lane, 240–315 m market and opposite lane, 325–390 m surgery/outskirts. Inspect low/high detail, both directions, actual mesh ground contact, first/second lap stable physical IDs, vegetation and access conflicts, scene loading time and p95 rendering. No claim of graphical 9/10 or native acceptance until this is reviewed. Preserve historical palette; no modern signs or sponsor objects added in normal rides.

```
node --test tools/herriot-placement.test.mjs tools/james-herriot-world.test.mjs
node tools/build-netlify.cjs
```
