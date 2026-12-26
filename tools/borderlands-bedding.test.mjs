import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
const src=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const fn=src.match(/function terrainH\(x, z\) \{[\s\S]*?\n\}/)?.[0];
assert.ok(fn);
const valleyBankFn=src.match(/function valleyConnectorBank\(x,z,base,original\)\{[\s\S]*?\n\}/)?.[0];assert.ok(valleyBankFn);
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
function evaluate({x=14525,z=5000,d=0,y=180,n=true,kind='gpx-route',world=true,real=false}={}){const near={d,y,kind,i:0};return vm.runInNewContext(valleyBankFn+'; '+fn+'; terrainH(x,z)',{x,z,smooth,Math,valleyConnectorTerrainIndex:{nearest:()=>{throw Error('Valley bank must not inspect Borderlands terrain')}},valleyOldRoadIndex:null,QA_SELLA:false,SIM_ROUTE:false,TRACK_ROUTE:false,baseH:()=>300,nearRoadApprox:()=>n?near:null,nearRoad:()=>d<280?near:null,WORLD_ROUTE:world,XMAS:false,habitatRelief:null,real,saharaRidingGround:()=>4,borderConnectorBank:(_x,_z,_b,original)=>original});}
function legacy({d=0,y=180,n=true,kind='gpx-route',world=true,real=false}={}){if(!n)return 300;if(world&&kind==='sand')return 4;if(world&&['wind','trail'].includes(kind))return 300;const k=real?smooth(6,34,d):world?smooth(18,110,d):smooth(9,62,d);return(y-.6)*(1-k)+300*k;}
test('Borderlands terrain adjustment stays local: outside 1250 m all original terrain cases are exact',()=>{for(const kind of ['sand','wind','trail','gpx-route','coast'])for(const d of [0,20,60,110,220])for(const n of [true,false])for(const world of [true,false]){const args={x:16000,d,kind,n,world};assert.equal(evaluate(args),legacy(args));}});
test('existing crown geometry is untouched in Borderlands valley',()=>{for(const d of [0,1,3,7,18])assert.equal(evaluate({d}),legacy({d}));});
test('wider land-only bank limits the peak terrain step gradient',()=>{let a=0,b=0;for(let d=0;d<280;d++){a=Math.max(a,Math.abs(legacy({d:d+1})-legacy({d})));b=Math.max(b,Math.abs(evaluate({d:d+1})-evaluate({d})));}assert(b<a*.5,{a,b});assert.equal(evaluate({d:280}),legacy({d:280}));});
test('geographic fade reaches exact original at its boundary without abrupt change',()=>{for(const d of [3,20,80,110,240]){assert.equal(evaluate({x:14525+1250,d}),legacy({d}));assert(Math.abs(evaluate({x:14525+1249,d})-legacy({d}))<.01);}});
test('special sand, wind and trail surfaces retain their existing terrain rules even inside the valley',()=>{for(const kind of ['sand','wind','trail'])for(const d of [0,30,120,240])assert.equal(evaluate({kind,d}),legacy({kind,d}));});
