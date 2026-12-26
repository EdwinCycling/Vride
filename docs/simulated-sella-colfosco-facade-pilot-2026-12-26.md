# Colfosco village facade pilot — 26 December 2026

Isolated review candidate from `9309730` (1.20261226.18). No changes to the
shared worktree, production deployment, route lengths, grades, road geometry,
source coordinates, source wall and roof geometry, vegetation, terrain or
physics. Public source-held physical-road gate remains closed.

## Reference and scope

Actual `.17` normal Colfosco saddle frames at F 1743.5m and R 49462m establish
baseline; `.18` only changed bridge rails and posts, not this scene. The closest
visible large northern block is BZ group `bz-c7d2054eff9f`, EPSG25832 centre
E718985.698, N5159497.016 (~81m from the compared forward saddle). Adjacent
`bz-7b4e7661684c` (E718927.437, N5159504.714),
`bz-d9b6fba45a9f` (agricultural source group; E718868.684, N5159530.594),
`bz-937469ecc52d` (E718810.363, N5159506.813) and
`bz-8841f99225ba` (E718744.716, N5159540.580) establish the north group.
Reverse-visible southern source groups include `bz-82af0fa19d89`,
`bz-eb9df23db162`, `bz-ee42e9c6c7ef` (E718963.419/718947.794/718929.419,
N5159319.859/5159317.232/5159313.295). All ten already-mounted Colfosco
buildings are detailed, using the existing CC0 source footprints and roof
triangulation. Previous Colfosco OSM reference in existing local project has
approximate centre agreement ~0.5–4.2m for these principal groups (not proof of
individual facade survey), and demonstrates source-map context. No raw OSM
geometry or IDs were added to the runtime source package.

Real public visual references (viewed only; no texture or photo copied):

