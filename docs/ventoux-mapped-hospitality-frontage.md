# Ventoux: mapped hospitality identity in native Bédoin facades

Only a named source POI strictly and unambiguously inside a single existing
mapped building footprint, with no conflicting name/use or second venue,
receives an illustrative storefront name. No logos, proprietary imagery,
invented exterior terrace, awning, floor plan, land use, terrain, route or
building-footprint alteration. Reuse the existing native facade plaque plane,
material/texture factory and shop-frame/glass batches; palettes vary by
business type. Detailed facade only, proper front side facing the mapped
roadway; sign is at most 82% of that measured face width and 0.19 m outside it.

Actual Ventoux source contains 32 suitable named-POI/footprint associations
(27 restaurants, 2 cafés, 2 bars, 1 hotel). This is a source inventory, not a
claim that all 32 are visible or mounted on every route.

## Actual ordinary native ride comparison

Exact .06 vs scoped candidate 7dc969ad, ordinary Bédoin TT up/down chooser,
synthetic trainer and native WebGL. Four high-detail forward stations (25,
35, 95, 145 m) compared same camera positions; separate reverse TT selected
with four stations in the final 190 m. Forward and reverse candidate have
the same eight named mapped plaque IDs, actual transforms/dimensions and
source faces once the fine village tile is loaded. The first reverse window
at 190 m to finish has no mounted plaques as the adjacent village tile is
still coarse, consistent with the existing detailed facade policy.

- 24/24 real native asphalt ray checks and bicycle fitting across eight
  candidate stations; no browser errors.
- All eight sign rays from the actual mapped roadway are clear in both
  directions; actual sign plane is 0.19 m outward, height above native
  ground 2.40–3.63 m, road-centre clearance 5.41–26.48 m.
- Forward natural views witness Restaurant le Grillon, Portail de L'Olivier,
  Favolsa Pizza and Le Flandrien at selected stations; reverse sees Le Petit
  Paul, Pasta e Basta and Le Grillon. Some shaded/distant signs are not
  legible from all camera angles. Illustrative palette and lettering, not
  verified external signage artwork.
- Same-camera before/after close crop of Le Grillon shows the new plaque
  on the original building. The other facade shapes, road and ground
  are unchanged. This is a targeted visual identity improvement, not
  a claim of full village quality or a complete ride.

| Forward station | Baseline draws / triangles | Candidate draws / triangles | A/B p95 ms (34 frames each) |
| --- | ---: | ---: | ---: |
| 25 m | 1,500 / 14,430,438 | 1,506 / 14,429,234 | 50.0 / 50.0 |
| 35 m | 1,567 / 14,686,976 | 1,573 / 14,685,772 | 33.4 / 33.4 |
| 95 m | 1,856 / 13,686,901 | 1,860 / 13,685,693 | 66.7 / 50.0 |
| 145 m | 906 / 14,569,684 | 909 / 14,568,474 | 50.0 / 50.0 |

No observed sampled timing regression; +3–6 draws, ~1.2k fewer triangles
from the shared storefront mesh substitution. Rebased unchanged native
source onto approved standalone Glandon .07; no Glandon source touched.
The private Ventoux terrain retention experiment remains HOLD and is not
included.
