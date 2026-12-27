# Feathered Alpine canopy - independent CPU candidate HOLD

Parent `880181e` original procedural surface, near geometry only. Existing
near source-class planning, measured instance transforms, root/clearance
and LOD budgets untouched. Proxy geometry stays byte-identical to parent;
material same. No shared production files or route mounts changed.

## Morphology and visual direction

Primary references already recorded in `simulated-alpine-tree-assets-2026-12-26.md`
(ONF spruce, Forest Research beech/conifers, EUFORGEN). More open forked
broadleaf canopy with uneven spacing, clusters on branch ends, visible
structural gaps, gray tapering stem, instead of six round balls. Spruce
whorls now thinner with reticulated drooping side shoots and broken tips,
not full circular solid layers. These are representative original stylized
forms, not individual surveyed species. No external images or meshes used.

Near broadleaf foliage volume count 11 -> 24 incl heart; 15/17 are <1.9m
maximum dimension by exact component bounds. Six tapered limbs and one
main grounded stem preserved as original branch topology. Near pine
foliage volumes 36 -> 61; 46/45 <1.55m max dimension. 25 small irregular
side sprays branch from parent drooping boughs, 10 existing irregular
secondary sprays thinner. All components are closed, outward-wound full
3D meshes, no billboard planes or alpha cutout. Actual pairwise solid
intersection graph connects **31/31 each broad** and **62/62 each pine**
to the grounded stem (vertex containment and finite edge/triangle tests),
no detached floating foliage/limbs. The initial minimum-small-clusters
assertion exposed two insufficiently fine broad masses; smaller peripheral
lobes fixed it without relaxing test threshold.

Legacy near triangle ceiling unchanged: broad **664 vs 664**, pine
**1250 vs 1252**; proxy unchanged candidate broad104 and pine282 (legacy
104/286). Existing 300k/450k active high triangle cap and exact root/crown
envelope remain: near/proxy pine 3.32/3.21m radial, Y[-.22,10.8]; broad
3.78/3.72m radial, Y[-.25,9.16 or 9.04]. No runtime geometry yet, no claim
native FPS. Indexed arrays smaller than original nonindexed legacy despite
more small closed components. CPU legacy generic envelope fit still passes
with no original geometry/matrix mutation. 10/10 combined focused tests
PASS, including all earlier silhouette limits and surface tests; near/proxy
geometric/camera transition still requires actual rider proof.

## Reference comparison evidence

`vride-alpine-tree-feathered-preview-20261226.jpg`: four columns legacy
actual geometry, prior R3 plain, prior R3 with procedural authored surface,
new feathered near with exact same surface; both broad/pine variants and
matched camera. `vride-alpine-tree-feathered-close-20261226.jpg` matched
magnification. CPU orthographic shade with actual vertex positions, normals,
triplanar source pixels and mip simulation. Not actual WebGL, route or
photo montage. Independent picky review: broad both variants meaningful
natural crown-outline lift and sky gaps, still hard polygon lumps at
close; pine detail slightly finer broken branch tips and less tier discs,
central solid column and regular tiers still apparent. Preferred this over
R3 unless actual native view is too sparse. No photo-real or quality-9
claim. **HOLD** pending actual normal rider F/R close and distant A/B,
lighting/motion, source ownership/ground/road clearance, triangle budget,
LOD threshold continuity and independent actual visual review. Do not mount
before GPU queue handoff, no shared changes.
