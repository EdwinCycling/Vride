import assert from 'node:assert/strict';import test from 'node:test';
import {shapePienzaValleyShoulders} from '../assets/pienza-hills-bedding.mjs';
const n=200,worldSize=10000,step=50,half=5000,idx=(x,z)=>Math.round((z+half)/step)*(n+1)+Math.round((x+half)/step);
const road=(id,z,y,from,to)=>Array.from({length:Math.round((to-from)/10)+1},(_,i)=>({segmentId:id,x:from+i*10,z,y,tx:1,tz:0,kind:'gpx-route',segmentProgressMeters:3200+from+i*10}));
test('cuts extreme synthetic valley walls gradually while preserving road profile, outer terrain and every foreign-road guard',()=>{
 const core=road('pienza-route',0,320,-1800,1800),foreign=road('other',350,260,-1500,1500),samples=[...core,...foreign],beforeSource=JSON.stringify(samples),heights=new Float32Array((n+1)**2).fill(450),before=heights.slice();
 const result=shapePienzaValleyShoulders({heights,gridSize:n,worldSize,samples});assert.ok(result.changed>0&&result.maxCut>100&&result.protectedVertices>0);
 assert.equal(JSON.stringify(samples),beforeSource);assert.ok(heights[idx(0,-100)]<350);assert.ok(heights[idx(0,-200)]>heights[idx(0,-100)]);assert.equal(heights[idx(0,350)],450);assert.equal(heights[idx(0,300)],450);assert.equal(heights[idx(0,-1000)],450);assert.equal(heights[idx(2000,0)],450);assert.ok(heights.every((v,i)=>v<=before[i]));
});
test('does not alter terrain without an authorized target road',()=>{const heights=new Float32Array((n+1)**2).fill(300);assert.equal(shapePienzaValleyShoulders({heights,gridSize:n,worldSize,samples:road('other',0,320,-1800,1800)}).changed,0);assert.ok(heights.every(y=>y===300));});

test('index never fabricates a straight protected road between the retained before/after portions',()=>{const core=road('pienza-route',0,320,-2400,2400),heights=new Float32Array((n+1)**2).fill(450),result=shapePienzaValleyShoulders({heights,gridSize:n,worldSize,samples:core});assert.ok(result.changed>0);assert.ok(heights[idx(0,0)]<330);assert.equal(heights[idx(-2000,0)],450);assert.equal(heights[idx(2000,0)],450);});
