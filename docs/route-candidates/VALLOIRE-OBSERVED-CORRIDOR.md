# Valloire D902 source seam, Pont de la Borge and directed reverse (HOLD)

Independent actual IGN BD TOPO 3.5, 1m LiDAR-HD MNT, classified COPC, current BD ORTHO and 2024 ORTHO EXPRESS imagery. Attribution IGN 25 December 2026 UTC, [Licence Ouverte v2.0](https://github.com/etalab/Licence-Ouverte/blob/master/LO.md), [classified points](https://www.data.gouv.fr/datasets/nuages-de-points-lidar-hd), [fine MNT](https://www.data.gouv.fr/datasets/mnt-lidar-hd), [BD ORTHO](https://www.data.gouv.fr/datasets/bd-ortho-r), [Ortho-Express](https://www.data.gouv.fr/datasets/ortho-express). Raw imagery/COPC/municipal PDF not included. No private source, no original geometry or source Z altered.

## Exact mismatch and top-of-road observations

The 16m grid's worst original-minus-ground -14.35m at 5447.789m falls to -1.81m against the real 1m grid (1429.7085m ground vs 1427.9m original road). At the XY-identical 5444.514m seam, source GPS 1429.1m and next photogrammetry 1426.6m disagree by 2.5m, both declared 1.5m Z precision. Independent class2 observations within 1.5m at that seam have median 1429.38m, closer to GPS. The 2024 ortho visually confirms road corridor, with vehicles/shadow at the curve. Class2 is classified ground, not automatically pavement.

Separate observed top-of-road candidate consists of 39 stations 5418–5494m at 2m spacing, radius 0.8m, class2 on approaches and class17 on bridge 5460–5478m. All have >=29 points and p90-p10 <=0.21m. Adjacent observed median slopes are 3.5–9.25%, no synthetic zero-distance jump. At 5444m (GPS side) observed 1429.33m; 5446m (photogrammetry side) 1429.51m. At 5458m both classes are present; class2 1430.21m and class17 1430.24m. Adjacent 5460m class17 1430.31m. At 5478m class17 1431.08m and 5480m class2 1431.18m. This coherent observed surface supports a possible measured alternative profile, not a released riding profile. Its exact end joins, local pavement/shadows and support still need review.

Exact official bridge is `construction_lineaire.912962` Pont de la Borge, road edge `2310188`, matching original mapped endpoints; underlying `troncon_hydrographique.2748651` is La Valloirette and has a fictive centreline. Hydro Z does not prove a measured underdeck point. Actual underdeck clearance, structural support, remaining seam/bridge gates and native scene still HOLD. Distinct from nearby mapped Passerelle `895811`.

## Official traffic direction confirmation

[Municipal decree 004-2026](https://www.mairie-valloire.fr/InfoliveDocuments/004-2026_arrete_permanent_stationnement_circulation.pdf), signed 21 January 2026, supersedes earlier municipal traffic orders (art.10). Direct inspection of scanned official pages: art.5.6 pp20–21 confirms central Rue des Grandes Alpes one-way towards Les Verneys, Avenue de la Vallee d'Or toward Telegraphe, and Rue de la Setaz from the avenue towards RD902. This independently corroborates our exact nine directed local road edges in the reverse candidate. Article 5.9 p23 identifies adjacent pedestrian paths separately; art.5.10 p24 identifies a designated cycling road elsewhere. Article 6 p24 permits temporary event closures of the avenue. This is general direction confirmation, not a live outdoor access guarantee or turn-by-turn legal certification. Reverse remains unreleased pending actual surface geometry/joins and native route QA.

Reproduce compact measurements (raw pinned source snapshots outside Git; requires NumPy):

```text
python tools/build-valloire-observed-corridor.py <galibier-public-sources> docs/route-candidates/galibier-north-ign-topology.json docs/route-candidates/valloire-observed-corridor.json
node --test tools/valloire-observed-corridor.test.mjs
```

The `lidar-index` metadata entry preserves the exact public URL and SHA-256, but its exact retrieval timestamp was not recorded. Other Valloire acquisition jobs are individually timestamped; do not infer an exact timestamp for this one from adjacent records.
