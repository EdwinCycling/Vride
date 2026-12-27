# Alpine tree asset refinement - CPU-only candidate HOLD

Exact isolated parent 7925950 (source forest runtime + proof). New reusable
asset module/tests/CPU preview only. Existing source forest planner, root
matrices, source class/positions, generic mount, material, ride, version
and shared worktree are untouched. Do not activate before normal renderer
A/B and independent rider-view review.

## Reference-based visual direction

Public forestry morphology references reviewed, no external phototexture,
image or commercial model copied:
- ONF Epicéa commun:
  https://www.onf.fr/vivre-la-foret/que-faire-en-foret/explorer-nature-foret/les-arbres/%2B/1c92%3A%3Alepicea-commun.html
  Mountain spruce retains a conical form but branchlets can droop in
  curtains; avoid uniform stacked cones.
- Forest Research Beech:
  https://cdn.forestresearch.gov.uk/1985/03/fcbk020_2ed.pdf#page=35
  Smooth silvery-gray bark, competition shapes longer stems while more
  open-grown trees spread and fork; original representative tapered
  branching trunk and asymmetric canopy, no specific measured species claim.
- Forest Research conifers:
  https://cdn.forestresearch.gov.uk/1972/03/fcbk033.pdf#page=157
  Conical spruce forms vary with uneven branch habit and layered foliage;
  thin reddish/gray-brown bark, irregular branch plates.
- EUFORGEN Fagus and Picea:
  https://www.euforgen.org/species/fagus-sylvatica/
  https://www.euforgen.org/species/picea-abies/
  Broad distribution and dense/mixed Alpine stand context; exact IGN source
  vegetation class is still broadleaf/conifer/mixed, not measured individual
  tree species.
- Prior IGN orthophotos and source forest geometry remain direction-only
  reference; no additional map/source data or root movement in this task.

## Geometry and envelope guard

Closed indexed full-volume irregular sweeps and lobulated crowns, smooth
shared normals, original natural colour palette, deterministic two
variants; no crossed billboard planes. Broadleaf: thicker tapered
gray forked stem, connected branch forks, coherent heart + layered
asymmetric foliage masses. Conifer: uneven whorls, staggered boughs and
side drapes, reddish-brown tapered stem, jagged proxy silhouette.
Full near and proxy common measured envelope per variant exactly:
pine XZ radius3.32/3.21m, minY-.22m/maxY10.8m; broad3.78/3.72m,
minY-.25m/maxY9.16/9.04m. Within validated source crown planning guard
3.4m pine /4.0m broad BEFORE unchanged root instance scale and rotation.
No change to forest source root/clearance, count, 3D placement, LOD
ownership, 300k/450k active high triangle or culling budgets.

Compared old/new exact triangle count near/proxy:
pine1252/286 ->1160/282, broad664/104 ->636/104. Eight indexed template
attribute+index arrays115392B vs498096B actual current templates
(-76.8% CPU buffer bytes for these templates only; no native FPS/VRAM claim).
Original generic tree safe replacement factory measures actual existing
mesh, fits cloned candidate exactly radial and height envelope, never
changes old input or instance matrices, rejects if increased triangle
budget. Actual old generic pine radius2.46999979m/minY-.25000009/maxY9.7m,
294tris ->282; broad radius3.80854293m/minY-.25520906/maxY9.01492786m,
832tris ->636. No generic trees removed or added. Generic proxy pine safe
cost, source high foliage may use near version with existing high budget.

TDD initial missing-module regression; 5 unique CPU tests PASS incl
deterministic variants, exact triangle ceiling/finite normal/no
degenerate face, every connected component watertight and outward-wound,
root/height/radius equality, legacy generic envelope fit/no input mutation,
and four azimuth projected silhouette bounds. Initial proxy silhouette
threshold failed, corrected with proxy crown layering and retested,
no relaxed thresholds. Final projected near/proxy area ratio .864–1.139
vs original .609–1.279, IoU min.585 vs original min~.606; several broadleaf
angles not better, no universal silhouette/pop-free claim. Actual
renderer material/normal/occlusion/motion and threshold crossing
still need separate proof.

CPU-only illustrative shaded orthographic previews compare original and
candidate full-volume old/new near/proxy both variants, not actual ride
lighting, camera or source scene. First early proxy designs visibly too
spiky/diamond-shaped, revised twice before sealing; final artifact
vride-alpine-tree-cpu-preview-r3-20261226.jpg (local).
Independent picky review: gray forked trunk/smoother broad leaf masses
are meaningful; new conifer irregularity/branching improve somewhat.
Both still clearly low-poly game assets (round broadleaf lobes, angular
proxy blocks, tiered conifer plates); not photoreal or quality9.
Next improvement: original small layered leaf/needle sprig texture or
surface breakup at close range and branch-tip drape, not bigger blobs
or four-plane tree billboards. Need actual normal rider F/R visual,
moving LOD and real root/cut proof before replacing current proven source
forest or any generic tree.

No runtime hooks/cache/version/shared/production modifications. For future
isolated integration, use makeAlpineTreeAsset in existing source forest
template factory exactly same root/LOD arrays; preserve original per-kind
max radius and active high cap; optional generic old trees fit to EXISTING
geometry (proxy pine and near broad), no root or occurrence change.
Do not globally replace other route families. Actual F/R compare source
trees+same old generic cluster, existing source plan fingerprint exact,
root radius and no overlap, actual renderer triangles and threshold
crossing. Only then serial version/cache/merge.
