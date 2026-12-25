import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {createWorldRoadLayout} from '../assets/ride-surface.js';
import {makeRoadIndex,makeRoadSamples} from '../assets/world-roadbed.js';
import {WORLD_TUESDAY_LOOP} from '../assets/world-tuesday-loop.js';
import {eventDescriptors,layoutFrame,planPassFurniture,standalonePassGraph,vergeClearance,worldCorner,PASS_CLEARANCE} from '../assets/mountain-pass-plan.js';
import {paintPassFace,createPassWorkshop} from '../assets/mountain-pass-art.js';
import {createPassSeries,passDetail,passGroundSampler} from '../assets/mountain-pass.js';

const g=buildWorldRouteGeometry(WORLD_MAP_GRAPH), sams=new Map(g.segments.map(s=>[s.elevationProfile,createElevationProfileSampler(s.elevationProfile)])),height=(p,d)=>sams.get(p)(d);
const layouts=new Map(g.segments.filter(s=>s.climb||s.kind==='gpx-descent').map(s=>[s.id,createWorldRoadLayout(s,height)]));
const index=makeRoadIndex(makeRoadSamples(g.segments,height)),frameAt=(id,s)=>layoutFrame(layouts.get(id),s),clear=(x,z,r)=>vergeClearance(index,x,z,r);
const data=planPassFurniture(g,frameAt,{clear}),summits=data.filter(e=>e.kind==='summit');

test('only signed timed climbs + the actual first descending edges; no humps, repeated itineraries or imaginary climbs',()=>{
  assert.equal(data.length,15);
  const timed=eventDescriptors(g).filter(e=>e.kind==='summit');
  assert.deepEqual(timed.map(e=>[e.id,e.station,e.stats.height]),[['greenfell-climb',6800,415],['stelvio-ai-climb',13920,1274],['mountain-death-native-ascent',6800,417]]);
  assert.deepEqual(summits.map(e=>[e.id,e.stats.height]),[['greenfell-climb',415],['stelvio-ai-climb',1274],['mountain-death-native-ascent',417]]);
  for(const arch of summits){const timer=timed.find(e=>e.id===arch.id);assert.ok([0,3,7,12,18,24,36].includes(timer.station-arch.station),'physical arch may move back only to a screened safe offset; timer stays unchanged');}
  assert.deepEqual(data.filter(e=>e.kind==='approach').map(e=>e.remaining),[250,250,250]);
  const down=data.filter(e=>e.kind==='descent').map(e=>[e.id,e.dir,+e.stats.km.toFixed(3),e.stats.gain]);
  assert.deepEqual(down,[['greenfell-climb',-1,6.8,315],['greenfell-descent',1,6.994,315],['stelvio-ai-climb',-1,13.92,1174],['stelvio-ridge-continuation',1,5.449,447],['mountain-death-native-ascent',-1,6.8,315],['mountain-death-native-descent',1,6.6,316]]);
  assert.equal(eventDescriptors({...g,segments:[...g.segments,...g.segments.filter(s=>s.climb)]}).length,15);
  assert.deepEqual(planPassFurniture({nodes:[],segments:[{id:'rolling',lengthMeters:950}]},()=>null),[]);
});
test('pavement clearance for both towers, all board corners and all twelve temporary platforms (including reverse routes)',()=>{
  for(const e of data){
    const f=e.f;assert.ok(Math.abs(Math.hypot(f.tx,f.tz)-1)<1e-6);
    const s=frameAt(e.id,e.station);assert.ok(Math.abs(e.f.tx*s.tx+e.f.tz*s.tz-e.dir)<.00001);
    if(e.kind==='summit'){
      for(const x of [-e.span,e.span]){const p=worldCorner(e.f,x,0);assert.ok(clear(p.x,p.z,.60));}
      assert.equal(e.decks.length,6);
      for(const d of e.decks)for(const edge of [d.near-.26,d.far+.05])for(const z of [-1.42,0,1.42]){
        const p=worldCorner(d.frame,edge*d.side,z);assert.ok(clear(p.x,p.z,.16));
      }
    }else{
      for(const k of [-1,-.5,0,.5,1]){const p=worldCorner(e.f,e.boardX+k*PASS_CLEARANCE.boardWidth/2,0);assert.ok(clear(p.x,p.z,.16));}
    }
  }
  assert.equal(planPassFurniture(g,frameAt,{clear:()=>false}).length,0);
  assert.ok(planPassFurniture(g,frameAt,{clear,ground:()=>-9000}).filter(e=>e.kind==='summit').every(e=>e.decks.length===0));
});
test('standalone Tuesday height comes from its own rendered road, exact 6800 m timer not from map mean',()=>{
  const graph=standalonePassGraph(WORLD_TUESDAY_LOOP,13794.6,station=>station===6800?416:100);
  const items=eventDescriptors(graph);assert.equal(items.length,5);const top=items.find(e=>e.kind==='summit');assert.equal(top.station,6800);assert.equal(top.stats.height,416);
  assert.ok(Math.abs(items.find(e=>e.id==='t-descent').stats.km-6.9946)<.00001);
});
function mockCanvas(){const all=[];const ctx=new Proxy({fillText(txt){all.push(txt);}},{get(target,key){return key in target?target[key]:()=>{};}});return {all,getContext:()=>ctx};}
globalThis.document={createElement:()=>mockCanvas()};
test('readable printed front and actual separate unmirrored reverse arch; no official summit altitude or invented totals',()=>{
  const e=summits[1],can=mockCanvas();paintPassFace(can,e,'nl');assert.ok(can.all.some(s=>s==='VIRTUELE HOOGTE'));assert.ok(can.all.some(s=>s==='1.274 m'));assert.ok(!can.all.join(' ').includes('2758'));
  const d=mockCanvas();paintPassFace(d,data.find(e=>e.id==='stelvio-ridge-continuation'),'nl');assert.ok(d.all.includes('−447 m'));assert.ok(d.all.includes('−8,2%'));assert.ok(d.all.includes('AFDALING'));
  const a=createPassWorkshop(T,'nl').build(e),printed=a.group.children.filter(o=>o.isMesh&&!o.isInstancedMesh);
  assert.equal(printed.length,2);assert.ok(Math.abs(printed[1].rotation.y-Math.PI)<1e-6);assert.ok(printed.every(m=>m.material.side===T.FrontSide));
  assert.equal(new Set(printed.map(m=>m.material)).size,1);assert.ok(a.fans.length>=4);
});
test('arch mesh physically above headroom over the full 7 m road; poles/footplates and spectator feet outside',()=>{
  for(const e of summits){const decor=createPassWorkshop(T).build(e);
    const instances=[];decor.group.traverse(m=>{if(m.isInstancedMesh)instances.push(m);});
    decor.group.position.set(0,0,0);decor.group.rotation.set(0,0,0);decor.group.updateMatrixWorld(true);
    const matrix=new T.Matrix4();for(const mesh of instances)for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);mesh.geometry.computeBoundingBox();
      const bounds=mesh.geometry.boundingBox.clone().applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld);
      const aboveRoad=bounds.min.x<3.50&&bounds.max.x>-3.50&&bounds.min.z<1.6&&bounds.max.z>-1.6;
      if(aboveRoad)assert.ok(bounds.min.y>=PASS_CLEARANCE.headroom-.002,'lowest material over asphalt: '+bounds.min.y);
    }
    for(const fan of decor.fans)assert.ok(Math.abs(fan.position[0])>5.3);
    assert.ok(instances.length<=25,'instanced rather than hundreds of individual rail members');}
});
test('distance streams one cached asset per station; required signage survives minimum detail; crowd never requested by low tier',()=>{
 const scene=new T.Scene(),s=createPassSeries(T,{scene,graph:g,frameAt,clear,detail:15});
 s.update({x:-1e8,z:-1e8},null,0);assert.equal(scene.children.length,0);
 const e=summits[0];s.update(e.f,null,1);const past=scene.children.length;assert.ok(past>0&&past<=4);
 s.update({x:-1e8,z:-1e8},null,2);assert.ok(scene.children.every(o=>!o.visible));s.update(e.f,null,3);assert.equal(scene.children.length,past);
 assert.equal(passDetail(15).people,false);assert.equal(passDetail(55).people,false);assert.equal(passDetail(85).people,true);assert.ok(passDetail(100).range<=240);
});

