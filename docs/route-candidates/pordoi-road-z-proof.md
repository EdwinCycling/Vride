# Pordoi: measured at-grade road-surface candidate (bounded local source proof)

**Review-only. No route activation or public build changes.** This is a conservative measured road-corridor experiment based on official open data, not a certified surveyed road profile. No bridge or tunnel height has been interpolated. The four-pass OSM topology is unchanged.

## What was actually measured

One actual Trento LiDAR tile (`5h715551520`, EPSG:25832 E715500–716000 / N5152000–5152500, 500×500m), plus its actual PAT DTM 0.5m grid, downloaded together via the official public STEM portal. Archive 4,355,045 bytes; LAZ 2,555,425 bytes, 1,111,647 actual returns. Among those: class 1 unclassified 660,147; class 2 ground 433,993; class 6 building 17,476; class 7 noise 31. No explicit roadway or bridge-deck class; never treat arbitrary returns as road by default.

The 2015 official PAT orthophoto WMS layer was rendered locally at 1000×1000 pixels with the exact source OSM centerline (red) and PAT SS48 survey axis (cyan). At the west edge of this tile the lines align with visible unobstructed paved road. The east portion of the image is blank at the provincial boundary; no visual acceptance there. The tile contains 527.330m of the ring but only a 90m review window, stations 10–100m on the 526.768m longer ring segment, is considered. It is isolated from mapped structures. Visible asphalt central strip approximately ±1.2m, no visual bridge or building conflict. The screenshot is not embedded or redistributed because exact orthophoto redistribution terms have not been independently pinned. Reproduction WMS URL below.

At ten 10m-spaced cross-sections, each with a 2.5m long × 2.4m wide central review strip and nine cross-section bins (offsets ±7m), sample only actual measured class-2 returns. For a candidate height require at least 5 sampled returns, PAT road line within 3m, mapped structure distance ≥15m, IQR ≤0.35m, full spread ≤0.75m. No points are adjusted, resampled, synthesized, or blended; the median is a statistic, not an actual individual return. Independent DTM values retained only as ground cells, never bridge/deck data. Actual result:

| Tile-segment station | Class 2 central points | PAT road axis gap | Observed central Z spread | Candidate median orthometric Z |
|---:|---:|---:|---:|---:|
| 10m | 12 | 1.012m | 0.18m | 2221.056m |
| 20m | 8 | 0.988m | 0.22m | 2221.731m |
| 30m | 12 | 0.997m | 0.14m | 2222.446m |
| 40m | 5 | 1.006m | 0.17m | 2223.026m |
| 50m | 11 | 1.015m | 0.24m | 2223.846m |
| 60m | 8 | 0.892m | 0.24m | 2224.576m |
| 70m | 11 | 1.018m | 0.33m | 2225.266m |
| 80m | 16 | 0.504m | 0.32m | 2225.916m |
| 90m | 5 | 0.302m | 0.09m | 2226.616m |
| 100m | 9 | 0.065m | 0.16m | 2227.496m |

428 selected original raw-int LAS ground point records, source ordinal, scales and offsets are included as a separate CC BY 4.0 sample offer. Precision metadata: ±25cm vertical at 95% confidence, ±50cm planimetric, ETRF2000/ETRS89, orthometric ITALGEO2005. These are survey accuracy values, not certified candidate roadway elevation accuracy. OSM/PAT XY association and possible terrain class ambiguity are additional uncertainty. 90m sample window is **not** a continuous roadway profile; no grade-derived trainer commands or climbs have been inferred. All remaining 51.508km (approx), and all 21 source bridge/tunnel/layer ways remain unsupported for road-Z, not assigned ground values.

## Sources and public access

