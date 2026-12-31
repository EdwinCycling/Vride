import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {STRADE_2021,cropStrade2021,utm32,withStradeLidarProfile,planStrade2021Supporters} from '../assets/strade-bianche-2021.mjs';
import {validateLidarManifest,createStradeLidar,createStradeTerrainTile} from '../assets/strade-bianche-lidar.mjs';
import {stradeDustRate,createStradeDust,planStradeDogCrossing,sampleStradeDogCrossing,canStartStradeDogCrossing} from '../assets/strade-bianche-effects.mjs';
import {createStradeDogCrossings} from '../assets/strade-bianche-dogs.mjs';
import {createSienaCampoStudy} from '../assets/landscape-objects/siena-campo-kit.mjs';
import {createRaceKit} from '../assets/landscape-objects/race-kit.mjs';
import {createStradeLandCover,planStradeWoodland,mountStradeWoodland} from '../assets/strade-bianche-landscape.mjs';
import {ObjectIndex} from '../assets/landscape-objects/placement-engine.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
// Artificial north-south points test arithmetic only. They are never race data.
const input=()=>({source:{edition:2021,url:'https://example.test/fixture',license:'test only',attribution:'synthetic'},
  points:Array.from({length:1656},(_,i)=>({lat:43.3186+(1655-i)*.001,lon:11.3316,ele:null}))});
const source={url:'https://example.test/fixture',license:'test only',attribution:'synthetic',
  verticalDatum:'test datum',acquired:'2021',resolutionM:1};
function fixture(){
  const tiles=[],bytes=new Map(),n=16;
  for(const x of [0,1])for(const y of [0,1]){
    const b=new ArrayBuffer(n*n*8),v=new DataView(b);
    for(let row=0;row<n;row++)for(let col=0;col<n;col++){
      const gx=x*n+col,gy=y*n+n-1-row,i=row*n+col,ground=gx+2*gy;
      v.setFloat32(i*4,ground,true);v.setFloat32((n*n+i)*4,ground+3,true);
    }
    const file=x+'_'+y+'.f32';bytes.set(file,b);tiles.push({x,y,file,sha256:sha(Buffer.from(b))});
  }
  const manifest={schema:'vride.strade-lidar.v1',crs:'EPSG:32632',cellM:1,tileCells:n,
    origin:{easting:0,northing:0},sources:{dtm:source,dsm:source},verticalDatum:source.verticalDatum,
    coverage:{complete:true},tiles};
  const fetcher=async url=>({ok:bytes.has(url.pathname.split('/').at(-1)),
    arrayBuffer:async()=>bytes.get(url.pathname.split('/').at(-1))});
  return {manifest,bytes,fetcher};
}

test('2021 crop rejects missing evidence and preserves physical distance',()=>{
  const cropped=cropStrade2021(input());assert.equal(cropped.status,'HOLD');
  assert.ok(Math.abs(cropped.lengthM-100000)<.05);assert.equal(cropped.stations[0],0);
  assert.equal(cropped.sectorReview.length,7);assert.ok(cropped.sectorReview.every(s=>s.reviewRequired));
  assert.throws(()=>cropStrade2021({...input(),source:{edition:2021}}),/rechten/);
  const gap=input();gap.points[100].lat+=.02;assert.throws(()=>cropStrade2021(gap),/500 m/);
  const wrong=input();for(const p of wrong.points)p.lon+=.01;assert.throws(()=>cropStrade2021(wrong),/Finish/);
  const [e,n]=utm32({lat:43.3186,lon:11.3316});
  assert.ok(Math.abs(e-689063.157)<.05&&Math.abs(n-4798835.695)<.05);
  const heights=cropped.points.map((_,i)=>100+i*.1);
  const result=withStradeLidarProfile(cropped,heights,fixture().manifest);
  assert.ok(result.road.flat().every(Number.isFinite));assert.equal(result.rideHeights.length,heights.length);
  assert.equal(result.rideHeights[0],heights[0]);assert.equal(result.rideHeights.at(-1),heights.at(-1));
  assert.throws(()=>withStradeLidarProfile(cropped,heights.slice(1),fixture().manifest));
});

