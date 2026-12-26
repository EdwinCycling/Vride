# Sellaronda route-wide source ground/profile review — HOLD (2026-12-26)

Review baseline .30 (`9a95cdb36c62454070a3de6771ceb81e86210673`), public virtual
route canonical XYZ/metadata, source references previously acquired for held
source route. No new runtime route, grade, bridge, assets, trainer, account
or real route activation. Distinguish public virtual road and held geographic
source. The serialized route uses smoothed Copernicus 30m samples with grade
bounds, 60m exported terrain and 0.1m quantization: not a road-crown survey.

## Ring-wide source screen

Decode both full-ring axes/profile pairs from the current 10-route package; inspect both directions at 5m
canonical physical stations (scale cumulative horizontal chord to catalogue
length, exact loop seam height blend). Sample available official Provincia
Autonoma di Bolzano DTM 2.5m tiles (CC0, EPSG25832) and PAT DTM 0.5m (CC BY 4.0)
existing source-only inventory. Raster geotransforms honored, four valid source
pixels required for bilinear height. No gap filled, no absolute datum fusion,
no point called paved crown. Independent BZ transport CC0 2D SS242/243/244
features matched in horizontal plane; indicative feature slopes not trainer
inputs. `vride-sella-ring-hotspots30.py/.json` local compact QA output.

| Virtual direction | Samples | Fine ground covered | Virtual minus source ground min/p5/median/p95/max m | >5m deviation runs ≥20m |
|---|---:|---:|---|---:|
| `sim-sellaronda-forward` | 10,310 | 5,556 | −18.181 / −3.694 / 1.272 / 9.715 / 51.045 | 26 |
| `sim-sellaronda-reverse` | 10,294 | 5,547 | −18.213 / −3.698 / 1.269 / 9.693 / 51.075 | 26 |

Only ~54% of ring covered by this existing snapshot. Strongest discrepancy both
directions lies west of Gardena on official SS243 links 731501/723686/663299.
F10.520–11.530km, peak11.080km, mirrored R40.380km. Secondary F25.555–26.665km
PAT approach deviations +12.97/−18.18m; F15.320–15.960km SS242 +11.39m. These
are prioritized diagnostics only, not verified support or imagery of complete
route. Angular screen sees large 20m directional chord swings F21.370km157.13°
/ R30.095km153.76° (existing PAT source hairpin HOLD), F22.655km147.73°,
F41.495km140.73°, F7.935km133.52°. Real mapped hairpins may legitimately be
sharp. No indiscriminate flattening, camera-only correction or source claim.

## Western Gardena SS243 source-depth anomaly

Actual horizontal center near official road; F10.400–11.600km detailed 20m
source ground vs virtual profile vs raw coarse triangle. At F11.080km
virtual2062.20m, BZ source DTM2011.15m, exported coarse 60m triangle2090.61m.
Fine 10.400→11.080 drops2042.23→2011.15m whereas virtual rises2041.37→2062.20m.
Beyond 11.100–11.420km fine ground nearly level2011–2012m, virtual excess
+51→14m. Systematic disagreement consistent with coarse surrounding cliff
sampling and profile bleed; does **not** prove actual roadway crown or bridge
height. Registered exact BZ SS243 bridges km3+911/3+882/3+815 lie near
F10.960–11.100km (at 11.080 nearest7.57m), further small bridges km3+464/377/340
at distal interval. Retain all source bridge identities; never infer or remove
bridge from source bare earth alone or claim fabricated deck is genuine.

Existing official BZ orthophoto2023 1m imagery (CC BY4.0) overlaid against exact
route and bridge geometry confirms visible mapped path before 10.900km,
partially obscured by trees at ~10.600–10.700km. Deep cliff shadow at 10.900–
11.570km masks pavement, including peak; no measured full-width support there.
Clearer section10700→10880m and 10520→10880m are away from registered bridges
(nearest registered bridge ≥69.3m in the 20m diagnostic samples). Do not
claim continuous visible pavement under canopy or true 3D source support.

A single narrow official 0.5m WCS source crop of visible portion, EPSG25832
E714950–715250/N5158230–5158580, returned HTTP200 image/tiff, 700×600 samples
at .5m, but **0/420000 valid data**; correct geotransform, all nodata.
Raw SHA256 `8afeb380dc2ddf958703d99615c65be6918b015ba296dbe15d49a95f6f6512e7`.
No coverage/ground claim from this failed source, no raw raster in repository.
Official [Bolzano DTM 0.5m/2.5m source catalogue](https://data.civis.bz.it/dataset/modello-digitale-del-terreno-dtm-25m);
WCS `p_bz-Elevation__DigitalTerrainModel-0.5m`, bbox above, geotransform
[714949.7500009481,5158230.249878652,715249.7500009481,5158580.249878652].

## Visible 360m source-ground cross-section screen (not pavement proof)

F10520–10880m sampled every5m, 73 sections × seven lateral samples spaced2.5m
(±7.5m), all source values valid. BZ two 2.5m rasters exact SHA256:
`714000-5158000.tif` `4dff857e03dc5ba5ae1e443f5a12e7c2cad652037fb75ef7eab498e32c860bc5`;
`715000-5158000.tif` `777ec04aad42c70d30b9cb248fffc2a90f62b2bcafadb0f9b5bd49405646fefc`.
Exact mapped source link SS243 feature723686 along all section centers, XY
nearest p95 .941m/max1.332m; indicative slope6.193% oriented opposite ride,
independently agrees with broad BZ sampled center. Source ground −6.175%
vs virtual −.700% over360m, virtual local sampled grade p5−13.80/p95+9.87%;
source local p5−8.11/p95−2.45%. Clearer10700–10880 source −5.405% vs virtual
+.469%. But central ±2.5m source mid-plane residual p95 .206/max .462m and
crossfall p95 21.64% (cliff). Two-dimensional mapped alignment plus these
coarse terrain samples cannot certify actual asphalt full-width crown, grade
or source-ground contact. No route elevation revision or physics activation.

**Local continuity proof:** source drops22.2294m, virtual drops2.5191m over
360m. The discrepancy in endpoint drop is19.7103m, implying at least9.855m
vertical change at one endpoint even if split optimally, and necessarily
requires transition beyond this visible span. Fix both old route endpoints
and the broad grade is mathematically fixed at −.700%. Affine removal of
source endpoint mismatch could smooth virtual local shape but cannot reproduce
the source slope; forcing a transition invents grades or affects shadowed
bridge intervals. HOLD full route/source grade until adjacent source supports
verified crown/bridge continuation, exact revision/timing, same terrain and
road ownership, independent F/R and actual wheel/contact proof.

## Separate safe next step: surrounding source-relative terrain

Model relative source terrain on fully covered off-road coarse cells only,
not road profile or authentic field altitude. Require exact existing cut-cell
ownership, whole-cell distance from all affected route axes ≥40m, mapped
water/structure/road/building masks, current source scenery root protection or
shared refined ground sampler, same parent triangle seam and no overlays.
Bound the magnitude and gradient as existing Glandon method; normal actual
F/R and graphics-tier physical-ground/road rays before any activation.
Conservative CPU cell screen was stopped under local load; no validated cell
count, module or source-relative pilot shipped. No unsupported relief claim.

Local non-user-data QA artifacts (raw source imagery/rasters remain local,
not committed): `vride-sella-ring-hotspots30.py/.json`,
`vride-sella-gardena-depth30.py`, `vride-sella-gardena-ortho30.py` and overlay,
`vride-sella-gardena-crosssection30.py/.json`,
`vride-gardena-visible-DTM05-20261226.json`.
