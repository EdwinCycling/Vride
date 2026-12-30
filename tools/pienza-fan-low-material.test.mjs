// Scope and exact alpine-off condition for the bank-only material.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {isPienzaFanNamedCircuit,pienzaFanLowAltitude,pienzaFanOutsideLimestone} from '../assets/pienza-fan-support.mjs';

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

test('Stelvio limestone exclusion never changes an intersecting source mask or a malformed bound',()=>{
 const mask={minX:100,minZ:200,step:24,width:3,height:4};
 const point=(x,z)=>[x,471,z];
 assert(pienzaFanOutsideLimestone({vertices:[point(87,220),point(87.9,250)]},mask));
 assert(pienzaFanOutsideLimestone({vertices:[point(160.1,220),point(190,250)]},mask));
 assert(!pienzaFanOutsideLimestone({vertices:[point(87,220),point(161,250)]},mask));
 assert(!pienzaFanOutsideLimestone({vertices:[point(88,220),point(88,250)]},mask));
 assert(!pienzaFanOutsideLimestone({vertices:[point(100,300),point(104,250)]},{...mask,width:NaN}));
 assert(pienzaFanOutsideLimestone({vertices:[point(100,300)]},null));
 // Source mask audit: from all 12,566 Stelvio road samples and 24m raster.
 assert(pienzaFanOutsideLimestone({vertices:[point(13395.95,7226.71),point(13420.95,7251.71)]},{minX:2616,minZ:-6312,width:383,height:281,step:24}));
 const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 assert.match(page,/pienzaFanLowAltitude\(plan\)\&\&pienzaSupportModule\.pienzaFanOutsideLimestone\(plan,stelvioLimestone\)/);
 assert.match(page,/gl\.getProgramParameter\(program,gl\.LINK_STATUS\)/);
 assert.match(page,/catch\(error\)\{pienzaSupportMesh\.material=terrainMat;/);
});

test('approved circuit identity is supplied on initial start and reset; new support and motion are cached',()=>{
 const page=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),runtime=readFileSync(new URL('../assets/world-route-runtime.js',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
 assert.match(page,/pienzaFanCircuitId:circuit\?\.id/);assert.match(page,/pienzaFanCircuitId:worldSelectedCircuit\.id/);
 assert.match(runtime,/pienzaFanTurns\&\&isPienzaFanCircuitId\(pienzaFanCircuitId\)\&\&!!plannedLegs\&\&!finite\&\&!raceMode\&\&isPienzaFanTurn/);
 for(const name of ['pienza-fan-support.mjs?v=12','world-route-runtime.js?v=41','world-circuits.js?v=66','world-time-trials.js?v=39','ride-climb-records.js?v=18'])assert(page.includes(name)&&sw.includes('/assets/'+name),name);
 assert(runtime.includes('expedition-junction-trajectory.mjs?v=5')&&sw.includes('/assets/expedition-junction-trajectory.mjs?v=5'));
});
