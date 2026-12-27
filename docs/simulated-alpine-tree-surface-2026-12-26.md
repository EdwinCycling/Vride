# Original Alpine tree surface pigment - CPU-only HOLD

Parent `dee742e`, isolated source-only surface pass; no production mount,
road, terrain, route, instance root or LOD ownership changes. The same
full-volume shapes from the previous candidate remain; all geometry
position/index/normal data unchanged. The only extra geometry attribute
is an explicit binary foliage/wood mask carried by the indexed templates.

## Reference-based local material

See `simulated-alpine-tree-assets-2026-12-26.md` for original primary
forestry morphology references (ONF spruce, Forest Research beech and
conifers, EUFORGEN species range). Broadleaf depicts overlapping small
ovate leaves with vein/colour variation, conifers layered uneven elongated
needle-spray marks, bark streaks. These are authored pigment abstractions,
not measured species or tree identity. No photos, texture or external mesh
copied. Repeat-periodic deterministic 128x128 RGBA data per category;
three channels provide shadow/pigment, chroma and bark variation. Broadleaf
245 overlapping stamp attempts, conifer 880, randomized bounded shade and
orientation, a broad periodic cluster-shadow field. Shared template local
coordinates and normal-weighted three-axis projection rather than
camera-facing sprite planes. Wood has its own modulation channel.

The local recipe is identical for near/proxy, with 0.75/1.05 texture
periods per representative local metre (scale follows the existing tree
matrix). Shader injects only exact common/color anchors on a distinct
MeshStandardMaterial; unrecognized anchors leave unmodified material.
Linear RGBA data texture, repeat wrap, trilinear mips, derivative distance
contrast fade; no alpha discard, animation, shadow/normal/roughness
mutation or road material change. Cost: exactly three fragment texture taps
per drawn pixel, no new faces or draws from the material itself. Two 128²
texture buffers cost 131072 bytes base, approximately 174760 bytes incl
mips; eight binary-mask float attributes add 9912 CPU buffer bytes.
This is not a GPU performance benchmark. Real WebGL compiler/compositor,
lighting, far shimmering and moving LOD transition are not verified; no
production activation before actual normal renderer acceptance.

## Verification

8/8 unique CPU tests passed combined (existing envelope/outward closed
shape regressions plus new deterministic distinct periodic texture data,
binary foliage/wood mask, bounded channels, exact shader anchors/texture
mip settings and unrecognized shader nonmutation). Final revision adjusted
cluster contrast and spatial scale based on first CPU preview; targeted
3/3 repeated green. CPU shaded preview exports actual geometry vertices,
normals, colours and mask then computes barycentric world-local triplanar
bilinear mip samples from the exact authored pixel bytes. Four pairs both
whole tree and magnified canopy, fixed lights/view; *illustrative CPU only*,
not actual Three WebGL, source route, cockpit or LOD.

`vride-alpine-tree-surface-preview-20261226.jpg`: initial overly subtle,
almost uniform noise; preserved. Final
`vride-alpine-tree-surface-preview-r2-20261226.jpg`: clearer surface texture
and darker clustered canopy variation. Broadleaf still geometric masses,
conifer still very angular boughs, proxy remains strongly low-poly. The
surface alone does not solve silhouette quality. No fully realistic tree,
forest or route-quality-9 claim; retain as independent candidate HOLD.

Independent picky CPU review: close broadleaf pigment clearly more organic,
pine detail subtler gain; exact silhouette unchanged, hard hexagonal masses
and pine lobes dominate cartoon cue. Reviewer recommends feathered foliage
perimeter and sparse narrow branch-tip clusters, not simply more colour.
Accept material as bounded stylistic refinement candidate only.
