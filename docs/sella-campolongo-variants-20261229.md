# Campolongo roof coverage across combinations (2026-12-29)

The two independently verified open SP244 hairpin windows from the Campolongo correction are present unchanged in 17 additional route catalog entries. The source remains Veneto DBP10K Elemento stradale feature 131813 / OBJECTID 265116 (SEDE=1, FLG_ST=0), IODL 2.0. No geographic window, matcher threshold, road or terrain geometry is changed. The previous full-route and sector IDs remain protected.

## Exact scope and verification

- Extend the exact route identifier allowlist from 4 to 21, without wildcard matching.
- Each of the 17 additional entries contains exactly 12 false automatic roof spans within the same two physical windows (204 route-instance spans, not 204 physical sites).
- The complete span is checked at <=4.5 m from the official source centerline; audited upper bounds were about 4.25–4.26 m, with zero unmatched removed spans. This is classification support only, not a roadbed/elevation assertion.
- Preserve the independent BZ Gardena guard, road and terrain source profiles, existing bridge classification, geometry and weather shelter outside exact Campolongo source spans. No new bridge or shelter is invented.
- Re-run the exact four historical Campolongo tests, all 17 new route entries, and all 21 Gardena entries. Check byte-identical nonroof position/normal/instance buffers and exact shelter-mask differences.

Native A/B target: `sim-combo-sella-sella-pordoi-campolongo` at 24245 m; its return at 1042 m. Optional second open-source spans at 24603/694 m. Use synthetic offline mock trainer and the independent Campolongo-only opt-out. Gardena remains enabled for both views.
