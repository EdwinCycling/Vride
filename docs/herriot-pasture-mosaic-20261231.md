# Herriot pastoral field colour candidate — 31 Dec 2026

**Scope:** visual grass material only on current Herriot terrain demand, all ride modes. No road or graph/grade, placement, terrain heights, colliders, tree/wall/bridge positions or records change. Not a real cadastral or historic field survey.

The actual Dales source screenshots show fairly uniform ochre pasture away from the roads. Yorkshire Dales National Park references describe irregular enclosures and greener hay meadows below open moorland:
* https://www.yorkshiredales.org.uk/about-the-dales/landscapes/dales/swaledale-arkengarthdale
* https://www.yorkshiredales.org.uk/places-to-go/reeth/reeth-special-qualities/

Chosen low-cost visual approach: one seed-stable world-coordinate 512x512 linear colour/coverage map, irregular elongated warped field cells (~158 x 88 m), varying muted green tones, no drawn fake stone walls or hard field edges. Mask actual physical road segments and shoulder, fade outside Herriot bounds, on steep slopes and high moor, keep rock/snow/weather pipeline. Existing real walls and farms remain the physical landscape. One 1.33 MiB texture including conservative mip chain, no new scene mesh, no per-frame CPU updates.

CPU actual source gate: 13 Herriot physical edges, 9,168 road samples, 1,270 exact-centre checks with protected map coverage, 133,412 road mask writes, ~185ms on this machine. Five scoped tests passed including deterministic map and disconnected-edge buffer. Map checked visually and revised: larger, elongated irregular cells and shorter natural verge (colour returns 30 m from main road). Rendering quality, shader compile, actual terrain colour, performance + owner parity on normal F/R browser path remain required. Do not publish until visible improvement is confirmed.

Independent review correction: branch-independent derivatives and texture sampling (no camera-relative near ring), explicit rock/snow mask, historical pad rectangles with soft buffers, conservative minimum alpha per mip. 2,964 bilinear road and shoulder probes (max alpha 0.506/235), 101 pad centres protected, 8/8 tests. Native comparison pending.
