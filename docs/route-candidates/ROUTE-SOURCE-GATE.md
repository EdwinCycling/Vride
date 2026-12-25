# Real-road research gate (developer-only, fail closed)

Run from the repository root:

```sh
node tools/route-source-gate.mjs
node tools/route-source-gate.mjs --json
node tools/route-source-gate.mjs --dir docs/route-candidates --require-ready
node --test tools/route-source-gate.test.mjs
```

Exit `0` means the recognized source artifacts form consistent **review-only research**, never a ride approval. Exit `1` means invalid, missing, or unknown artifact(s). Exit `2` with `--require-ready` means research is structurally valid but release remains held. The validator is read-only and has no runtime import, remote calls, deployment, source rewrites, interpolation, or path around the existing private-route exclusions. The CLI intentionally cannot certify an activation; a future approved schema would need explicit independent native forward/reverse contact/clearance, grade continuity, visual and actual trainer verification plus public license/source attribution review.

It checks current Sellaronda and Télégraphe artifact names against their original source graph, source fingerprints and independent measured layers, reports missing sections and raw grade outliers, and keeps source road Z, bare-earth DTM, measured class2 pavement candidates and class17 deck observations distinct. Sella OSM way-direction adjacency is not a full legal route inspection: turn restriction relations are not in the selected source graph. The exact geodetic/CRS and raw snapshot checks remain in the companion Python and per-source tests, e.g. `sellaronda_source_proof_test.py`. The approximate distance/grade diagnostics are not trainer grades. Optional newer Pordoi cross-section and corridor data plus Télégraphe compatible-join overlay remain independently gated. The optional Pordoi native QA ribbon verifies exact original OSM topology, accepted measured sections and decoded PAT DTM row runs against source hashes, with separate tile availability metrics; even a complete local ribbon cannot approve a ride. The middle Pordoi forest window is audited separately from the upper window, including shared tile source fingerprints; null sections and gaps stay null. The 5594m Télégraphe alignment check uses a separate nested ODbL machine-readable source offer and preserves the exact original IGN road station/Z/XY; it does not substitute the OSM axis or authorize grade correction. Unknown artifacts fail closed until the developer explicitly supports their actual source schema.

`docs/route-candidates/` and `tools/` are excluded from the public Netlify build by the current allowlist. Preserve all original source artifacts and the machine-readable ODbL source offer; the research gate is not a license grant or substitute for the applicable licensing requirements.

For an independent review of not-yet-integrated optional research files, set `VRIDE_GATE_OPTIONAL_DIR` to an isolated directory containing the complete actual candidate JSON collection before running the Node test. No raw image, private GPS or synthetic route fixture is needed.

Round-three source research validates the real directed Galibier northern topology (separate forward and reverse, original incompatible Z seams, no tunnel substitution), observed Valloire and 7132m corridors, and partial Télégraphe bridge 4/5 evidence. The Valloire LiDAR index retains an exact public URL and SHA, but no exact retrieval timestamp was recorded. Separate AGEA 2023 corroboration uses public imagery locally only; no imagery or visual derivatives are redistributed and 46 later excavation stations remain unsupported. The compact Pordoi seam proof reports the actual render-only support and held links; the larger reproducible DTM context, pavement support and render mesh are intentionally not distributed. These known intermediates can be regenerated locally and are ignored by Git. See `pordoi-seam-readme.md`. None of these diagnostics certifies actual riding surfaces or releases a route.
