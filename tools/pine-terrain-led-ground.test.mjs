import test from 'node:test';
import assert from 'node:assert/strict';
import {planPineTerrainLedGround,createPineTerrainLedSeamBase} from '../assets/pine-terrain-led-ground.mjs';
import {createPineTerrainLedWaterField} from '../assets/pine-terrain-led-water.mjs';
const grid={x0:0,z0:0,step:65,nx:22,nz:18};
const samples=Array.from({length:301},(_,i)=>({x:200+i*3,z:500,y:45+i*.03,tx:1,tz:0,kind:'trail',segmentId:'pine-hollow-mtb',segmentProgressMeters:i*3}));
const base=()=>15,natural=(x,z)=>45+(x-200)*.01;
const bridge={x:400,z:500,tx:1,tz:0,roadY:47,deckLengthMeters:4.6,streamWidthMeters:28,waterDropMeters:.72,channelDepthMeters:2.6};
const pond={x:850,z:570,tx:1,tz:0,nx:0,nz:1,radiusAlongMeters:48,radiusAcrossMeters:30,basinDepthMeters:6,waterDepthMeters:1.1};
test('one adaptive parent-cell owner has exact boundaries, fine water cells and no protected overlaps',()=>{
 const water=createPineTerrainLedWaterField(natural,pond,[bridge]);
 const plan=planPineTerrainLedGround({samples,grid,baseHeight:base,naturalHeight:natural,waterHeight:water.height,pond,bridges:[bridge],protectedCell:(i,j)=>i===1&&j===7,corridor:110});
 assert.ok(plan.stats.fineTriangles>0);
 assert.ok(plan.stats.waterSpacing.some(s=>s<.5));
 assert.equal(plan.hole.contains(1,7),false);
 assert.equal(plan.heightAt(97.5,487.5),null);
 assert.ok(Math.abs(plan.heightAt(400,500)-(47-.72-2.6))<.08);
 assert.ok(Math.abs(plan.heightAt(850,570)-water.basin.floor)<.08);
 let seam=0;
 for(const c of plan.fine.values()){
   const edge=c.ox+c.N*c.spacing;
   if(plan.fine.has((c.i+1)+c.j*1048576)||!plan.hole.contains(c.i+1,c.j))continue;
   for(let j=1;j<10;j++){let z=c.oz+j*grid.step/10,a=plan.heightAt(edge-.0001,z),b=plan.heightAt(edge+.0001,z);seam=Math.max(seam,Math.abs(a-b));}
 }
 assert.ok(seam<.002,`fine/broad seam ${seam}`);
});
test('seam datum equals road shelf only near the head and tail, never connects disjoint runs',()=>{
 const seam=createPineTerrainLedSeamBase(base,samples,900);
 assert.ok(Math.abs(seam(200,500)-44.38)<.001);
 assert.equal(seam(650,560),15);
 assert.equal(seam(100,300),15);
});