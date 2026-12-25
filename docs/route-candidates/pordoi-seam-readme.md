# Pordoi: measured central road render-only seam

**Local diagnostic only. Visual release remains HOLD.** No production route, ride
catalog, version or runtime changes. The existing original topology and measured
road Z remain separate from the independent source DTM.

The 810 m native test window, projected chainage 31390–32200 on the real
Sellaronda candidate, now has 120 m lateral terrain context (371,970 exact
0.5 m PAT DTM cells, zero nodata). The original DTM source cells are encoded
losslessly in the source manifest. Original road topology Z is still null and
candidate Z is an independently measured class-2 return plane, not a road-deck
survey. Source precision is ±25 cm vertical, ±50 cm planar, not implied by the
numerical precision of the clipping operation.

The inspected 2015 orthophoto supports pavement interior only: 784 of 810
one-metre links, 26 held, 20 held stations. The full outer edge of the road has
not been surveyed; ±1.2 m is the lateral measurement limit, not a claimed road
width (three accepted stations are narrower). The exact one-metre footprint
is intersected with the unmodified DTM terrain triangles, clipping 1,879.744 m².
Remaining triangles are tessellated **on the original terrain planes**, max
numerical delta 1.2e-10 m. Vertical render-only boundary seams follow actual
original triangle crossings and the unraised candidate road surface, max seam
height 0.185 m. No terrain or road source elevation is replaced, and no depth
test bypass is used. At held links no road strip or clipping is drawn. The true
unsupported remainder is not bridged or flattened.

Native Chrome/Three (0.160.0) forward/reverse rendered views and 20 native
raycast probes show no terrain intersection inside the supported central
surface, one candidate asphalt hit at each probe, and a maximum numerical road
hit error 2.1e-6 m. Baseline road-vs-source terrain deltas remain exactly as
before, including 544 of 2,433 comparisons >2 cm below ground. These are
independent measurement differences, not removed from the evidence.

**Remaining visual hold:** native screenshots show clean supported central
seam and hairpin but real held gaps, finite terrain context and some unresolved
road-edge faceting. Full pavement widths, road-deck structures, all other
segments of the ring, geographic scenery, runtime rider physics and true
route integration remain unverified. This is not a consumer screenshot or
ride-ready route.

## Reproduction / provenance

Source access, licenses, exact hashes and raw-download instructions are recorded
in the existing corridor/ribbon source documents and manifests. PAT
LiDAR/DTM metadata CC BY 4.0, Provincia autonoma di Trento (2014/2018);
2015 orthophoto source reviewed as imagery only. OSM topology ODbL independent
source offer remains unchanged. The new source context reuses exact same source
tiles (5h715051520 and 5h715551520); no raw imagery or LAZ is added to runtime.

From repository root, with the original independently obtained raw sources:
```powershell
python tools/sellaronda_pordoi_ribbon.py --raw <raw-directory> --out docs/route-candidates --half-width 60 --terrain-name pordoi-seam-dtm-context.json --terrain-only

python tools/sellaronda_pordoi_pavement_support.py --raw <raw-directory> --out docs/route-candidates
python tools/sellaronda_pordoi_seam.py --out docs/route-candidates
python tools/sellaronda_pordoi_seam_browser.py --out output/playwright/pordoi-seam-diagnostic
python tools/sellaronda_pordoi_seam_test.py
```

Source context, supported footprint, render mesh and native result are distinct
diagnostic files under docs/route-candidates. Screenshots remain local ignored
artifacts; SHA-256 snapshots and raycast results are in
pordoi-seam-browser-result.json. No screenshots or generated mesh are made
available by the public build.


The Git-distributed compact proof is `pordoi-seam-compact-proof.json` plus the original native browser result. The three generated JSON intermediates (DTM context, pavement support and render overlay) are intentionally excluded from Git, and must be regenerated locally using the exact pinned raw inputs before opening the diagnostic or running its full seam test. These names are ignored by Git; no raw ortho imagery, derived screenshot or generated mesh is distributed. The original source manifest pins in the compact summary are LF-normalized tracked JSON; raw tile hashes remain byte-exact. The GEOS-triangulated render mesh itself is not promised byte-identical across library versions; compare the source pins, support links, area and plane error, and native probes. The gate accepts absent local intermediates but audits source hashes if they are regenerated.
