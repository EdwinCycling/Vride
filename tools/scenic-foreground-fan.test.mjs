import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {plantGeometry,scenicPlantFootprintRadius,createScenicFanClearance} from '../assets/scenic-foreground.mjs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {harmonizeWorldRouteElevations} from '../assets/world-elevation-harmonize.mjs';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {connectStreetFanLevels} from '../assets/world-junctions.js';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),samplers=new WeakMap();
harmonizeWorldRouteElevations(graph);
const hubs=connectStreetFanLevels(graph,(profile,m)=>{if(!samplers.has(profile))samplers.set(profile,createElevationProfileSampler(profile));return samplers.get(profile)(m);});
const clearance=createScenicFanClearance(hubs);
const conflicts=[['grass',-4942.7808940229,-13328.710378233181,1.2358952005533501],['grass',-9030.021774159371,-16163.893963149852,1.0847067068447358],['drygrass',-88.41111971595276,-10658.072767548338,1.103576639869716],['grass',3389.664666059645,-20799.85014796856,1.1069758877344429],['grass',95.02512838008492,-17964.40224566934,1.0563395488564855],['grass',92.72998278471009,-23818.640506195352,1.3298747891373932],['grass',9075.037868484458,-23991.805756235477,1.2653512197663077]];
test('real Swift fan lip blocks footprints which were allowed at plant centers',()=>{
 for(const [kind,x,z,size] of conflicts){
  const radius=scenicPlantFootprintRadius(plantGeometry(THREE,kind))*size;
  assert.ok(clearance(x,z,0));assert.equal(clearance(x,z,radius),false);
 }
 assert.ok(clearance(999999,999999,1));
});
test('clearance preserves narrow natural verge outside the exact shaped pavement',()=>{
 const hub=hubs.get('scenicloop-snowridge-n0');
 assert.equal(clearance(hub.x,hub.z,0),false);
 assert.equal(clearance(hub.x+100,hub.z+100,2),true);
 assert.equal(createScenicFanClearance(null)(hub.x,hub.z,1),true);
});
test('actual model bounds include horizontal vertices of every mesh, not just roots',()=>{
 const a=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([0,5,0,3,-2,4],3));
 const b=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,6,0,8],3));
 assert.equal(scenicPlantFootprintRadius(a,b),10);
});