test('no physical truss bar, casing or brace pokes through either printed summit title',()=>{
 const e=summits[0],a=createPassWorkshop(T).build(e);
 a.group.position.set(0,0,0);a.group.rotation.set(0,0,0);a.group.updateMatrixWorld(true);
 const front=a.group.children.find(m=>m.isMesh&&!m.isInstancedMesh&&m.position.z>0),rect=front.geometry.parameters,z=front.position.z;
 const mtx=new T.Matrix4(),half=rect.width*.46,innerBottom=front.position.y-rect.height*.42,innerTop=front.position.y+rect.height*.42;
 a.group.traverse(mesh=>{if(!mesh.isInstancedMesh)return;mesh.geometry.computeBoundingBox();for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,mtx);const b=mesh.geometry.boundingBox.clone().applyMatrix4(mtx).applyMatrix4(mesh.matrixWorld);
   if(b.max.x<=-half||b.min.x>=half||b.max.y<=innerBottom||b.min.y>=innerTop)continue;
   assert.ok(b.max.z<z-.002&&b.min.z>-z+.002,'structure must stay behind both readable print planes');
 }});
});

test('sign and arch bases follow the actual sloping bank; a rendered retaining bank is higher than the base DEM',()=>{
 const scene=new T.Scene(),terrace=new T.Mesh(new T.BoxGeometry(6,.5,6),new T.MeshBasicMaterial());
 terrace.position.set(44,11.75,9);terrace.name='Earth and stone road support · fixture';scene.add(terrace);
 const sample=passGroundSampler(T,scene,()=>6);assert.equal(sample(44,9,13),12);assert.equal(sample(60,12,13),6);
 const physical=planPassFurniture(g,frameAt,{clear,ground:(x,z,y)=>y-1.55});
 assert.ok(physical.length);for(const item of physical)assert.ok(item.bases.every(a=>Math.abs(a.dy+1.55)<.00001));
 const sign=physical.find(e=>e.kind==='climb'),a=createPassWorkshop(T).build(sign);a.group.position.set(0,0,0);a.group.rotation.set(0,0,0);a.group.updateMatrixWorld(true);
 const boxes=[];a.group.traverse(m=>{if(!m.isInstancedMesh)return;m.geometry.computeBoundingBox();for(let i=0;i<m.count;i++){const mx=new T.Matrix4();m.getMatrixAt(i,mx);boxes.push(m.geometry.boundingBox.clone().applyMatrix4(mx).applyMatrix4(m.matrixWorld));}});
 assert.ok(boxes.some(b=>Math.abs(b.min.y-(-1.55+.016-.19/2))<.001));
 assert.ok(boxes.some(b=>b.min.y< -1.6&&b.max.y>2.4),'the post must enter the footing and connect to the actual high sign');
});

