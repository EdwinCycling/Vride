# Col du Télégraphe north — local native source QA adapter and inspection viewer

**HOLD, source inspection only.** This tool is intentionally not an alternate public vRide product or route. It reuses the common existing `assets/bounded-source-ribbon.mjs` and `assets/ride-surface.js` (shared triangle surface sampler) to inspect source axes while all source, deck, terrain and trainer gates remain unapproved. No `ride.html`, account, Strava, source profile, production version, source data or deployment changes. The scripts and viewer stay under `tools/`, outside the public Netlify allowlist.

## What the adapter provides

* Exact SHA-256 verified independent `telegraphe-north-ign.json`, original 864 D902 vertices/continuous horizontal stations, 12,110.331m length and original road elevation. Local x=easting−origin, z=origin northing−northing preserves metres and real coordinates; F/R share the identical immutable source. Grade uses the original profile over 100m as **diagnostic only**, `trainerGradePercent=null` always. The bounded existing visual ribbon smooths only scene positions within ≤0.6m horizontal / ≤0.25m vertical from original line, with exact anchor correspondence; separate source station/height remains intact.
* SHA-pinned measured 190m candidate (`telegraphe-2307460-compatible-joins.json`) is a separate observed profile overlay at exact 2m stations 272–462m. It never replaces contact geometry or trainer grade. The adapter returns measured data only at actual sampled stations, no fabricated interpolants outside them. The viewer connects overlay points with a diagnostic cyan line (not a road/deck mesh), visible even where terrain/road occludes it, explicitly for comparison.
* SHA-pinned independent actual IGN 8m WMS terrain (`ign-ground-8m.bil32`, 500,480 bytes, 125,120 nodes). Bilinear raw source sampler and actual triangle geometry remain independent of original road. Outside coverage returns null, and creating terrain geometry without the verified source fails; no procedural fake fallback or road flattening. Road ribbon diagnostic width is the declared original 5.5m, flat cross-section (not surveyed banking). Original source route visual geometry is undressed: no invented bridge support, scenery, buildings or actual sign locations.
* All five mapped true bridge intervals explicitly `HOLD`, worst at-grade 5594m remains flagged. Contact is **not** certified anywhere; no real trainer, export, persistence or account operations. Only explicit localhost/127.0.0.1/::1 simulated-only, no-persistence context accepted. Open-course advancement clamps at source endpoint, no looping, and F/R source coordinates, grade sign and diagnostic rendered road tangent remain coherent.

## Actual geometry audit

The offline `telegraphe-native-qa-report.mjs` on the real pinned source raster verified 864 original anchors → 4,317 visual rows, 125,120 terrain vertices/248,826 terrain triangles, all 1,213 station samples original-source and shared road triangle positions exactly symmetric F/R, source-grade signs symmetric. Terrain interpolation at original vertices differs from previously recorded independent MNT samples by at most 0.00005m (rounding). Actual triangle rays show unresolved original-road vs terrain discrepancies: bridge2 midpoint +6.16m, bridge4 −1.57m, bridge5 −0.76m, worst original at-grade 5594m −8.93m. They remain visible, not masked or accepted as clearances. Terrain crop is limited and not a complete surrounding mountain skyline.

The local diagnostic viewer was actually opened in native headless Chrome (25 Dec 2026), inspected five locations (bridge2 overview, forward/reverse approach, worst at-grade hold, summit reverse). Simulated advance +10m correctly changed source station by +10m and −10m in F/R. No JS errors, external requests or local storage. The actual original road is buried in the terrain near 5594m, clearly demonstrating why this is still HOLD. This is native source/terrain QA, **not** a visually finished road or a native ride-app/trainer test.

## Reproduction / inspection

Use the previously captured exact independently licensed public IGN terrain BIL source from the local QA evidence (hash in source manifest); do not copy private route data, user files or raw sources into product assets. Source catalogue/licences are in [source documentation](TELEGRAPHE-NORTH-IGN.md) and [measured corridor documentation](TELEGRAPHE-2307460-COMPATIBLE-JOINS.md).

```text
node --test tools/telegraphe-native-qa-adapter.test.mjs
node tools/telegraphe-native-qa-report.mjs <pinned-ign-ground-8m.bil32> <local-QA-report.json>
node tools/telegraphe-native-qa-server.cjs <pinned-ign-ground-8m.bil32> 19833
```

Open `http://127.0.0.1:19833/` only while the last command runs; local source-review viewer has forward/reverse, station slider, +/−10m advance, overview and named hold probes. The explicit local-only HTTP allowlist permits only these independent source docs, specific shared renderer modules, preview and pinned terrain; `ride.html`, Git files, unrelated source and POST are denied. Stop the local server after review. The visual preview is ephemeral and cannot be deployed from this repo's normal Netlify build.

Next: independently verify continuous source-compatible contact/road geometry at all unresolved sections, full terrain and bridge/approach support, visually correct source landscape/scenery and pass marker in existing common app renderer. Only reviewed native F/R route + contact tests can justify exposure and eventually simulated grade; physical trainer remains separate. No synthetic road changes.
