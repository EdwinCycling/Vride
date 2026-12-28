import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {locateVentouxMarkers} from './road-markers.mjs';
import {pointAt} from './study-model.mjs';

test('documented D974 marker follows the measured road profile',()=>{
  const data=JSON.parse(readFileSync(new URL('../ventoux-runtime/compiled/compiled.json',import.meta.url)));
  const [marker]=locateVentouxMarkers(data.edges);
  assert.equal(marker.number,'26');assert.equal(marker.elevation,1077);
  const edge=data.edges.find(e=>e.id===marker.edgeId),p=edge.elevationProfile;
  assert.ok(p.some((v,i)=>i&&Math.min(v[1],p[i-1][1])<=1077&&Math.max(v[1],p[i-1][1])>=1077));
  assert.ok(Number.isFinite(marker.x)&&Number.isFinite(marker.z)&&Number.isFinite(marker.angle));
  assert.equal(locateVentouxMarkers([]).length,0);
});
