import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ownerHeatmapCells,ownerHeatmapCoverage} from '../assets/owner-heatmap-model.mjs';
import {heatColor} from '../assets/strava-heat-canvas.mjs';
test('private tiles combine across periods without inventing GPS',()=>{
 const part=(cells,coverage)=>({heatmap:{zoom:17,cells},coverage});
 const parts=[part([{x:67000,y:43000,intensity:1},{x:67001,y:43000,intensity:.2}],{gpsRides:2,indexedRides:1,missingIndices:1}),
  part([{x:67000,y:43000,intensity:2},{x:-1,y:0,intensity:1}],{gpsRides:2,indexedRides:2})];
 const cells=ownerHeatmapCells(parts);assert.equal(cells.length,2);assert.equal(cells[0].count,3);
 assert.ok(cells[0].bounds[0][0]<cells[0].bounds[1][0]);assert.ok(cells[0].bounds[0][1]<cells[0].bounds[1][1]);
 assert.deepEqual(ownerHeatmapCoverage(parts),{gpsRides:4,indexedRides:3,missingIndices:1,changedDuringRead:0});
 assert.deepEqual(ownerHeatmapCells([{heatmap:{zoom:14,cells:[]}}]),[]);
});
test('heat scale distinguishes fractional kernel intensities',()=>{
 assert.notDeepEqual(heatColor(.2,1),heatColor(1,1));
 assert.notDeepEqual(heatColor(1,10),heatColor(10,10));
});