- [Official South Tyrol Pescosta/Plans village landscape](https://www.suedtirol.info/en/en/experiences-and-events/plp-experiences/experiences-south-tyrol/pdp-experience.smgpoi6ba34eda64384e1091ca394cf230372f.plans.pescosta-pescosta): irregular groups of timber/plaster chalets, grey/brown pitched roofs, masonry base, dense forest below pale limestone cliffs.
- [Colfosco roadside view by Moon & Honey Travel](https://www.moonhoneytravel.com/gran-cir-via-ferrata-dolomites/): chalet entries, road approach, wood fencing, open meadow and dramatic cliff silhouette. Photo used for stylistic comparison only, not a match to a building or camera pose.
- [Official St Vigilius Colfosco church](https://www.altabadia.org/en/poi/what-to-do-in-alta-badia/detail/poi/parish-church-st-vigilius-in-colfosco): recognizable landmark for a later source-aligned sightline. No church invented in this pilot.
- [Official Val Gardena passes](https://www.valgardena.it/en/summer-holidays-dolomites/mobility-val-gardena/dolomites-passes/): Gardena lies between Sella and Cir; characteristic skyline still requires work, outside this pilot.

## Implementation

`simulated-sella-colfosco-facade.mjs` derives approximate planes from actual
wall triangles, chooses the ten existing source IDs, reassigns only the source
wall UVs to bounded original per-building atlases, and accepts window features
only where 5�3 tested wall points are supported by the actual plane polygon
union. The final texture paints coherent timber cladding, shadows/reveals,
shutters, glazing and selective flower boxes at higher detail on the **original
wall surface**. Existing repetitive tiled hotel-grid appearance is replaced in
Colfosco only. Exactly 11 actual projecting balconies and 108 exposed source
roof fascia edges remain solid/batched geometry. Texture detail35 is purposely
simplified, detail75 includes planks and muntins. The atlas has gutters and
mipmaps. No individual building name, surveyed facade, measured balcony, church
or access connection claim; window panes represent surfaces, not interiors.

Iteration history matters. First near view showed a doorway floating above the
stone skirt; rejected. Ground/threshold checks established none of these source
walls yet has a verified supported entrance/access, so no doors, unsupported
driveways or made-up road connection. Later actual reverse75 showed mottled
black/cream upper wall interference from separate cladding geometry, and the forward75 streamed review display appeared to lose windows in adjacent
frames. The original PNG pixel audit did not confirm that second visual
impression (0 facade ROI pixels with >30 RGB delta), so it is not claimed as a
proven flicker defect. Both duplicate-surface overlay strategies are replaced
by the atlas for robustness and lower geometry budget. The final
atlas paints the original source wall rather than adding any duplicate window
or cladding surface. This avoids depth fighting by design, not by masking the
symptom. Mapped access and coarse ground alignment need an independently proven
source and next terrain pass; place the entrance at verified connected,
ground-contact point rather than draw a fake road across grass.

## Verification

- Targeted `node --test tools/simulated-sella-valley.test.mjs`: retains six
  route/detail source-planning cases, source roof rays, vegetation/LOD, no overlap,
  scope and lifecycle; added real Three.js detail35/75 both directions check of
  >60 source-supported windows, 4+ balconies, exact Float32 unchanged wall
  positions, valid normalized UVs, all new vertices within 1.25m of source AABB,
  nearest road >=33.9m, finite Y, <3,000 extra triangles and <=7M atlas pixels.
  10/10 test cases pass (latest final tests repeated after low-level refinement).
- `node tools/build-simulated-sella-valley.mjs --check`: original 30 source
  groups and 361 source plants remain unchanged, deterministic 287,798 bytes.
- No production version or cache namespace bump in isolated pilot; `ride.html`
  import changes to valley module v2 and `sw.js` includes new module v1. The root
  builder must bump version/cache once after integrating the standalone candidate
  onto current shared HEAD. No direct GitHub push or Netlify deployment.
- Real browser ordinary final frame pipeline at the two listed stations: high
  detail normal composer; low detail normal direct renderer. Initial before/after
  zoom identified a floating door, thin low-detail mullion aliasing and
  distance-dependent overlapping wall complexity. Replaced with source-wall atlas. Final evidence and proof paths below.

This is a material visual improvement of a limited scene, not a claim that the
route is photorealistic or finished. Roads and terrain are still angular, hillside
banding and featureless mountain silhouette are obvious, source buildings still
have stone skirts and no verified access paths, forest needs richer coverage.
The static normal-frame check does not certify moving-camera LOD transitions,
real trainer hardware or performance. Weather beyond golden was not rerun by
this pilot because weather is unchanged.

### Final ordinary-frame evidence

All four separate F/R × detail35/75 golden actual browser runs completed with
three consecutive stationary saddle frames (12 images total), zero JS/WebGL
errors, zero context losses, 480 actual lane contact rays (zero missing/buried),
800 foundation rays, 280 source-plant rays and 40 roof rays (zero misses).
F 51,549.98m / 1764.4 hm and R 51,466.35m / 1762.4 hm unchanged. All 30
source building groups and 361 source plants remain.

Final variant: 10 Colfosco buildings, 279 supported windows, 11 balcony meshes,
20 timber-clad facade planes, 108 source roof fascia edges. Extra geometry just
872 triangles at detail35, 1,860 at detail75; total procedural atlas pixels
1,310,720/5,242,880 respectively (about 5/20 MiB raw 4-byte pixels excluding
texture mip overhead and CPU/GPU duplicates). This is a geometric and texture
budget, not a measured physical-device FPS claim.

Actual raw PNG adjacent audit `python tools/colfosco-adjacent-frames-audit.py
<folder> --detail 35` (and 75): **zero** facade ROI pixels changing by >30 RGB
levels in each actual adjacent pair, and **zero** near-white or near-black P0
road ROI pixels across all twelve normal frames. Test only checks fixed camera
station; moving LOD transitions remain unverified. Local evidence directories:

- `vride-colfosco-pilot-atlas-final75-20261226`, F/R three PNGs and metadata each.
- `vride-colfosco-pilot-atlas-final35-20261226`, F/R three PNGs and metadata each.
- Zooms `colfosco-pilot-review-crop-0.png` baseline and
  `colfosco-pilot-final-atlas-hero-zoom.png` candidate, both cropped/upscaled for
  inspection from actual normal saddle captures (no generated mock-up).

Targeted final source suite 10/10 and deterministic source regeneration pass.
The visual improvement is limited to this village group. Area still lacks the
verified access roads, grounded lower terrain context, richer forest and
recognizable rocky Dolomite massif. Review against photo reference recommended
before shared merge; no deployment performed.