test('summit humans use existing deck anchors and nearest shared ready model budget; no low-tier or unprepared mount',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),mounted=[],disposed=[];let ready=false;const library={isHumanPrepared:(key,mode)=>ready&&mode==='screen',mountPreparedHuman(key,mode){assert.ok(ready&&mode==='screen');const body=new T.Group();body.name='vRide roadside '+key;mounted.push(body);return {body,animate(){},dispose(){disposed.push(body);}};}};
 const TT={...T,TextureLoader:class {load(url,done){done();return new T.Texture();}}};
 const series=createPassSeries(TT,{scene,graph:g,frameAt,clear,detail:35});series.setHumanModels(library);const event=series.plan.find(x=>x.kind==='summit');camera.position.set(event.f.x,event.f.y+1.5,event.f.z);series.update(event.f,camera,0,'screen');assert.equal(series.humanCount(),0);assert.equal(mounted.length,0);
 const anchors=[];scene.traverse(o=>{if(o.name==='Summit spectator anchor')anchors.push(o);});assert.ok(anchors.length>=2);const original=anchors.map(o=>[o.uuid,...o.position.toArray()]);assert.ok(anchors.every(o=>Math.abs(o.position.x)>5.3));ready=true;series.update(event.f,camera,.2,'screen');assert.equal(series.humanCount(),1);assert.equal(mounted.length,1);assert.deepEqual(anchors.map(o=>[o.uuid,...o.position.toArray()]),original);
 const active=anchors.find(p=>p.children.includes(mounted[0]));assert.ok(active&&active.visible);assert.equal(active.rotation.y,active.position.x>0?-Math.PI/2:Math.PI/2);assert.equal(active.position.y,-.006);series.update(event.f,camera,1,'composer');assert.equal(series.humanCount(),0);assert.equal(mounted[0].visible,false);
 assert.ok(active.visible && active.children.some(c=>c.isMesh && c.visible), 'atlas fills in until composer model is ready');
 series.setDetail(20);series.update(event.f,camera,2,'screen');assert.equal(series.humanCount(),0);assert.ok(disposed.includes(mounted[0]));assert.deepEqual(anchors.map(o=>[o.uuid,...o.position.toArray()]),original);
});
test('high-tier summit keeps existing distant atlas, nearby real people replace the same planes only while inside cap',()=>{
 class FakeLoader{load(url,done){const texture=new T.Texture();done(texture);return texture;}}
 const TT={...T,TextureLoader:FakeLoader},scene=new T.Scene(),camera=new T.PerspectiveCamera(),models=[];
 const series=createPassSeries(TT,{scene,graph:g,frameAt,clear,detail:80});series.setHumanModels({isHumanPrepared:()=>true,mountPreparedHuman(key){const body=new T.Group();body.name='vRide roadside '+key;models.push(body);return {body,animate(){},dispose(){}};}});const event=series.plan.find(x=>x.kind==='summit');const far={x:event.f.x+event.f.tx*77,z:event.f.z+event.f.tz*77};camera.position.set(far.x,event.f.y+1.5,far.z);series.update(far,camera,0,'composer');assert.equal(series.humanCount(),0);assert.equal(models.length,0);const anchors=[];scene.traverse(o=>{if(o.name==='Summit spectator anchor')anchors.push(o);});assert.ok(anchors.length>=2&&anchors.some(p=>p.visible&&p.children.some(m=>m.isMesh&&m.visible)));
 camera.position.set(event.f.x,event.f.y+1.5,event.f.z);for(let i=0;i<6;i++)series.update(event.f,camera,1+i*.2,'composer');assert.equal(series.humanCount(),Math.min(4,anchors.length));assert.ok(anchors.filter(p=>p.children.some(m=>m.name.startsWith('vRide roadside')&&m.visible)).every(p=>p.children.filter(m=>m.isMesh).every(m=>!m.visible)));series.update(far,camera,3,'composer');assert.equal(series.humanCount(),0);assert.ok(anchors.some(p=>p.visible&&p.children.some(m=>m.isMesh&&m.visible)));
});
