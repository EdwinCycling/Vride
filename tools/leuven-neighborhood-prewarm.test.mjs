import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const ride=await fs.readFile(new URL('../ride.html',import.meta.url),'utf8');
const src=await fs.readFile(new URL('../assets/leuven-neighborhood.js',import.meta.url),'utf8');
test('Leuven prewarm uses one asset promise per family and reuses actual target instances',()=>{
 assert.match(src,/const ensureModels=\(\)=>modelLoadPromise\?\?=/);
 assert.match(src,/const ensureAnimals=\(\)=>animalLoadPromise\?\?=/);
 assert.match(src,/if\(detail>=48\)ensureAnimals\(\)/);
 assert.match(src,/if\(!prewarmInstances.length\)return/);
 assert.match(src,/if\(performance.now\(\)-started>deadlineMs\)return/);
 assert.match(src,/renderer\.compileAsync\(stage,camera\)/);
 assert.match(src,/finally\{renderer\.setRenderTarget\(previousTarget\);uploadTarget\.dispose\(\);\}/);
});
test('Leuven prewarm only runs for a Leuven-containing route at high detail before readiness',()=>{
 assert.match(ride,/hasLeuvenRouteScenery = WORLD_ROUTE && worldRouteSamples.some\(p=>p.segmentId==='leuven-city-route'\)/);
 assert.match(ride,/hasLeuvenRouteScenery && leuvenNeighborhoodLayer && settings.graphicsDetail >= 65/);
 assert.match(ride,/mountLeuvenNeighborhood\(THREE,scene,leuvenNeighborhood,meshH,renderer,camera\)/);
 assert.ok(ride.indexOf('await leuvenNeighborhoodLayer.prewarmRouteDetail')<ride.indexOf("traceRide('route-ready'"));
});
