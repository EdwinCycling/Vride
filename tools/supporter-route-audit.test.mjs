import {sampleFeedEdge} from '../assets/feed-edge.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {createElevationProfileSampler,createWorldRouteRuntime} from '../assets/world-route-runtime.js';
import {createWorldRoadLayout,createWorldRideSurface,connectPienzaRoadSurface,connectBorderlandsRoadSurface} from '../assets/ride-surface.js';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {planRoadsideLife,createRoadsideLife} from '../assets/ride-roadside-life.js';

const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH), profiles=new WeakMap();
function height(p,m){if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(m);}
connectPienzaRoadSurface(graph.segments,height);
connectBorderlandsRoadSurface(graph.segments,height);
const layouts=new Map(graph.segments.filter(s=>!s.logicalOnly).map(s=>[s.id,createWorldRoadLayout(s,height)]));
const index=makeRoadIndex(makeRoadSamples(graph.segments,height));
const surface=createWorldRideSurface(layouts);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const results=[];

// Ribbon triangles and route runtime are production modules. Terrain here is a
// road-relative proxy, so this test does not certify the rendered ground mesh.
test('wereldroutes: bidon op wegdek, richting en toeschouwers op veilige ankers',()=>{
 for(const circuit of WORLD_CIRCUITS.filter(c=>!c.catalogHidden)){
  const compiled=compileWorldCircuit(graph,circuit);
  for(const reverse of [false,true]){
   const legs=reverse?[...compiled.legs].reverse().map(l=>({...l,fromNodeId:l.toNodeId,toNodeId:l.fromNodeId,reverse:!l.reverse})):compiled.legs;
   const runtime=createWorldRouteRuntime({graph,startNodeId:circuit.start,itinerary:legs});
   const rideId=circuit.id, count=Math.ceil(compiled.distanceMeters/340), picks={feed:[],fans:[]};
   for(let cell=0;cell<count;cell++){
    const p=planRoadsideLife(rideId,cell);
    if(p&&p.kind in picks&&p.position<compiled.distanceMeters-12)picks[p.kind].push(p);
   }
   const selected=[...picks.feed.slice(0,3),...picks.fans.slice(0,3)];
   const row={route:rideId,direction:reverse?'reverse':'forward',feedPlans:picks.feed.length,feed:0,feedSkipped:0,fans:0,fanSkipped:0,maxSlope:0,details:[]};
   for(const p of selected)for(const detail of [30,100]){
    const scene=new THREE.Scene(), contacts=[];
    const roadAt=(s,position,lane=0)=>{
     if(s<0||s>compiled.distanceMeters)return null;
     const c=surface.sample(runtime.sampleSurfaceAt(s),lane,{});
     if(c)contacts.push({...c,station:s});
     return c;
    };
    const groundAt=(x,z)=>{const n=index.nearest(x,z,35);return n?n.y-.6:NaN;};
    const clearance=(x,z)=>index.nearest(x,z,16)?.d??Infinity;
    const feedEdgeAt=(station,lane)=>{
     const edge=sampleFeedEdge(surface,runtime.sampleSurfaceAt(station),lane,groundAt);
     if(edge)contacts.push({...edge,station});
     return edge;
    };
    const life=createRoadsideLife(THREE,{scene,roadAt,groundAt,feedEdgeAt,roadClearance:clearance,modelLibrary:{mount:()=>null,isPrepared:()=>false,request:()=>{}}});
    life.update({rideId,position:p.position,detail,time:0,maxMeters:compiled.distanceMeters});
    const centerAtPlan=roadAt(p.position,0);
    const actors=scene.children[0].children.flatMap(g=>g.children).filter(a=>centerAtPlan&&distance(a.position,centerAtPlan)<20&&a.name==='Procedural roadside person');
    const feedStation=life.audit().bidonStations[0];
    if(p.kind==='feed'){
     if(feedStation===undefined){row.feedSkipped++;continue;}
     row.feed++;
     const body=actors.find(a=>contacts.some(c=>Math.abs(c.station-feedStation)<.51&&c.lane!==0&&distance(c,a.position)<1e-5));
     assert.ok(body,`${rideId} ${row.direction} ${p.cell} ontbrekend bidonanker`);
     const edge=contacts.find(c=>Math.abs(c.station-feedStation)<.51&&c.lane!==0&&distance(c,body.position)<1e-5);
     assert.ok(edge&&Math.abs(edge.y-body.position.y)<1e-6&&edge.laneAvailable>=0&&edge.laneAvailable<=.55);
     const center=roadAt(edge.station,0);
     assert.ok((center.x-body.position.x)*Math.sin(body.rotation.y)+(center.z-body.position.z)*Math.cos(body.rotation.y)>1);
     const arm=body.children.find(c=>c.isGroup&&c.position.x>.2&&c.children.some(b=>b.isGroup));
     assert.ok(arm,`${rideId} uitreikarm`);
     body.updateWorldMatrix(true,true);
     const hand=arm.localToWorld(new THREE.Vector3(.01,-.44,.08));
     const toward=((hand.x-body.position.x)*(center.x-body.position.x)+(hand.z-body.position.z)*(center.z-body.position.z))/distance(center,body.position);
     assert.ok(toward>.25,`${rideId} bidon reikt niet naar rijder: ${toward}`);

     const a=roadAt(edge.station-.1,edge.lane),b=roadAt(edge.station+.1,edge.lane);
     if(a&&b){const slope=Math.abs(b.y-a.y)/Math.max(.001,distance(a,b));row.maxSlope=Math.max(row.maxSlope,slope);}
    }else{
     if(!actors.length){row.fanSkipped++;continue;}
     row.fans+=actors.length;
     for(const actor of actors){
      const {x,y,z}=actor.position;
      assert.ok(Math.abs(y-groundAt(x,z))<1e-6,`${rideId} grondanker`);
      assert.ok(clearance(x,z)>=4.4-1e-6,`${rideId} wegafstand`);
     }
    }
   }
   results.push(row);
  }
 }
 assert.ok(results.length>0&&results.some(r=>r.feed>0)&&results.some(r=>r.fans>0));
 console.log('WORLD_SUPPORTERS',JSON.stringify({
  circuits:results.length/2,directions:results.length,feed:results.reduce((a,r)=>a+r.feed,0),
  feedSkipped:results.reduce((a,r)=>a+r.feedSkipped,0),fans:results.reduce((a,r)=>a+r.fans,0),
  fanSkipped:results.reduce((a,r)=>a+r.fanSkipped,0),maxSlope:Math.max(...results.map(r=>r.maxSlope)),
  skipped:results.filter(r=>r.feedSkipped||r.fanSkipped).map(({route,direction,feedSkipped,fanSkipped})=>({route,direction,feedSkipped,fanSkipped})),
  routes:results.filter(r=>r.direction==='forward').map(r=>r.route)
 }));
});