- Provincia Autonoma di Trento / Servizio Geologico, [official LiDAR downloads](https://www.provincia.tn.it/en/News/Insights/Lidar-survey-of-the-territory-of-the-Province-of-Trento). Exact raw metadata `p_TN:427eccce-b315-4316-adc6-c99ac2324c96`, [RNDT lookup](https://geodati.gov.it/geoportale/visualizzazione-metadati/scheda-metadati?metadataid=p_TN%3A427eccce-b315-4316-adc6-c99ac2324c96), independently retrieved using actual official CSW endpoint `https://siatservices.provincia.tn.it/geonetwork/srv/eng/csw` (`GetRecords`, version 2.0.2, CQL `dc:title LIKE '%LiDAR dato grezzo%'`). Metadata explicitly states **CC BY 4.0**, orthometric ITALGEO2005 and survey accuracy. [DTM metadata](https://geodati.gov.it/geoportal-catalog/rest/metadata/item/p_TN%3A79c6cdf0-c73a-46ba-870c-704bf4e27ac3/html), CC BY 4.0.
- Public [STEM portal](https://siat.provincia.tn.it/stem/) WFS GetFeature (`https://siat.provincia.tn.it/geoserver/wfs`, service=WFS/version=1.0.0, request=GetFeature, typeName=`stem:inqlid2014_laz` or `stem:inqlid2014_dtm_asc`, outputFormat=application/json, srsName=EPSG:25832, bbox=`711700,5151000,716700,5155500,EPSG:25832`, maxFeatures=150). Select tile `n_tavola=5h715551520` from these records; use public portal download selector. The portal's published download action assembles the selected LAZ+DTM files (no arbitrary paths, no credentials required). Never publish per-download tokens. Raw local archive and tile files remain outside repository.
- Orthophoto 2015 PAT source visual only: `https://siat.provincia.tn.it/geoserver/wms?service=WMS&version=1.1.1&request=GetMap&layers=stem%3Aecw-rgb-2015&styles=&srs=EPSG%3A25832&bbox=715500%2C5152000%2C716000%2C5152500&width=1000&height=1000&format=image%2Fpng`. Verified actual WMS PNG, no external geocoding/route content. Visual only, not incorporated into or copied into source proof.
- PAT SS48 road centerline: Provincia autonoma di Trento / SIAT, CC BY4.0, source [PAT roads](https://geodati.gov.it/geoportale/visualizzazione-metadati/scheda-metadati?metadataid=p_TN:96cc87aa-1c0f-4561-9400-77e239efb2d8), downloaded GPKG described in `README.md`. Exact public OSM source offer/ODbL attribution remains separate, not modified.

## Other provincial-source investigations and blockers

- Bolzano CC0 [Solar Tirol 2013](https://data.civis.bz.it/dataset/copertura-nuvola-lidar-solar-tirol-2013) and [Dolomiti 2010](https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz%3AGeographicalGrids%3ALIDAR-PointCloudCoverage-2010Dolomites) WFS coverage polygons actually returned. These are coverage polygons, **not points**; bounded geographic point-cloud tile retrieval not established here. Dolomiti 2010 coverage bounds south edge 46.5502 north of Gardena summit 46.549819; do not assume pass coverage. Solar Tirol 2013 footprint corresponds to selected valley tracks, not complete route. Existing public Gardena alignment retains its source-derived 2D and native visual geometry; no road-Z inferred from its 2.5m DTM.
- Bolzano official native EPSG25832 LinksSequences-Queryable response has centimetre XY precision but only 2D coordinate tuples, despite metadata length_3D; cannot substitute for measured Z. INSPIRE [Vehicle Traffic Area](https://data.civis.bz.it/dataset/inspire-area-di-circolazione-di-veicoli-vehicle-traffic-area) and RoadLink, RoadArea WFS queries for Gardena returned zero records in bounded EPSG25832 and EPSG4326 selections. No authoritative road polygon was obtained there. Bolzano bridge records corroborate actual structure proximity in earlier proof, no deck Z. Tunnel inventory returned zero in route-region BBOX. Veneto's official road endpoint timed out earlier, and [Veneto's published harmonized LiDAR DTM](https://idt2.regione.veneto.it/nuovo-dtm-derivato-da-dati-lidar/) is 5m ground model, not road deck height; no LAZ data obtained for Veneto here.
- Trento's Campolongo 2011 raw dataset refers to the Campolongo locality in Pinè, not Sellaronda's Passo Campolongo. Do not mix it into this route.

## Reproduction/test

Dependencies: Python 3, laspy + lazrs, numpy, rasterio, shapely, pyproj. After downloading the exact sources above to `<raw>` (files `5h715551520.laz`, extracted `5h715551520_DTM.asc`, `pordoi-ortho.png`, `viabilita_gestione_pat.gpkg`):

```
python tools/sellaronda_pordoi_lidar_proof.py --raw <raw> --out docs/route-candidates
python tools/sellaronda_pordoi_lidar_proof_test.py
```

The offline verification recalculates candidate heights and sample membership from original integer LAS points; this is auditability, not gameplay verification. No source or candidate is shipped by the Netlify allowlisted public build. Browser/native ride and road/terrain contact quality remain separate explicit gates.
