# Existing Dutch coast furniture: promenade bench finish

Baseline main .21 / 0beb9794. Reviewed existing native coastal promenade evidence
(27 December candidate) and Kijkduin F/R source contact montage (29 December).
Promenade view contains many mapped benches, but the toy-orange slats and
oversized solid black feet distract from the coast. Kijkduin is sparse; no
unsupported new furniture points are added here.

Exact shared geometry owner: `assets/simulated-coast-furniture.mjs`,
`furnitureModels().bench` instanced with the existing BGT source points,
clearance and route cache. This is the existing central coastal asset, not a
second copy or a newly invented placement. All six source routes still use it.
Official [Scheveningen renewed promenade reopening](https://www.denhaag.nl/pers/persberichten/koningin-maxima-heropent-vernieuwde-boulevard-scheveningen/)
confirms seating and revised boulevard; the municipality's
[monumental North Harbour Head bench restoration](https://www.denhaag.nl/pers/persberichten/monumentale-bank-terug-op-vertrouwde-plek-aan-noordelijk-havenhoofd/)
describes coastal wooden seating and exposure. The revised model is a
representative modern public coastal wooden seat with rounded/softened hardwood
slats, muted weathered colour, drainage gaps and slimmer marine-grey metal legs
and armrests. **Not a reconstruction of that named harbour monument or an
assertion about the actual manufacturer/dimensions of each BGT point.**

The plan's original 1.86×0.70×0.85m reserved envelope, source IDs, yaw, ground
sampling, terrain, roads, exclusion, density registration, chunk culling, tint
and shared single-batch instancing are unchanged. Actual baseline model
bounds x±.915m, y0..0.8876m, z−0.3022..0.2600m; candidate bounds x±.915,
y0..0.8431m, z−0.2964..0.2315m. This incidentally corrects the old backrest's
3.8cm overheight versus the exact reservation without changing source placement.
Geometry 408→488 triangles per instance, no extra material, texture or draw.
At maximum 313 planned bench instances in the six-route source fixture an extra
~25k triangles exist in the full model inventory, not all rendered at once
(existing 220m chunks/650m visibility unchanged). No new dependencies.

CPU: all six route source fixture tests pass, all seven furniture model
mount/finite/culling checks pass, dedicated bench mesh exact transforms/envelope
and one shared batch pass. Diagnostic real mesh CPU render before/after
`python tools/render-coast-bench-cpu.py 0beb9794 FILE.jpg` (Pillow + NumPy).
Inspected preview: more restrained coastal palette and lighter open legs;
still a simple representative bench at riding distance, no fake text/logo.

Actual native promenade F/R screenshot checks, real near/far distance detail,
source owner count and GPU draw/pacing remain release gates. No route integration
or main/Netlify publication yet.