test('LiDAR interpolates across tiles and rejects invalid data or checksums',async()=>{
  const {manifest,bytes,fetcher}=fixture();
  assert.throws(()=>validateLidarManifest({...manifest,coverage:{complete:false}}));
  const lidar=createStradeLidar(manifest,'https://example.test/tiles/',{fetcher});
  assert.equal(lidar.sample(15.75,-16.25),null);
  await lidar.loadAround(16,-16,5);
  const s=lidar.sample(15.75,-16.25);assert.equal(s.ground,46.75);assert.equal(s.height,3);
  assert.equal(lidar.sample(500,500),null);
  const tile=createStradeTerrainTile(T,manifest,0,0,{sample:lidar.sample,colorAt:()=>0xa98b68,step:4});
  assert.ok(tile.mesh.geometry.index.count>0);tile.dispose();
  assert.throws(()=>createStradeTerrainTile(T,manifest,0,0,{sample:()=>({ground:1}),colorAt:()=>undefined}));
  lidar.dispose();assert.equal(lidar.sample(15,-15),null);
  const bad={...manifest,tiles:manifest.tiles.map(t=>({...t,sha256:'0'.repeat(64)}))};
  await assert.rejects(createStradeLidar(bad,'https://example.test/tiles/',{fetcher}).loadAround(16,-16,5),/controlesom/);
  assert.equal(bytes.size,4);
});

test('supporter signs share measured space and fail closed',()=>{
  const frameAt=s=>({x:0,z:-s,y:0,yaw:0,halfWidth:2});
  const env=()=>({index:new ObjectIndex(),ground:()=>0,roadDistance:x=>Math.max(0,Math.abs(x)-2),
    obstacleAt:()=>false,water:()=>false});
  const ok=planStrade2021Supporters({routeId:STRADE_2021.id,length:100000,frameAt,env:env()});
  assert.equal(ok.items.length,4);assert.deepEqual(ok.items.map(i=>i.kind),
    ['supporterBanner','supporterSign','supporterBanner','supporterSign']);
  assert.ok(ok.items.every(i=>i.objectId&&i.y>0&&i.label));
  const blocked=env();blocked.ground=()=>NaN;
  assert.equal(planStrade2021Supporters({routeId:STRADE_2021.id,length:100000,frameAt,env:blocked}).items.length,0);
  assert.equal(planStrade2021Supporters({routeId:'other',length:100000,frameAt,env:env()}).items.length,0);
});

test('dust responds to weather and dogs require a clear measured crossing',()=>{
  const dry={routeId:STRADE_2021.id,surface:'limestone-gravel',rain:0,wetness:0,speedMps:8};
  assert.ok(stradeDustRate(dry)>0);assert.equal(stradeDustRate({...dry,rain:.1}),0);
  assert.equal(stradeDustRate({...dry,wetness:1}),0);assert.equal(stradeDustRate({...dry,surface:'asphalt'}),0);
  const scene=new T.Scene(),dust=createStradeDust(T,scene);
  dust.update(.1,{...dry,rear:{x:0,y:0,z:0},forward:{x:1,z:0}});
  assert.ok(scene.children[0].geometry.drawRange.count>0);
  dust.update(.1,{...dry,rain:1});assert.equal(scene.children[0].geometry.drawRange.count,0);
  dust.dispose();assert.equal(scene.children.length,0);
  const crossing={routeId:STRADE_2021.id,station:500,side:1,frame:{x:0,z:0,tx:1,tz:0,halfWidth:2},
    ground:()=>0,roadSurface:()=>0,clearAt:()=>true,water:()=>false};
  const plan=planStradeDogCrossing(crossing);assert.ok(plan);assert.equal(plan.poses.length,41);
  assert.ok(sampleStradeDogCrossing(plan,.5));assert.equal(planStradeDogCrossing({...crossing,water:()=>true}),null);
  assert.equal(planStradeDogCrossing({...crossing,clearAt:()=>false}),null);
  assert.ok(canStartStradeDogCrossing({station:500,position:420,speedMps:8,movingForward:true}));
  assert.equal(canStartStradeDogCrossing({station:500,position:490,speedMps:8,movingForward:true}),false);
  assert.throws(()=>createStradeDogCrossings({getKit:()=>{},supportAt:()=>{},clearAt:()=>{},isVisible:()=>{},plans:[plan,plan]}));
});