test('toeschouwers op de gemodelleerde native Valley- en Leckhampton-grond',async()=>{
 const {buildNativeValleyTerrain}=await import('../assets/native-valley-terrain.mjs');
 const {buildNativeLeckTerrain}=await import('../assets/native-leckhampton-terrain.mjs');
 const {createLeckhamptonTerrain}=await import('../assets/native-loop-region.mjs');
 const {LECK_FRAME}=await import('../assets/native-leckhampton-world.mjs');
 const {readFileSync}=await import('node:fs');
 const raw=readFileSync(new URL('../assets/leckhampton.js',import.meta.url),'utf8');
 const data=JSON.parse(raw.slice(raw.indexOf('= {"name"')+2).trim().replace(/;$/,''));
 const osm=readFileSync(new URL('../assets/leckhampton_osm.js',import.meta.url),'utf8');
 data.osm=JSON.parse(osm.slice(osm.indexOf('= {')+2).trim().replace(/;$/,''));
 const samples=makeRoadSamples(graph.segments,height);
 const noise={fbm:(x,z)=>.4+.2*Math.sin(x+z),ridged:(x,z)=>.28+.1*Math.sin(x-z),sunFlat:{x:.8,z:.6}};
 const common={THREE,noise,sunDir:{x:.4,y:.75,z:.5},coarseHeightAt:(x,z)=>79+.0005*x+.001*z,coarseGrid:{x0:-21000,z0:-21000,step:50,nx:840,nz:840},worldSamples:samples};
 const valley=buildNativeValleyTerrain(common);
 const leck=buildNativeLeckTerrain({...common,data,survey:createLeckhamptonTerrain(data,LECK_FRAME)});
 const terrain=(x,z)=>valley.heightAt(x,z)??leck.heightAt(x,z)??NaN;
 const clearance=(x,z)=>index.nearest(x,z,16)?.d??Infinity;
 let anchors=0,steep=0,maxSlope=0,groups=0;
 for(const id of ['alpine-valley','alpine-valley-reverse','leckhampton','leckhampton-reverse']){
  const circuit=WORLD_CIRCUITS.find(c=>c.id===id),compiled=compileWorldCircuit(graph,circuit);
  const runtime=createWorldRouteRuntime({graph,startNodeId:circuit.start,itinerary:compiled.legs});
  for(let cell=0;cell<Math.ceil(compiled.distanceMeters/340);cell++){
   const p=planRoadsideLife(id,cell);if(p?.kind!=='fans'||p.position>=compiled.distanceMeters-12)continue;
   const scene=new THREE.Scene();
   const life=createRoadsideLife(THREE,{scene,roadAt:(s,position,lane=0)=>s<0||s>compiled.distanceMeters?null:surface.sample(runtime.sampleSurfaceAt(s),lane,{}),groundAt:terrain,roadClearance:clearance,modelLibrary:{mount:()=>null,isPrepared:()=>false,request:()=>{}}});
   life.update({rideId:id,position:p.position,detail:100,time:0,maxMeters:compiled.distanceMeters});
   const actors=scene.children[0].children.flatMap(g=>g.children).filter(a=>a.name==='Procedural roadside person');
   if(actors.length)groups++;
   for(const a of actors){
    const {x,y,z}=a.position;assert.ok(Math.abs(y-terrain(x,z))<1e-6);assert.ok(clearance(x,z)>=4.4-1e-6);
    anchors++;
    const dx=(terrain(x+.12,z)-terrain(x-.12,z))/.24,dz=(terrain(x,z+.12)-terrain(x,z-.12))/.24;
    if(Number.isFinite(dx)&&Number.isFinite(dz)){const slope=Math.hypot(dx,dz);maxSlope=Math.max(maxSlope,slope);if(slope>.5)steep++;}
   }
  }
 }
 assert.ok(anchors>0&&groups>0);
 console.log('NATIVE_SUPPORTERS',JSON.stringify({anchors,groups,steep,maxSlope,terrain:'native meshes with synthetic outer coarse terrain'}));
});

