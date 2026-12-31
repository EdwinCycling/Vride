import test from 'node:test';
import assert from 'node:assert/strict';
import {HERRIOT_EDGES} from '../assets/james-herriot-world.mjs';
import {herriotRelief} from '../assets/james-herriot-terrain.mjs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {measureHerriotGrades} from './herriot-gradient-audit.mjs';

test('Park Rash follows a physical contour alignment with sustainable climbing in both directions',()=>{
  const source=HERRIOT_EDGES.find(e=>e.id==='herriot-park-rash-road');
  const edge=buildWorldRouteGeometry(WORLD_MAP_GRAPH).segments.find(e=>e.id===source.id);
  assert.ok(source.lengthMeters>1600&&source.lengthMeters<1750);
  for (const direction of [1,-1]) {
    const result=measureHerriotGrades(source,direction);
    assert.ok(result.peakPercent<=10,JSON.stringify(result));
    assert.equal(result.thresholds[10].meters,0);
  }
  const height=createElevationProfileSampler(edge.elevationProfile);let s=0;
  for(let i=1;i<edge.mapPoints.length;i++){
    const a=edge.mapPoints[i-1],b=edge.mapPoints[i];s+=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const delta=height(s)-herriotRelief(...b);
    assert.ok(Math.abs(delta)<4,`Excessive earthwork at ${s.toFixed(0)}m: ${delta.toFixed(2)}m`);
  }
  assert.ok(Math.abs(s-source.lengthMeters)<.02);
});
