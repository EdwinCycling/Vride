import test from 'node:test';
import assert from 'node:assert/strict';
import { riderHeading, approachHeading, createMapProjection, buildRideMapModel, mapOverviewRadius, drawRideMap, drawMapPacers } from '../assets/ride-map-renderer.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);

test('the rider stays centered and forward is up in every direction and zoom',()=>{
  const center={x:123,z:-456};
  for(const [x,z] of [[0,-1],[1,0],[0,1],[-1,0],[3,-4]]){
    const heading=riderHeading({x,z}),length=Math.hypot(x,z);
    for(const scale of [.001,.3,25]){
      const project=createMapProjection(center,heading,scale).point;
      const [cx,cy]=project(center.x,center.z),[fx,fy]=project(center.x+x,center.z+z);
      near(cx,240);near(cy,240);near(fx,240);near(fy,240-length*scale);
    }
  }
  assert.equal(riderHeading({x:0,z:0}),null);
});
test('heading smoothing takes the short path across north and south',()=>{
  const a=179*Math.PI/180,b=-179*Math.PI/180;
  near(approachHeading(a,b,.5),Math.PI);
  near(approachHeading(null,b,.5),b);
  near(approachHeading(a,null,.5),a);
});
test('the overview includes the entire route from either end',()=>{
  const model=buildRideMapModel([{id:'a',points:[[0,0],[300,400]]},{id:'b',points:[[5000,0],[5100,0]]}],()=> 'unknown');
  const radius=mapOverviewRadius(model,['a']);
  assert.ok(radius>=500);
  assert.ok(radius<1000);
  assert.ok(mapOverviewRadius(model,[])>5000);
  assert.equal(model.features.length,0);
});
test('landscape symbols are deterministic and authored water follows the route',()=>{
  const segment={id:'forest',points:[[0,0],[1000,0]],scenery:{pond:{at:.5,side:1,offsetMeters:54,radiusAlongMeters:48,radiusAcrossMeters:30},footbridges:[{at:.25,streamWidthMeters:28,streamLengthMeters:12}]}};
  const a=buildRideMapModel([segment],()=> 'forest'),b=buildRideMapModel([segment],()=> 'forest');
  assert.deepEqual(a.features,b.features);
  const pond=a.features.find(f=>f.authored&&f.type==='water'),stream=a.features.find(f=>f.type==='stream');
  near(pond.x,500);near(pond.z,54);near(stream.x,250);near(stream.z,0);
  assert.ok(a.features.some(f=>f.type==='forest'));
});
test('drawing clips roads and shows pacer dots using the same projection',()=>{
  const points=Array.from({length:10001},(_,i)=>[i,Math.sin(i/300)*20]);
  const model=buildRideMapModel([{id:'road',points}],()=> 'unknown');
  const projection=createMapProjection({x:5000,z:0},0,1);
  let lines=0,arcs=[];
  const ctx=new Proxy({createRadialGradient:()=>({addColorStop(){}}),lineTo(){lines++;},arc(...args){arcs.push(args);}},
    {get:(o,k)=>k in o?o[k]:()=>{}});
  drawRideMap(ctx,model,projection,{selectedIds:['road'],currentId:'road'});
  assert.ok(lines<1000,'only nearby simplified chunks should be painted');
  drawMapPacers(ctx,projection,[{x:5000,z:-20,color:'#f00'},{x:9000,z:0}]);
  assert.ok(arcs.some(([x,y,r])=>Math.abs(x-240)<1e-8&&Math.abs(y-220)<1e-8&&r===4.7));
  assert.ok(arcs.every(([x,y])=>x!==4240));
});

test('terrain contours and the coastline use their supplied world coordinates',()=>{
  const model=buildRideMapModel([{id:'coast',kind:'coast',points:[[0,0],[1000,0]]}],()=> 'coastal');
  const projection=createMapProjection({x:500,z:0},.8,1);
  let samples=0,shoreSamples=0,strokes=0;
  const heightAt=(x,z)=>{samples++;return x*.15+z*.08;};
  const shorelineAtX=x=>{shoreSamples++;return 60+Math.sin(x/100)*10;};
  const ctx=new Proxy({createRadialGradient:()=>({addColorStop(){}}),stroke(){strokes++;}},
    {get:(o,k)=>k in o?o[k]:()=>{}});
  for(let i=0;i<5;i++)drawRideMap(ctx,model,projection,{selectedIds:['coast'],currentId:'coast',heightAt,shorelineAtX});
  assert.ok(samples>0);assert.ok(model.heights.size>0);assert.ok(shoreSamples>=65);assert.ok(strokes>0);
  const old=samples;for(let i=0;i<10;i++)drawRideMap(ctx,model,projection,{selectedIds:['coast'],currentId:'coast',heightAt,shorelineAtX});
  assert.equal(samples,old,'terrain samples are reused while the view is stationary');
});

test('mapped buildings, trees and hedges retain their surveyed positions',()=>{
  const mapped={buildings:[[20,30,12,8,Math.PI/2]],trees:[[40,50]],lines:[[0,10,30,10,0]],woodAt:(x,z)=>z>80};
  const model=buildRideMapModel([{id:'course',points:[[0,0],[300,0]]}],()=> 'unknown',mapped);
  const building=model.features.find(f=>f.type==='mapped-building'),tree=model.features.find(f=>f.type==='mapped-tree');
  near(building.x,20);near(building.z,30);near(building.tz,1);near(tree.x,40);near(tree.z,50);
  assert.ok(model.features.some(f=>f.type==='mapped-line'&&f.x===15&&f.z===10));
  assert.ok(model.features.some(f=>f.type==='forest'&&f.mapped));
  assert.ok(!model.features.some(f=>f.schematic));
});