test('smalle trails en zand leveren veilige handoff-ankers in beide richtingen',async()=>{

 let trail=0,sand=0,rejected=0;
 for(const seg of graph.segments.filter(s=>['trail','sand'].includes(s.kind)&&layouts.has(s.id))){
  for(const ratio of [.1,.25,.5,.75,.9])for(const direction of [-1,1])for(const side of [-1,1]){
   const ref={id:seg.id,ratio,direction,laneFactor:1};
   const center=surface.sample(ref,0,{});if(!center)continue;
   const ground=()=>center.y-.6;
   const edge=sampleFeedEdge(surface,ref,side*.1,ground);
   assert.ok(edge,`${seg.id} ${ratio} ${direction} ${side}`);
   assert.ok(Number.isFinite(edge.y)&&distance(edge,center)>.3);
   assert.ok(edge.laneAvailable>=0&&edge.laneAvailable<=.55);
   if(seg.kind==='trail'){
    trail++;
    assert.ok(Math.abs(edge.y-ground())<1e-6);
    assert.equal(sampleFeedEdge(surface,ref,side*.1,()=>center.y+5),null);
    assert.equal(sampleFeedEdge(surface,ref,side*.1,(x,z)=>center.y+10*x),null);
    rejected+=2;
   }else{
    sand++;assert.ok(Math.abs(edge.y-surface.heightAt(center,edge.x,edge.z,center.y))<1e-6);
   }
  }
 }
 assert.ok(trail>0&&sand>0&&rejected>0);
 console.log('FEED_EDGE',JSON.stringify({trail,sand,rejected}));
});
