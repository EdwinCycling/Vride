# Bekende originele GPS-routeplanner - integratie in werkelijke Explore hub

Standalone kandidaat op rootstage fbe16b09529b5d50e2fce10ef43fa84763a75a4b, narrow integration delta; geen rootstage edits, deploy, netwerk, werkelijke persoonlijke bestandsaccess of provider calls. De native browserfixture gebruikt twee lokale synthetische GPX-bestanden die via de bestaande owner originele GPS importer gaan (zelfde owner, matching activiteit start/duur). Deze fixtures zijn geen echte gebruikersritten.

## Bestanden / integratie

- assets/outdoor-known-road-source.mjs: converter from already authenticated/owner-validated temporary loaded original GPS records to known graph contract; planned GPX serializer.
- assets/outdoor-known-road-panel.mjs: separate local known-mode UI in Routecreator (source / operation / exact GPS vertex selection, explicit same-level junction and reverse confirmation, original road comparison, planned GPX click).
- assets/outdoor-route-creator-panel.mjs and css: wrapper with explicit private known GPS versus existing general/synthetic demonstration mode. Default general existing behavior stays when callback absent; local mode needs deliberate selection. No real external routing enabled.
- assets/explore-private-map.mjs: exposes getLoadedGeometries callback using actual previously loaded records and currently authenticated owner, lazy bundle + revision. Cache invalidated when loaded objects change, clear-all or auth ends. Does not read original files itself. Root existing picker/export rights preserved.
- assets/explore-hub.mjs: supplies current ownerId/getOwner and actual map callback to routecreator. Wrapper + private mode destroy on auth/pagehide/exit; statement of mode and source retained.
- Requires prior add-only assets/outdoor-known-road-graph.mjs (delivered held graph patch). Use combined patch if graph not integrated; if graph already applied, UI-only delta. Root updates SW/version/i18n as appropriate. Do not copy fixture vendor files (they already belong to root).
- tools/outdoor-known-road-hub-fixture.html, tools/outdoor-known-road-hub-native.py, tools/outdoor-known-road-source.test.mjs; fixture only, not entrypoint served to users.

## getLoadedGeometries(owner) contract

Returns null if owner unavailable; otherwise browser-memory bundle:
{
 ownerId: currentAuthenticatedOwnerId,
 sourceKind:'user-supplied-original-gps',
 ownerDataConfirmed:true,
 persistence:'none',
 revision:'monotonic local snapshot revision',
 tracks:[{
   id: exact archive activity id,
   source:'owner-original-file',permission:true,world:'outdoor',
   segments:[{points:[[lon,lat,elevation|null],...],direction:'observed-forward'}]
 }],
 metadata:[{id,name,source:'owner-original-file',permission:true,world:'outdoor',distanceKm|null}],
 omitted: count of excluded/unavailable records
}
upstream must already have owner-authorized original GPX/TCX/FIT bytes parsed through existing matched activity picker. Converter checks owner, sourceKind, persistence, valid matching duration/start differences, original format source, outdoor and no virtual. It uses only raw GPS segments previously locally loaded; downscanning strips timestamps for graph, splits invalid coords/timestamps/timegap >120s, spacing >250m and speed >120km/h; original remains intact. No presumed segment join, reverse direction, elevation, ferry or road surface. Current existing decodeOwnerOriginalGps outputs lat/lon/recordedAt, not elevation. Thus all current actual loaded originals show height unknown until separately verified parser carries altitude. Converter handles optional elevationMeters/ele without replacing missing with zero. No need to read arbitrary files or authorize external GPS. The private UI revalidates owner and bundle revision before junction, direction, plan or download; stale snapshots clear private view and require reload. It preserves graph in local temporary memory and confirmations disappear on mode exit/auth change.

## Local mode user flow

1. In Explore/Heatmap open one or more eigen originele GPS-bestanden explicitly confirmed as matching owner earlier outdoor rides. Switch tab Routecreator and choose "Mijn bekende GPS-wegen".
2. Repeat a single loaded trail, combine selected tracks in editable list order (up/down), edit A/B using exact original point selection with optional via, search known round by target/tolerance, or closed known turnaround path. Unknown source blocked. Start/end/turnaround chosen by source track, segment and point number (exact coordinates shown; no snap). Actual physical same-level junction requires matching explicit original point pair and checkbox; graph rejects different coordinates or conflicting heights, no near-join. Reverse must confirm both directions for every applicable original segment. Confirmations ephemeral; no original changes.
3. Default avoid ferries true with no metadata means no strictly matching route; opt-in "Toon ook ongeverifieerde metadata" allows preview with unknown ferry/surface and visible current-access disclaimer. User may choose strict segment-level surface preference. Search output labels recorded geometry only, not legal road navigation. New roads unavailable offline, new explored tiles and weather unknown. The general AskBaro filter form/synthetic fixture stays separate, actual unknown-road creation requires external provider authorization. Known mode does not imply artistic shapes/novel roads.
4. Actual route comparison shows GPS-derived length, estimated time from owner speed, raw ascent if all values present, surface %, ferry and sources. Map is a geographical original polyline on local grid, not a basemap. No fabricated elevation profile. Candidate export button locked until user confirms they will check current access/road quality/traffic. Click downloads local GPX with exact original coordinates, escaped name, optional known ele only, no timestamps or measured ride details, explicit planned description/type. No archive save, upload, auto export or Strava submission. The GPX lacks original recorded times and cannot pass matched-original activity import.
5. Demonstration mode remains separate labelled fictitious; does not expose local GPX export. Switching away from private mode discards graph, confirmations, candidate results and private DOM content. Auth/pagehide clears all.

## Verification and limitations

Run node --test tools/outdoor-known-road-source.test.mjs; python tools/outdoor-known-road-hub-native.py. Native actual hub test uses synthetic owner-local original GPX uploads via current matched-activity picker, desktop1440x1000 and mobile390x844. It asserts no route without junction, explicit confirmation enables combined original points, export disabled until checkbox+click, actual file download five original trkpts no time/ele/owner, reverse denied until direction confirmation, demo separation, private state cleared on mode switch/sign-out, zero browser errors/external requests/horizontal overflow. Screens and downloaded synthetic GPX are evidence only. Graph-specific 18 tests are separate earlier artifact. No real user files tested. The graph operation currently synchronous for local UI; large-data route full search may need Worker/progress/cancel as next quality point; graph default cap 200k points and source gap guards prevent unbounded imports. Exact original junction UI intentionally conservative; real GPS measurement jitter means many cross-trace joins cannot be confirmed using this phase alone. Do not loosen junction rule to fabricate roads. A future authorized routing provider remains necessary for actual new roads, current access, verified surface, route weather and actual unexplored tiles.
