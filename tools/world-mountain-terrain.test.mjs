import test from 'node:test';import assert from 'node:assert/strict';import{WORLD_MAP_GRAPH}from'../assets/world-map-graph.js';import{buildWorldRouteGeometry}from'../assets/world-route-geometry.js';import{createElevationProfileSampler}from'../assets/world-route-runtime.js';import{clearMountainRoad,terrainHeightAt,buildRoadGroundFitSamples,fitRouteGround}from'../assets/world-mountain-terrain.js';
test('cuts protruding terrain without changing distant ground',()=>{const h=new Float32Array(101*101).fill(100);let repairs=clearMountainRoad({heights:h,gridSize:100,worldSize:1000,samples:[{x:0,z:0,y:95,tx:1,tz:0}]});assert.ok(repairs);assert.ok(terrainHeightAt(h,100,1000,0,0)<95);assert.equal(terrainHeightAt(h,100,1000,150,0),100)});
test('leaves an already clear mountain road untouched',()=>{const h=new Float32Array(101*101).fill(95);assert.equal(clearMountainRoad({heights:h,gridSize:100,worldSize:1000,samples:[{x:0,z:0,y:100,tx:1,tz:0}]}),0);assert.ok(h.every(v=>v===95));});
test('builds route terrain fit samples across paved and trail road edges',()=>{
 const fit=buildRoadGroundFitSamples([
  {x:10,y:120,z:20,tx:1,tz:0,kind:'coast'},
  {x:-8,y:250,z:3,tx:0,tz:1,kind:'trail'}
 ]);
 assert.equal(fit.length,6);
 assert.deepEqual(fit.slice(0,3).map(({x,y,z})=>[x,y,z]),[[10,120,20],[10,120,24.5],[10,120,15.5]]);
 assert.deepEqual(fit.slice(3).map(({x,y,z})=>[x,y,z]),[[-8,250,3],[-10.15,250,3],[-5.85,250,3]]);
});
test('keeps the full Coast East road surface above a coarse raised terrain grid',()=>{
 const segment=buildWorldRouteGeometry(WORLD_MAP_GRAPH).segments.find(item=>item.id==='coast-east');
 const elevation=createElevationProfileSampler(segment.elevationProfile),distance=[0];
 for(let i=1;i<segment.mapPoints.length;i++)distance.push(distance.at(-1)+Math.hypot(segment.mapPoints[i][0]-segment.mapPoints[i-1][0],segment.mapPoints[i][1]-segment.mapPoints[i-1][1]));
 const total=distance.at(-1),samples=segment.mapPoints.map(([x,z],i)=>{
  const [px,pz]=segment.mapPoints[Math.max(0,i-1)],[nx,nz]=segment.mapPoints[Math.min(segment.mapPoints.length-1,i+1)],length=Math.hypot(nx-px,nz-pz)||1,ratio=distance[i]/total;
  return{x,z,y:elevation(ratio*segment.lengthMeters),tx:(nx-px)/length,tz:(nz-pz)/length,kind:segment.kind,segmentId:segment.id};
 });
 const gridSize=860,worldSize=28000,heights=new Float32Array((gridSize+1)**2).fill(16);
 fitRouteGround({heights,gridSize,worldSize,samples:buildRoadGroundFitSamples(samples)});
 for(const p of samples)for(const offset of [-3.5,0,3.5]){
  const x=p.x-p.tz*offset,z=p.z+p.tx*offset;
  assert.ok(terrainHeightAt(heights,gridSize,worldSize,x,z)<=p.y+.12,`road buried near (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
 }
});
