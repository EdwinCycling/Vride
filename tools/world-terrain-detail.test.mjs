import test from 'node:test';
import assert from 'node:assert/strict';
import { terrainPatchHeight, worldTerrainPatchConfig } from '../assets/world-scenery.js';
test('terrain detail is a small bounded tile with five metre spacing',()=>{const c=worldTerrainPatchConfig();assert.equal(c.spacing,5);assert.ok((c.subdivisions+1)**2<5000);assert.ok(c.updateDistance<c.halfSize);});
test('tile blends into base terrain, protects road clearance and limits scenery offset',()=>{assert.equal(terrainPatchHeight(100,120,0,false),100);assert.equal(terrainPatchHeight(100,120,50,true),100.025);assert.ok(terrainPatchHeight(100,120,50,false)<=100.275);assert.ok(terrainPatchHeight(100,90,50,false)>=100);});
