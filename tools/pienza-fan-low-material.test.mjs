// Scope and exact alpine-off condition for the bank-only material.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {isPienzaFanNamedCircuit,pienzaFanLowAltitude} from '../assets/pienza-fan-support.mjs';

test('only the exact three already verified named Pienza/Bay circuits receive this physical support and prewarm',()=>{
 const accepted=WORLD_CIRCUITS.filter(def=>isPienzaFanNamedCircuit(compileWorldCircuit(WORLD_MAP_GRAPH,def))).map(def=>def.id).sort();
 assert.deepEqual(accepted,['scenic-bay-pienza','scenic-bay-pienza-return','stelvio-pienza-xl']);
 for(const def of WORLD_CIRCUITS)assert(!isPienzaFanNamedCircuit(compileWorldCircuit(WORLD_MAP_GRAPH,def),true));
 assert(!isPienzaFanNamedCircuit(null));assert(!isPienzaFanNamedCircuit({legs:[]}));
 const approved=compileWorldCircuit(WORLD_MAP_GRAPH,WORLD_CIRCUITS.find(def=>def.id==='scenic-bay-pienza'));assert(!isPienzaFanNamedCircuit({...approved,id:'future-unverified-loop'}));
});
test('finite actual mesh bounds keep all interpolated fragments below the zero alpine blend threshold',()=>{
 assert(pienzaFanLowAltitude({vertices:[[0,470,0],[1,471.32,1],[0,719.999,1]]}));
 for(const plan of [null,{vertices:[]},{vertices:[[0,720,0]]},{vertices:[[0,NaN,0]]},{vertices:[[0,Infinity,0]]}])assert(!pienzaFanLowAltitude(plan));
 const rock=readFileSync(new URL('../assets/ride-rock-projection.js',import.meta.url),'utf8');
 assert.match(rock,/alpineOnly\?'smoothstep\(720\.,900\.,vTerrainWorld\.y\)'/);
 assert.match(rock,/float alpineRock=smoothstep\(830\.,1030\.,vTerrainWorld\.y\)/);
 const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 assert.match(page,/pienzaBankBaseCompile=WORLD_ROUTE\&\&!XMAS\?terrainMat\.onBeforeCompile:null;[\s\S]*?addSteepRockProjection\(terrainMat/);
 assert.match(page,/installSnowCover\(pienzaBankMaterial,winterDepth,'ground'\)/);
 assert.match(page,/finally\{renderer\.setRenderTarget\(previousTarget\);pienzaSupportMesh\.visible=previousVisible;\}/);
 assert.match(page,/await warmPienzaBank\(\);[\s\S]*?tick\(\);/);
});
