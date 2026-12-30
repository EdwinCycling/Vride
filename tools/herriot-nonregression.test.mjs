import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createScenePlacementProbe} from '../assets/landscape-objects/scene-placement-probe.mjs';
import {shouldMountHerriotTerrain} from '../assets/herriot-terrain-demand.mjs';
import {WORLD_MAP_GRAPH,selectWorldExpeditionGraph} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';

test('legacy small support blocks its bounds; only explicit Herriot access uses the physical triangle',()=>{
 const scene=new T.Scene(),g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([0,2,0,0,2,5,5,2,0],3));
 const mesh=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));mesh.name='Earth and stone road support · test';scene.add(mesh);
 const areas=[{x:3,z:3,radius:12}];const old=createScenePlacementProbe(T,scene,{areas});const mixed=createScenePlacementProbe(T,scene,{areas,herriotSupport:true});
 assert.equal(old(4,4,1,3),true);assert.equal(mixed(4,4,1,3),true);
 assert.equal(mixed(4,4,1,3,{groundContact:true,groundY:0}),false);
 assert.equal(mixed(1,1,1,3,{groundContact:true,groundY:0}),true);
 assert.equal(mixed.supportHeightAt(1,1,0),2);assert.equal(mixed.supportHeightAt(4,4,0),null);
 assert.equal(mixed(1,1,1,3,{groundContact:true,groundY:2}),false);
});
test('remote fine terrain may be skipped only for known distant fixed routes',()=>{
 const graph=buildWorldRouteGeometry(selectWorldExpeditionGraph(WORLD_MAP_GRAPH,new Set()));
 const circuit=id=>compileWorldCircuit(graph,WORLD_CIRCUITS.find(c=>c.id===id));
 assert.equal(shouldMountHerriotTerrain(null,graph),true);
 assert.equal(shouldMountHerriotTerrain(circuit('greenfell-alpine-valley'),graph),false);
 assert.equal(shouldMountHerriotTerrain(circuit('herriot-grand-tour'),graph),true);
 assert.equal(shouldMountHerriotTerrain(circuit('scenicloop-snowridge'),graph),true);
 assert.equal(shouldMountHerriotTerrain({legs:[{edgeId:'unknown'}]},graph),true);
 assert.equal(shouldMountHerriotTerrain({legs:[{edgeId:'cross'}]},{segments:[{id:'cross',mapPoints:[[-28000,-14000],[0,-14000]]}]}),true);
});
