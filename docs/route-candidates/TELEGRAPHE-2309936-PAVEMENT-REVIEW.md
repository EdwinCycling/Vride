# D902 bridge5 (2309936): corroborated pavement, no classified deck — HOLD

Separate narrow source review after [bridge4](TELEGRAPHE-2309859-PARTIAL-DECK-REVIEW.md). Original IGN D902 and native local source remain unchanged. No road-height correction, deck reconstruction, artificial culvert or terrain merge. Source: independent public IGN BD TOPO, LiDAR HD classified points and 1m MNT, BD ORTHO and Ortho-Express; Licence Ouverte v2.0 and source catalogue/attribution in [previous audit](TELEGRAPHE-LIDAR-BRIDGE-GATES.md). Exact public metadata, URLs and snapshot SHA-256 in the JSON.

## Independent pavement observations

Official BDTOPO D902 `2309936`, station 10211.208–10223.009m, separate Pont `construction_lineaire.153582` and natural hydro axis `troncon_hydrographique.2326526`. Expanded 70×70m actual full-detail classified COPC crop contains 203,373 points, including 30,448 class2, **zero class17 and zero class9**, so absence of class17 is not a small-crop sampling accident. This does not imply the mapped bridge is absent or necessarily a culvert; classification/occlusion and small structure remain possible. No observed underside.

Five independently fetched public ortho dates: current BD ORTHO, 2024 Ortho-Express true-ortho, 2022 and 2016–20/2011–15 historic mosaics, exact crop URLs and hashes recorded. The 2022 ortho clearly shows paved hairpin crossing and pre-approach; historical 2011–15 complements the visible post-approach. Small manual interior-mask polygons are digitised over visible pavement at each date (not surveyed footprint; no hidden road boundary guessed). Actual independent class2 points inside union masks and 1.5m of original D902 axis produce 20 contiguous measured stations 10202–10240m at 2m steps; min135 points each, max p10–p90 spread about 0.21m, observed adjacent slope 4.0–8.5%. Across the mapped bridge alone, observed class2 median differs from original road by −0.68 to +0.035m. Surrounding approach residual reaches −1.41m, within declared original source-Z precision 1.5m but not an exact road surface verification. Actual paved XY corroborates these class2 measurements, not class17 deck or structural free height. Keep these observed markers for local visual review; no correction proposed or class2 used as bridge deck.

## Lower crossing separate from surface

Original mapped natural hydro intersection source station10217.687m, original road1436.203m, source water axis1431.585m (source-only difference4.618m; source hydro Z precision1.5m), not clearance. Real independent class2 top at exact intersection (217 points, 1.5m radius) median1435.60m; no class17, no class9. At a separate +6m along hydro axis, 41 lower ground class2 points median1430.93m, about4.67m below observed crossing top **but horizontally displaced**, not vertical free clearance under structure. No actual deck underside data. Fine MNT/source road and observed pavement remain separately reported. Hold actual lower clearance and bridge classification until independent support evidence and native road contact both directions. No artificial terrain/road merge.

## Replay / source licence

```text
python tools/analyse-telegraphe-bridge5-pavement.py <source-folder> docs/route-candidates/telegraphe-north-ign.json docs/route-candidates/telegraphe-north-lidar-bridge-gates.json docs/route-candidates/telegraphe-2309936-pavement-review.json
node --test tools/telegraphe-bridge5-pavement.test.mjs
```

Public IGN source raw ortho, COPC crop and MNT are retained locally and fingerprinted but not shipped. No OSM or private/user source involved in this bridge report. Source-only observation, not a finished bridge/pavement/ride model.
