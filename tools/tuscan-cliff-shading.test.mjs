import test from 'node:test';
import assert from 'node:assert/strict';
import { tuscanRockRegion, patchTuscanCliffShading } from '../assets/tuscan-cliff-shading.mjs';
const shader = () => ({
  fragmentShader:
    'vec3 rc=vec3(1.);\nfloat rockAmt = smoothstep(0.3, 0.7, vMix.x + (l2 - 0.3) * 0.9);\nvec3 canyonGroundNormal=normalize(cross(dFdx(vTerrainWorld),dFdy(vTerrainWorld)));\nfloat snowAmt=0.;'
});
test('bounded synthetic cliff material does not affect flat terrain, other routes or the safe distant hill', () => {
  assert.equal(tuscanRockRegion(10540, 5710, 0.31), 1);
  assert.equal(tuscanRockRegion(10540, 5710, 1), 0);
  assert.equal(tuscanRockRegion(9845, 8170, 0.2), 0);
  assert.equal(tuscanRockRegion(0, 0, 0.2), 0);
  assert.ok(tuscanRockRegion(10825, 5710, 0.5) > 0 && tuscanRockRegion(10825, 5710, 0.5) < 1);
});
test('shader patch reuses only the existing rock sampler, limits work to the steep area and preserves composable anchors', () => {
  const s = shader();
  assert.equal(patchTuscanCliffShading(s), true);
  assert.match(s.fragmentShader, /texture2D\(uRock,vTerrainWorld.zy/);
  assert.match(s.fragmentShader, /texture2D\(uRock,vTerrainWorld.xy/);
  assert.match(s.fragmentShader, /if\(tuscanMask>\.001\)/);
  assert.match(s.fragmentShader, /if\(uVrideTuscanCliffEnabled>\.5&&abs/);
  assert.equal((s.fragmentShader.match(/dFdx/g) || []).length, 1);
  assert.match(s.fragmentShader, /rc=mix\(rc,tuscanStone,tuscanMask\)/);
  assert.ok(s.fragmentShader.includes('float rockAmt = smoothstep(0.3, 0.7, vMix.x + (l2 - 0.3) * 0.9);'));
  assert.equal(patchTuscanCliffShading({ fragmentShader: 'unchanged' }), false);
  assert.equal(patchTuscanCliffShading(s), false);
});
test('only the base world terrain material receives this patch, and cache includes it', async () => {
  const fs = await import('node:fs/promises'),
    ride = await fs.readFile(new URL('../ride.html', import.meta.url), 'utf8'),
    sw = await fs.readFile(new URL('../sw.js', import.meta.url), 'utf8');
  assert.ok(ride.includes("from './assets/tuscan-cliff-shading.mjs?v=1'"));
  assert.equal((ride.match(/patchTuscanCliffShading\(s,tuscanCliffVisualEnabled\)/g) || []).length, 1);
  assert.ok(
    ride.includes(
      "segment.bayPienzaReview?.id==='bay-to-pienza-high'))patchTuscanCliffShading(s,tuscanCliffVisualEnabled)"
    )
  );
  assert.ok(sw.includes('/assets/tuscan-cliff-shading.mjs?v=1'));
});
