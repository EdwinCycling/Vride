# .04 release-only version and final source checks

Version command run once (`node tools/bump-version.cjs`), 1.20261230.04,
SW `icsa-shell-v519`. Code that was tested natively remains byte-identical to
e20996da (only `version.js` changed). `node --test tools/version.test.cjs` 13/13,
TypeScript and public build passed. Public prepared counts 110 base / 154 TT /
30 beta / 105 sim; revision hill-gate-roundabout-r1+windy-bay-owned-hairpin-v1+
pine-trailhead-roundabout-r1. Exact certified Windy packet unchanged.

H prototype layout/ground/water source modules are static code present in the
public assets, not sensitive data. The ordinary app never activates them:
`localTestOrigin` is localhost or 127.0.0.1, testTrainerEnabled additionally
requires synthetic trainer sessionStorage, and qaPineTerrainLed=1 is required.
None of the H-specific route aliases are in the prepared public catalogue;
worker defaults H false and ordinary browser sends it false. These files are
not in CORE_SHELL; static URLs remain technically fetchable if explicitly
requested (this is not a security boundary or public route). No experimental
art branch code or local test data in this release. Future H release requires
separate native approval. Note: deliberate direct worker API invocation is not
an ordinary supported UI path and can request graph data; production Netlify
page cannot activate H rider runtime because localhost gate is mandatory.

SHA-256 from the exact built artifact:
- ride.html `74bc01302c84f7d837b81c8fa535bf22c9a70efb7fc9730889556cd5ff888e83`
- sw.js `dce1898f4bbdcc6dc3e6c8bd4ffb1bea3ed95c56f0183b26fd1cd6a7a8259565`
- version.js `1919aa8c84d3d4531a6abb016313b1db71b6fa2e3affabcd1d00c7048f3fc6b0`
- catalogue index `2506f5558bf99911ebe20ca15f2a77ef7465093a534a8f30534a23b03d856fc2`

Native prior e20996da: ordinary Pine F/R 2925 frames / 1206 physical rays /
258 ground owner edges zero misses; exact Windy R+race proper first-frame
readiness 356 frames,252 road rays,90 arc contacts,142 actual race actor checks
zero misses; Greenfell 92/92 same visible IDs,23 valid batches,3/3 road contacts
both graphic details. Exact Windy F source unchanged + previous published .02
native pass; no duplicate GPU repeat. H prototype source remains opt-in local.
