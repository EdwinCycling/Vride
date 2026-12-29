# Source-confirmed SS243 open-road roofs — Gardena–Sella

Parent 1.20261229.20 / 46c037a3. CPU audit of 32 real SIM route variants at detail85, then all 40 Sella route/climb/combination packages. France already has explicit named IGN/OSM tunnel guard (unconfirmed legacy roofs suppressed) and D1091 dedicated source owner; coast has zero automatic roof runs. No change to them. Remaining full Sella depth-only roofs are SS243:
- F10639.29–10671.38m, 4 spans; R40787.77–40827.83m, 5.
- F10983.87–11080.05m, 12; R40387.14–40483.29m, 12.
- Matching Gardena–Sella sector F1532.61–1572.59m, 1876.78–1996.67m and 2044.68–2092.72m; R9517.06–9557.04m, 9092.98–9212.87m and 8996.93–9044.97m (26 spans each, including old SS243 731501 omission). 17 further matching climb/combination packages exact IDs enumerated in module, total 21. Across these instances 527 roof spans are removed; this is not 527 distinct physical places.

## Source and scope

Provincia Autonoma di Bolzano TransportNetwork CC0 exact public WFS archive 25 Dec 2026: [source WFS](https://geoservices1.civis.bz.it/geoserver/p_bz-TransportNetwork/ows); source features 731501 (LOCATION=-1 ordinary SS243), 786165 (LOCATION=1 bridge 3.776m), 663299 (ordinary SS243 71.852m), 657559 (bridge 5.060m), 723686 (ordinary SS243). Exact shared endpoint connectivity, all tunnel illuminated/ventilated fields null. Source SHA256 63c318d1e8991a5b92619630d982e331e1fbc47e9611e6074d64d88f3599a3a0. Independent BZ Infrastructures-RoadBridges records 4048664 and 4048785 co-located at those two short bridge links (archive SHA256 e81d5316d8f62c9ec693eccf966086238c9f5c6d1c550ffa209affcb74c9207f); regional tunnel inventory no features (SHA256 a57a50c81a507eb18f8f5a636250948ba6bac426a5b44ae401dbca1bf11141df). OSM way 1421409018 ordinary highway SS243 asphalt lanes 2, no tunnel or covered bridge tag, corroboration only, no OSM coordinates included. Independent 2023 BZ ortho confirms open road on first run; second is in mountain shadow, no precise visible claim. Only exact source coordinate excerpts from CC0 road links retained, no images included. Attribution in live credit.

Three geographic windows, exact audited IDs and matching EPSG25832 [716527.4756763623,5155429.7860590685], each short span <=12m, strict continuous <=2m bound and 5m source interior inset. No blanket tunnel removal. Source-matched roof span maxima <=1.482m at detail85. New guard union with unchanged existing BZ and Veneto Campolongo protections; independent synthetic-only QA opt-out qaGardenaOpenRoof=off; normal on. Only existing automatic roof/shelter suppressed; no change to ground, cut, lane, actual existing bridge geometry, weather mechanics, elevation or grade.

The two short real bridges are **not separately modeled by the existing virtual bridge classifier** at these exact source coordinates (full F nearest three virtual bridge flags at each all zero). This candidate does not invent bridge decks, does not remove existing simulated bridges elsewhere, and does not claim surveyed road elevation. Native tests should check exact source bridge location road contact and current scene geometry preserved. Dedicated source bridge modeling remains follow-up.

## CPU proof

23/23 new tests pass, actual detail85 render rows across all 21 matching IDs: 527 instance spans removed. Full F16→0 remaining roofs, R17→0, both sector26→0; all other shelter bits unchanged. Full + sectors mounted nonroof mesh / normals / instance buffers exact hash equality, retained roof triangle subset, bridge geometry matrices hash-identical 107 slabs full F/R, 69 sector F/R (elsewhere). Existing Campolongo and historical SS243 regressions 14/14 pass. Native normal-camera proof required before release.

## Deferred duplicate Campolongo variants (no physical change here)

17 other catalogue IDs still have the same two already-proven Campolongo roof runs because .20 guard allowlist covers only four IDs. Separate CPU audit finds exactly 12 spans per additional route, 204 instances; all pass existing Veneto source longitudinal/inset/continuous guard, maximum 4.258m <=4.5m. All physically identical to the already fixed .20 scope, no new source geometry necessary. Keep separate for next release:
- sim-combo-sella-sella-pordoi-campolongo
- sim-combo-sella-sella-pordoi-campolongo-return
- sim-combo-sella-pordoi-campolongo-gardena
- sim-combo-sella-pordoi-campolongo-gardena-return
- sim-combo-sella-gardena-sella-pordoi-campolongo
- sim-combo-sella-gardena-sella-pordoi-campolongo-return
- sim-combo-sella-sella-pordoi-campolongo-gardena
- sim-combo-sella-sella-pordoi-campolongo-gardena-return
- sim-combo-sella-pordoi-campolongo-gardena-sella
- sim-combo-sella-pordoi-campolongo-gardena-sella-return
- sim-combo-sella-sella-pordoi-campolongo-gardena-sella
- sim-combo-sella-sella-pordoi-campolongo-gardena-sella-return
- sim-combo-sella-pordoi-campolongo-gardena-sella-pordoi
- sim-combo-sella-pordoi-campolongo-gardena-sella-pordoi-return
- sim-combo-sella-campolongo-gardena-sella-pordoi-campolongo
- sim-combo-sella-campolongo-gardena-sella-pordoi-campolongo-return
- sim-sella-pass-pordoi-campolongo-forward