test('Siena study has finite metre-scale geometry and releases its resources',()=>{
  const study=createSienaCampoStudy(T),box=new T.Box3().setFromObject(study.group);
  assert.ok(box.min.toArray().every(Number.isFinite)&&box.max.toArray().every(Number.isFinite));
  assert.ok(box.max.y>=102&&box.max.y<103);assert.ok(study.group.children.length>=20);
  study.dispose();assert.equal(study.group.children.length,0);
});

test('shared race kit constructs and releases both supporter objects',()=>{
  const original=globalThis.document;
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{
    get:(o,k)=>k in o?o[k]:()=>{},set:(o,k,v)=>(o[k]=v,true)});
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  try{
    const kit=createRaceKit(T),banner=kit.supporterBanner({text:'FORZA MATHIEU'}),sign=kit.supporterSign({text:'VAN DER POEL'});
    assert.ok(banner.children.length&&sign.children.length);kit.release(banner);kit.release(sign);kit.dispose();
  }finally{globalThis.document=original;}
});

test('mapped land use and LiDAR peaks drive shared, disposable woodland',async()=>{
  const ring=(d)=>[[11.3316-d,43.3186-d],[11.3316+d,43.3186-d],
    [11.3316+d,43.3186+d],[11.3316-d,43.3186+d],[11.3316-d,43.3186-d]];
  const land=createStradeLandCover({type:'FeatureCollection',features:[
    {id:'wood',properties:{landuse:'forest'},geometry:{type:'Polygon',coordinates:[ring(.01)]}},
    {id:'house',properties:{building:'yes'},geometry:{type:'Polygon',coordinates:[ring(.001)]}}
  ]},source);
  assert.equal(land.at(0,0).kind,'building');assert.equal(land.at(250,0).kind,'forest');
  assert.throws(()=>land.colorAt(5000,5000));
  const forest={at:()=>({kind:'forest',id:'wood'})};
  const scanSurface=(x,z)=>{const h=10+Math.cos(x*Math.PI/4)+Math.cos(z*Math.PI/4);
    return {ground:0,surface:h,height:h};};
  const env={index:new ObjectIndex(),ground:()=>0,roadDistance:()=>1000,obstacleAt:()=>false,water:()=>false};
  const result=planStradeWoodland({routeId:STRADE_2021.id,bounds:[-32,-32,32,32],land:forest,scanSurface,env});
  assert.ok(result.items.length>0&&result.items.every(p=>p.type==='oak'&&p.provenance==='interpreted canopy'));
  const blocked=planStradeWoodland({routeId:STRADE_2021.id,bounds:[-32,-32,32,32],land:forest,scanSurface,
    env:{...env,index:new ObjectIndex(),obstacleAt:()=>true}});
  assert.equal(blocked.items.length,0);
  const scene=new T.Scene(),texture=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);
  const entries=[],removed=[],nearLayer={addEntry:e=>entries.push(e),removeOwner:m=>removed.push(m)};
  const layer=await mountStradeWoodland(T,scene,result.items,{texture,nearLayer});
  layer.update(0,0);assert.ok(entries.length&&scene.children.length);
  layer.dispose();layer.dispose();assert.equal(scene.children.length,0);assert.ok(removed.length);texture.dispose();
});
