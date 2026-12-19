import test from 'node:test';
import assert from 'node:assert/strict';
import {blendLeuvenDistantSkirts} from '../assets/leuven-distant-skirts.js';
import {makeRoadIndex} from '../assets/world-roadbed.js';
import {terrainHeightAt} from '../assets/world-mountain-terrain.js';
test('spreads a distant abrupt embankment into a valley shoulder without modifying road or neighboring paths',()=>{
 const gridSize=160,worldSize=3200,step=worldSize/gridSize,stride=gridSize+1,half=worldSize/2;
 const samples=[];
 for(const [id,z,y,kind] of [['raised-route',0,225,'gpx-connector'],['neighbor-trail',680,23,'trail'],['neighbor-road',-730,25,'gpx-route']])
  for(let i=0;i<=2000;i+=10)samples.push({segmentId:id,segmentProgressMeters:i,x:i-1000,z,y,kind});
 const index=makeRoadIndex(samples), e=new Float32Array(stride*stride);
 for(let gz=0;gz<stride;gz++)for(let gx=0;gx<stride;gx++){
  const z=gz*step-half,x=gx*step-half;
  const wall=Math.min(1,Math.max(0,(105-Math.abs(z))/40));
  e[gz*stride+gx]=20+wall*204;
  if(x>800&&z>500)e[gz*stride+gx]=-9;
 }
 const source=e.slice(),raw=JSON.stringify(samples);
 const stats=blendLeuvenDistantSkirts({heights:e,gridSize,worldSize,samples,nearest:index.nearest,
  protectedWater:(x,z)=>Math.abs(x)<60&&Math.abs(z-460)<60,
  specs:[{id:'raised-route',from:0,to:2000,reach:910,grade:.26,transition:400}]});
 const h=(x,z,g=e)=>terrainHeightAt(g,gridSize,worldSize,x,z);
 assert.ok(stats.touched>1000&&stats.maxLift>90);
 for(const x of [-500,0,500]){
  for(const z of [-733,-730,0,2.1,676,680,686,1300])assert.equal(h(x,z),h(x,z,source));
 }
 assert.equal(h(40,460),h(40,460,source));
 assert.equal(h(1000,600),-9);
 const steepest=mesh=>Math.max(...Array.from({length:35},(_,i)=>Math.abs(h(180,i*20,mesh)-h(180,(i+1)*20,mesh))));
 assert.ok(steepest(e)<steepest(source)*.55,[steepest(e),steepest(source)]);
 assert.equal(JSON.stringify(samples),raw);
});

