# Source-confirmed French simulated tunnel covers — review .19

Independent isolated source candidate from integrated vRide 1.20261226.15 / 63c5b90. This is a visual-only correction, not a reconstruction of actual road/tunnel cross-sections, traffic, access or current safety. The isolated source candidate was subsequently integrated in shared review .19; Strava, analysis, profile, source terrain, wheel contact and road support remain unchanged.

## Proven incorrect floating roof on open D1006

The existing `mountSimulatedCutWalls` creates a roof at simulated road elevation +4.8m whenever both sides beyond ±4.05m are >6m above the road for at least 4 rows. This derives solely from the coarse source surface; it has no road-tunnel source guard. Its roof can float over an open road (the normal screenshot at the large berm-gap station of Marmotte Croix shows this clearly). The exact full route F station79,795.524643m and R station98,158.955357m use the same local point `[16511.100586, -4934.099854]`; EPSG2154 origin `[954495.8,6459032.305]` gives Lambert93 `[971006.900586,6463966.404854]`, WGS84 lon6.4539644 lat45.2216723. Cross-checked by two independent public map data sources 2026-12-26:

- OpenStreetMap API map bbox `https://api.openstreetmap.org/api/0.6/map?bbox=6.4515,45.2205,6.4565,45.2230`; nearest road 0.23m away: [way 165047145 v15](https://www.openstreetmap.org/way/165047145), `highway=primary`, `ref=D 1006`, `surface=asphalt`, no `tunnel`/`covered`. Adjacent A43 motorway bridge ways are 46–53m away, not overhead at the cycling axis.
- IGN BD TOPO public WFS official service `https://data.geopf.fr/wfs/ows`, layer `BDTOPO_V3:troncon_de_route`, query BBOX `970800,6463800,971200,6464200,EPSG:2154`, `SRSNAME=EPSG:2154`, 18 returned. Nearest feature `troncon_de_route.2309438`, stable ID `TRONROUT0000000012880633`, 0.275m from the cycling axis, D1006, nature `Route à 1 chaussée`, `nombre_de_voies=2`, `position_par_rapport_au_sol='0'`, En service, last modified 2024-04-22. A43 elevated road features >47m distant. This is direct positive open-road evidence, not merely missing tunnel data.

## Actual tunnel source scope

IGN WFS query for complete public simulated France extent `BBOX(geometrie,934000,6439000,975000,6479000,'EPSG:2154') AND position_par_rapport_au_sol = '-1'`, 59/59 feature rows returned. Match those against the existing simulated route axes and old depth-based roof candidates. Then independently compare to OpenStreetMap API road-tunnel geometry (`tunnel=yes`, road `primary` or `secondary`, no `access=no/private/destination`). Eight mapped IGN fragments matched seven active named OSM road-tunnel ways. Only horizontal XY, projected to EPSG2154, retained; rounded to mm, no raw source heights, no source portal architecture, and no user GPS. Each exact feature/way ID/version, the API query URLs, raw normalized WFS and audit snapshot SHA256, source references and terms are in `assets/simulated-france-tunnel-source.mjs`. Source offer includes the compact projected paired lines themselves; OSM-derived data attribution/offer and IGN license also in `assets/simulated-routes/NOTICE.md`.

| Mapped name | OSM way / version | IGN stable feature(s) |
|---|---|---|
| Tunnel de l'Infernet | 24385206 / 20 | TRONROUT0000000008075369 |
| Tunnel du Barrage du Chambon | 61497929 / 11 | TRONROUT0000000008075303 |
| Tunnel des Commères | 54396765 / 19 | TRONROUT0000000008078468 |
| Grand Tunnel (D926) | 19338523 / 5 | TRONROUT0000000012885165 |
| Tunnel du Serre du Coin | 23370609 / 20 | TRONROUT0000000075727503 |
| Tunnel du Grand Clos | 277830528 / 14 | TRONROUT0000000075728042 |
| Grand Tunnel du Chambon | 371921475 / 21 | TRONROUT0000000354644482, TRONROUT0000002000668607 |

Explicit rejected `troncon_de_route.16751014` ancient Chambon fragment coincides mostly with closed/destination-only OSM ancient tunnel ways; do not make a visual cover based on that source. This does not certify access to the actual virtual course (which remains a simulation). A missing or unmatched source remains unverified, not declared geographically nonexistent. No new roof is added just because a mapped tunnel exists, and no full source tunnel is claimed: only the intersection of mapped dual-source coverage, existing contiguous simulated deep-cut roof candidate and sidewall clearance is retained.

## Guard and representative geometry

`planSimulatedFranceTunnelGuard` checks exact row endpoints and midpoint within 4m of both IGN and OSM lines of the same active named road tunnel, at least 2m inside both source chain endpoints. Old depth-only test and minimum 3 contiguous spans (four road rows) require both. Unverified or interrupted spans do not retain roof. This is opt-in only for French simulated EPSG2154 routes. Named retained cover segments add representative side walls from the roof's own lateral edges (±4.05m) to shoulder−0.075m, existing roof top +4.8m and portal fascia down .5m. This avoids unsupported floating planes even in retained mapped tunnels; not surveyed tunnel shape/height or access. No collision/physics added. At each retained sidewall, exact actual `P/R` rounded endpoints, side line sampled ≤.1m intervals against all route centerline segments using `makeRoadRibbonClearance`, actual SIM paved half-width3.5m + .1m margin. Distance to swept polyline is 1-Lipschitz: every point along the sidewall lies at least3.55m from every centerline segment even between samples, conservatively outside paved geometry. Close return leg blocks span regardless of relative height. Absent rights fail closed; source geometry alone does not permit a cover. Same logic applies in either direction.

Integrated runtime: near the actual SIM `mountSimulatedCutWalls` call, dynamically import `./assets/simulated-france-tunnels.mjs?v=1` only if `SIM_ROUTE&&real.terrainOriginEPSG2154`; construct `planSimulatedFranceTunnelGuard(real.terrainOriginEPSG2154,P)` and pass `tunnelSourceGuard` into the options alongside existing rimGrid unchanged. Other regions/native keep legacy behavior. Expose optional `cuts.suppressedRoofRows`, `cuts.sourceTunnelNames` and guard audit in SIM QA stats. Update source/main/helper cache `sw.js`, `simulated-road-structures.mjs` query and version only at root integration. Shared .19 applies this exact guard, preserving the prior independent rim, normal and rail options.

## Analytical route checks (not actual browser counts)

`tools/simulated-france-tunnel-audit.mjs` uses loaded source route rows, regular source triangle interpolation, exact station map and original depth heuristic, then dual-source/side clearance guard. Expected analytic old roof/retained/suppressed spans: Croix full F/R 308/100/208, Glandon F/R 222/66/156, Télégraphe F/R 12/0/12, Galibier north 0/0/0, standalone Croix east F 94/35/59, summit connector 0/0/0. All matched spans reverse exactly in the complete Croix and Glandon pairs. The retained old roof row count may differ in actual browser because runtime rendered terrain `meshH` and `P/R` can differ from this sampled source fixture; report measured actual counts separately.

Named Croix F source-retained approximate virtual station ranges (metres): Grand Tunnel D926 55491.61–55763.92; Serre du Coin 135171.53–135203.53 and 135243.62–135283.63; Grand Clos141024.38–141048.41; Grand Chambon148734.77–148782.77 and 148926.94–149135.13; Infernet153865.64–153993.79; Commères157955.31–158003.32. Mirror these against actual full nominal length177954.48m for reverse. Barrage du Chambon verified source but no sufficiently long existing roof candidate survives conservative rule; no roof added. This accurately retains sections only, not a reconstruction of the entire real tunnel.

Focused tests include exact public dual source, rejected D1006, named Grand Tunnel, F/R source match symmetry, no source elevation mutation, contiguous span requirement, and close return lane sidewall rejection, plus cut rim, Croix monument and Télégraphe weather regressions: 22/22 PASS. Source generation `tools/build-simulated-france-tunnel-source.py` uses normalized public source audit snapshots only; neither runtime nor builds fetch these APIs. Source packet SHA verification is offline reproducible from saved inputs in candidate Temp. No tests send or write account/trainer or external services.

## Final actual normal browser proof with swept guard

Final stable candidate offline Chromium detail75 ordinary composer animation frames, `tools/simulated-france-tunnel-browser.py --out ...`, both full Marmotte Croix directions at the exact same world camera as earlier .15 false-roof screenshots, and at matching actual D926 Grand Tunnel interior station F55620m / R122334.48m. All 4 actual captures passed, no JS/WebGL shader errors. Runtime actual old depth-only roof rows447 in each direction, 94 retained named spans and 353 unsupported/unproven spans omitted. The actual side-clearance guard checked 97 source+depth-eligible spans each direction, zero rejected by clearance; three did not satisfy contiguous-span rendering. Six named sources survive depth/clearance/contiguous rule (Barrage du Chambon source match but no sufficiently long existing roof portion; no new roof). The actual runtime metrics supersede the separate analytical fixture numbers above.

- Open D1006 same camera F/R: each 27/27 road lane rays hit, no burial, max contact-Y difference 2.27e-13m. 0/27 upward rays and 0/54 horizontal roof-side rays hit in both directions. The normal overhead floating strips visible in the earlier same-camera .15 screenshots are gone, leaving the original open valley/rock cut. Same distance 177954.48m, ascent6043.4m F/4911.4m R, grade at station unchanged −2.8880%/+2.8880%.
- True named D926 Grand Tunnel representative retained interior: each 27/27 upward roof rays from `road+.12m` hit at 4.679867–4.680122m, and 54/54 sidewall rays at 0.035m, 2m and 4.55m heights hit at 4.049734–4.050227m horizontal distance from the road center, outside the actual 3.5m paved halfwidth. Each 27/27 wheel rays hit, no burial and zero contact-Y discrepancy. The two sides and roof connect, shown by standard normal rider frames. Representative dark rectangular interior, original tunnel architecture, portals and lighting not measured or reconstructed.

Combined four actual viewport samples: 108/108 road rays hit, no burial; true tunnel 54 overhead and 108 side rays hit; false roof 54 overhead and 108 side probes all clean. Proof PNG+JSON in `vride-france-roof-final-20261226` local Temp. Initial earlier mixed module revision R attempt was rejected and is explicitly not counted in these results; final stable exact-source rerun passed both directions. No physical trainer/account or external network use in browser checks. Additional Glandon coverage is the separate exact source analytical F/R proof (222→66 retained/156 suppressed each); Glandon actual browser not repeated here.

## Shared .19 integration proof

Integrated exact source candidate dd1c74e on .18 `9309730`, preserving .15 France
rim, .16 combinations, .17 Sella normal repair and .18 bridge rails. Actual
France-only dynamic source import, `tunnelSourceGuard` option and test-trainer
audit; structures v9 and source/guard v1 cached in cache340, version1.20261226.19.
Non-France/native/world behavior and all road/profile geometry unchanged.
Source packet regenerated offline from the saved normalized public IGN and OSM
snapshots, byte-identical after LF normalization, 8295 bytes SHA256
`0d0be2969074ac5a9f282133a04bb03919d1bbca1961f5fc68c10d76751e5919`. No source API
fetch in runtime/build. TypeScript, 33/33 focused tests (source, scope, .18 rail,
.17 normals, .15 rim, Telegraphe/Croix) and guarded public build passed
(including 5 atmosphere/sky checks and source regeneration). Both tunnel source
and guard assets verified packaged.

Fresh integrated normal detail75 full Marmotte Croix F/R, open D1006 and
Grand Tunnel D926, all four frames exact previous candidate cameras and
unchanged length/ascent/grade. Normal composer, no JS/WebGL/context loss, 5683
rail panels /6286 posts retained from .18 in each direction. Actual 94
source-confirmed spans retained, 353 unproven suppressed; 97 source/depth
side spans checked, 0 clearance rejection (3 fail contiguous minimum).
108 total road lane rays hit, none buried. D1006 F/R 0/54 overhead and 0/108
side hits; original floating roof is gone, open sky visible. D926 F/R 54/54
roof hits at 4.679867–4.680122m above road+.12m, 108/108 wall hits at
4.049734–4.050227m horizontal outside paved width3.5m. Original dark
representative rectangular tunnel preserved, no surveyed portal, lighting,
current road access or full real tunnel coverage claim.
Evidence local `vride-tunnel19-smoke-20261226` four PNG/JSON pairs:
`sim-marmotte-croix-open-D1006`, `sim-marmotte-croix-mapped-Grand-Tunnel`,
`sim-reverse-marmotte-croix-open-D1006`, `sim-reverse-marmotte-croix-mapped-Grand-Tunnel`.
No production deployment by this agent.
