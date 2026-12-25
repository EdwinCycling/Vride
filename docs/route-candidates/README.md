# Sellaronda / public-source review (25 December 2026)

**Hold: review data only, not a ride or gameplay asset.** The current runtime and existing production geometry are unchanged. This candidate has independently acquired source geometry; no private QA, imported GPX, or synthetic connection is used. It has not been browser-ridden and must not be activated until actual roadway elevation, structure clearances, grade smoothing, terrain/road contact, visuals, reverse navigation and public build/attribution are accepted.

## What the proof established

A complete source-backed ring from Corvara via Gardena, Sella, Pordoi and Campolongo, and the legal opposite direction, using actual source nodes and directed adjacency. CCW 51.598 km versus CW 51.514 km; lane differences at roundabouts are preserved instead of blindly reversing arrays. Both lines are simple in longitude/latitude, with exact lap closure and no repeated node other than the endpoint. All four pass nodes are exact road nodes (0m marker gap). The official event [Sellaronda Bike Day course](https://www.sellarondabikeday.com/course_en.html) references these roads and passes, but describes its event-specific 53 km/1,650 m course. We do not copy any event geometry or claim its altitude total.

Two source gaps were fixed by fetching real unreferenced road segments: the bridge/link at Corvara (37m originally disconnected) and short tunnel roads east of Pordoi (278m originally disconnected). No nearest-point bridge or interpolated geographic road connection is used. 21 distinct tagged bridge/tunnel/layer ways (25 edges in each direction) are an explicit hold, not terrain-conforming road elevation.

The 10m official TINITALY ground raster covers all 3,598 unique road nodes, no nodata, via 2,804 exact raster cells. All 4 pass ground samples are within ~4m of independently tagged OSM summit elevations; this is corroboration only. Ground range 1,521–2,247m; raw positive differences ~2,440m are noisy ground raster sums, explicitly **not** ride climbing meters. Road deck height/bridge and tunnel surfaces are NOT known. Bolzano and Trento roads corroborate 2,820/3,598 nodes within 15m (78.4%); 2,822 within 30m. Veneto's official endpoint did not return data in the bounded query; the rest of the ring has full original OSM topology, not independently confirmed provincial geometry. 17 official Bolzano bridge records lie within 20m of tagged OSM bridges; no vertical deck heights are published in these records. No route elevation, grading, road surface contact or driving quality inferred from this result.

Village markers are exact source map nodes rather than guessed points on pavement: Corvara, Colfosco, Arabba, Plan de Gralba, Pian de Frataces and nearby hamlets, with measured offsets. Marker-to-road distances represent proximity, not proposed roadside placement.

## Source offer and provenance

- `sellaronda-osm-source.json`: **OpenStreetMap contributors**, ODbL 1.0, https://www.openstreetmap.org/copyright and https://opendatacommons.org/licenses/odbl/1-0/. The complete original selected ways, including every original node of each way, relevant map marker nodes and original tags are included as a separate source database. This is the machine-readable source offer for the selected route. `sellaronda-candidate.json` and source-derived OSM marker adjacency/checks share the same ODbL 1.0 terms; any future runtime use needs visible attribution, source offer and applicable share-alike handling, reviewed before release. Software code, separately acquired licensed official data, and independent terrain are not relicensed as ODbL. Original source query timestamps + SHA-256 are in the source JSON. Source public Overpass endpoint: `https://overpass-api.de/api/interpreter` (GET, data= each query below):

```overpass
[out:json][timeout:35];(way[highway][ref~"(SS|SR|SP) ?(48|242|243|244)$"](46.43,11.65,46.60,11.94););out body;>;out skel qt;
[out:json][timeout:35];(way[highway~"^(primary|primary_link|secondary|secondary_link)$"](46.544,11.865,46.559,11.887);node[mountain_pass](46.47,11.75,46.56,11.91);node[place~"^(town|village|hamlet)$"](46.47,11.75,46.56,11.91););out body;>;out skel qt;
[out:json][timeout:35];(way[highway~"^(primary|primary_link|secondary|secondary_link)$"](46.5509,11.8622,46.5523,11.8636);way[highway~"^(primary|primary_link|secondary|secondary_link)$"](46.4805,11.817,46.485,11.823););out body;>;out skel qt;
```

- `sellaronda-ground-cells.json`: **TINITALY 1.1**, Tarquini S., I. Isola, M. Favalli, A. Battistini, G. Dotta (2023), doi [10.13127/tinitaly/1.1](https://doi.org/10.13127/tinitaly/1.1). License [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); source https://tinitaly.pi.ingv.it/Download_Area1_1.html and actual WCS GET URL in artifact. Sparse raw raster cell values indexed only by row, col; separate from ODbL roads, not a road height model. Source EPSG:32632, 10m grid, 1223 x 988. No artificial terrain, interpolation or smoothing.
- Official Autonomous Province Bolzano: [transport network query elements](https://data.civis.bz.it/dataset/elementi-della-rete-di-trasporto-per-linterrogazione), CC0. Public WFS `https://geoservices1.civis.bz.it/geoserver/ows` (service=WFS,version=1.0.0,request=GetFeature,typeName=p_bz-TransportNetwork:LinksSequences-Queryable,outputFormat=application/json,srsName=EPSG:4326,bbox=11.75,46.47,11.89,46.56,EPSG:4326). This response has 2-D geometry (4 decimal longitude/latitude coordinates); not a road-Z source. Same query but `typeName=p_bz-TransportNetwork:Infrastructures-RoadBridges` for [road bridges](https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz%3ATransportNetwork%3AInfrastructures-RoadBridges), CC0. Raw records not copied; only safe structure metadata and proximity results. Images/asset URLs intentionally excluded.
- Official Autonomous Province Trento: [PAT road management](https://geodati.gov.it/geoportale/visualizzazione-metadati/scheda-metadati?metadataid=p_TN:96cc87aa-1c0f-4561-9400-77e239efb2d8), CC BY 4.0, actual source [ZIP](https://siatservices.provincia.tn.it/idt/vector/p_TN_96cc87aa-1c0f-4561-9400-77e239efb2d8.zip), GeoPackage viabilita_gestione_pat.gpkg, table viabilita_gestione_pat_v, EPSG25832 2-D. Attribution Provincia autonoma di Trento / SIAT. Approx 10m positional accuracy per metadata. For official proximity, select SS 48, SS 242, SS 243; no unverified fake official line.
- Veneto source catalog [ElementoStradale](https://idt2.regione.veneto.it/geoportal/catalog/search/resource/details.page?uuid=r_veneto:c01070240012_ElementoStradale), IODL 2.0 metadata, WFS data retrieval timed out; no use/redistribution of unseen geometry.

## Reproduction and tests

Python 3 + pyproj, shapely, rasterio. Offline test from the included source offer (no network needed): `python tools/sellaronda_source_proof_test.py`. To regenerate from raw downloaded sources, save queries as osm-roads.json, osm-junctions.json and osm-missing.json; save WCS TIFF as tin-sella.tif, described WFS files as bz-roads.json and bz-bridges.json, extract PAT GeoPackage as viabilita_gestione_pat.gpkg. Then run:

```
python tools/sellaronda_source_proof.py --raw <raw-directory> --out docs/route-candidates
python tools/sellaronda_official_proof.py --raw <raw-directory> --out docs/route-candidates
python tools/sellaronda_source_proof_test.py
```

Raw source ZIP/GPKG, public WFS full bridge response and TIFF remain outside repository. Committed docs are not copied by `tools/build-netlify.cjs`. Do not copy any raw bridge attributes, private source data, or this review candidate into a public build. Browser and visual gate intentionally remain open; no production or route activation requested.

## Distribution notice (review database only)

The machine-readable ODbL source and derived database are distributed together: [selected original OSM ways and nodes](sellaronda-osm-source.json), [complete directed route candidate](sellaronda-candidate.json), and [corroborating results](sellaronda-source-check.json). The latter includes OSM-derived marker/structure results, licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), and separately attributed official terrain/road observations under their respective source terms. Any future public distribution must not impose additional terms or technological restrictions on the ODbL database. The source offer does not cover future additions or the unrelated private route graph: if a derived database is later used publicly, supply the whole then-current derived database or its complete alterations, free of charge online, and include visible attribution where the route is used.

The separately stored [TINITALY ground cells](sellaronda-ground-cells.json) are a sparse extraction of unaltered raster values (not a roadway profile). Required attribution: Tarquini S., I. Isola, M. Favalli, A. Battistini, G. Dotta (2023), TINITALY, a digital elevation model of Italy with a 10 meters cell size (Version 1.1), Istituto Nazionale di Geofisica e Vulcanologia (INGV), [doi:10.13127/tinitaly/1.1](https://doi.org/10.13127/tinitaly/1.1), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
