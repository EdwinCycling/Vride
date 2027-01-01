import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import zlib from 'node:zlib';
import {ALBULA_WORLD_OFFSET} from '../../assets/world-map-graph.js';
import {HELD_ALBULA_GRAPH as WORLD_MAP_GRAPH} from './held-connector-fixture.mjs';
import {createAlbulaConnectorNativeTail,albulaConnectorTailProgress} from '../../assets/albula-runtime/connector-tail.mjs';
import {roadCutWeight} from '../../assets/ventoux-runtime/terrain-style.mjs';

const root=new URL('../../assets/albula-runtime/',import.meta.url);
const compiled=JSON.parse(readFileSync(new URL('compiled/compiled.json',root),'utf8'));
const index=JSON.parse(readFileSync(new URL('compiled/pack-index.json',root),'utf8'));
const connector=WORLD_MAP_GRAPH.segments.find(e=>e.id==='albula-world-approach');
const nativeRoad=WORLD_MAP_GRAPH.segments.find(e=>e.id==='albula-road-1');
const tail=createAlbulaConnectorNativeTail(connector,{offset:ALBULA_WORLD_OFFSET,origin:compiled.origin,terrainTiles:compiled.terrain.tiles});

const decodedPacks=new Map();
function localMeasuredHeight(x,z){
  const east=compiled.origin[0]+x,north=compiled.origin[1]-z;
  const id=`${String(Math.floor(east/1000)).padStart(4,'0')}_${Math.floor(north/1000)+1}`;
  const spec=compiled.terrain.tiles.find(t=>t.id===id),meta=index.tiles[id];
  assert(spec&&meta,`measured tile ${id} is available`);
  let raw=decodedPacks.get(meta.pack);if(!raw){raw=zlib.gunzipSync(readFileSync(new URL(`compiled/${meta.pack}`,root)));decodedPacks.set(meta.pack,raw);}
  const offset=meta.heightOffset,step=5,ix=Math.max(0,Math.min(200,(east-spec.bounds[0])/step)),iz=Math.max(0,Math.min(200,(spec.bounds[3]-north)/step));
  const i=Math.min(199,Math.floor(ix)),j=Math.min(199,Math.floor(iz)),u=ix-i,v=iz-j;
  const at=(a,b)=>raw.readUInt16LE(offset+2*(b*201+a))/10;
  return at(i,j)*(1-u)*(1-v)+at(i+1,j)*u*(1-v)+at(i,j+1)*(1-u)*v+at(i+1,j+1)*u*v;
}

test('native pre-roll is a clipped 150 m in-memory tail with source IDs and exact connector profile untouched',()=>{
  assert(tail);assert.equal(tail.lengthMeters,150);assert.equal(tail.syntheticSupport,true);
  assert.equal(tail.points.length,tail.elevationProfile.length);assert.equal(tail.points.length,tail.stations.length);
  assert.equal(tail.stations[0],0);assert.equal(tail.stations.at(-1),150);
  assert.equal(tail.elevationProfile[0][0],0);assert.equal(tail.elevationProfile.at(-1)[0],150);
  assert.equal(tail.id,'albula-world-approach-native-tail');
  assert.equal(connector.id,'albula-world-approach');assert.equal(nativeRoad.id,'albula-road-1');
  assert.equal(connector.lengthMeters,9657.027485392828);
  assert.equal(createAlbulaConnectorNativeTail(connector,{offset:ALBULA_WORLD_OFFSET,origin:compiled.origin,terrainTiles:[]}),null,'no unverified native terrain means no pre-roll');
});

test('native tail matches the actual connector-to-Surava position, elevation and approach tangent',()=>{
  const end=tail.nativeStationSamples.at(-1),native=nativeRoad.nativePoseAt(0);
  assert(Math.hypot(end[1]+ALBULA_WORLD_OFFSET[0]-native.x,end[3]+ALBULA_WORLD_OFFSET[1]-native.z)<.001);
  assert(Math.abs(end[2]-native.y)<.001);
  const prior=tail.nativeStationSamples.at(-2),a=nativeRoad.nativePoseAt(0),b=nativeRoad.nativePoseAt(5);
  const c=[end[1]-prior[1],end[3]-prior[3]],n=[b.x-a.x,b.z-a.z];
  const dot=(c[0]*n[0]+c[1]*n[1])/(Math.hypot(...c)*Math.hypot(...n));
  assert(dot>0.999,'connector and native road point in the same tangent direction');
});

test('all tail lane and shoulder probes are inside real Swiss tile bounds and support is explicit, not source mutation',()=>{
  assert(tail);
  for(let d=0;d<=tail.lengthMeters;d+=5){
    const i=Math.min(tail.points.length-2,Math.floor(d/5));
    const a=tail.points[i],b=tail.points[i+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l;
    for(const side of [-6.5,-2.2,0,2.2,6.5]){
      const x=a[0]+nx*side,z=a[1]+nz*side;
      const east=compiled.origin[0]+x,north=compiled.origin[1]-z;
      assert(compiled.terrain.tiles.some(t=>east>=t.bounds[0]&&east<=t.bounds[2]&&north>=t.bounds[1]&&north<=t.bounds[3]));
      const raw=localMeasuredHeight(x,z),profile=tail.elevationProfile[i]?.[1];
      assert(Number.isFinite(raw),'source LiDAR is available under every sampled lane');
      if(Math.abs(side)<=2.2){
        const fitted=raw+(profile-.18-raw)*roadCutWeight(Math.abs(side));
        assert(Math.abs((profile+.22)-fitted-.4)<.02,'native synthetic support follows exact road profile with the established 0.4 m pavement/ground datum');
      }
    }
  }
  const indexAt=10,edgePoint=tail.nativeStationSamples[indexAt],raw=localMeasuredHeight(edgePoint[1],edgePoint[3]);
  assert(Math.abs(raw-edgePoint[2])<3,'measured terrain gap is small enough for a bounded synthetic road support');
  assert.equal(tail.source,'Synthetic support for designed world connector; source LiDAR unchanged');
  assert.equal(connector.nativeStationSamples.length>tail.nativeStationSamples.length,true);
});

test('native ownership covers only the final connector tail in both directions and preserves camera-frame mapping',()=>{
  const length=connector.lengthMeters,n=tail.lengthMeters,start=length-n;
  assert.equal(albulaConnectorTailProgress({segmentId:'albula-world-approach',fromNodeId:'stelvio-gate',segmentProgressMeters:start-0.01},length,n),null);
  assert.equal(albulaConnectorTailProgress({segmentId:'albula-world-approach',fromNodeId:'stelvio-gate',segmentProgressMeters:start},length,n),0);
  assert.equal(albulaConnectorTailProgress({segmentId:'albula-world-approach',fromNodeId:'stelvio-gate',segmentProgressMeters:length},length,n),n);
  assert.equal(albulaConnectorTailProgress({segmentId:'albula-world-approach',fromNodeId:'albula-node-surava',segmentProgressMeters:0},length,n),0);
  assert.equal(albulaConnectorTailProgress({segmentId:'albula-world-approach',fromNodeId:'albula-node-surava',segmentProgressMeters:n},length,n),n);
  assert.equal(albulaConnectorTailProgress({segmentId:'albula-world-approach',fromNodeId:'albula-node-surava',segmentProgressMeters:n+0.01},length,n),null);
  for(const [d,point] of [[0,tail.nativeStationSamples[0]],[n,tail.nativeStationSamples.at(-1)]]){
    const worldX=point[1]+ALBULA_WORLD_OFFSET[0],worldZ=point[3]+ALBULA_WORLD_OFFSET[1];
    assert(Math.hypot(worldX-(connector.nativePoseAt(start+d).x),worldZ-(connector.nativePoseAt(start+d).z))<.001);
  }
});


test('75 m reverse look-ahead is display geometry only, verified by real source tiles',()=>{
 const geometry=createAlbulaConnectorNativeTail(connector,{offset:ALBULA_WORLD_OFFSET,origin:compiled.origin,terrainTiles:compiled.terrain.tiles,lengthMeters:225});
 assert(geometry);assert.equal(geometry.lengthMeters,225);
 const lookup=d=>{
  const rows=geometry.nativeStationSamples,i=rows.findIndex(p=>p[0]>=d),b=rows[i],a=rows[Math.max(0,i-1)],f=(d-a[0])/(b[0]-a[0]||1);
  return [a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f,a[3]+(b[3]-a[3])*f];
 };
 for(let d=0;d<=75;d+=5){
  const [x,y,z]=lookup(d),a=lookup(Math.max(0,d-1)),b=lookup(Math.min(225,d+1)),dx=b[0]-a[0],dz=b[2]-a[2],n=Math.hypot(dx,dz)||1;
  for(const lane of [-6.5,-2.2,0,2.2,6.5]){
   const h=localMeasuredHeight(x-dz*lane/n,z+dx*lane/n);assert(Number.isFinite(h));
   assert(Math.abs(h-y)<5.5,'Reverse display apron uses verified nearby source terrain');
  }
 }
 const [x,y,z]=lookup(75),physical=connector.nativePoseAt(connector.lengthMeters-150);
 assert(Math.hypot(x+ALBULA_WORLD_OFFSET[0]-physical.x,z+ALBULA_WORLD_OFFSET[1]-physical.z)<.001);assert(Math.abs(y-physical.y)<.001);
 const cutoff=connector.lengthMeters-150;
 assert.equal(albulaConnectorTailProgress({segmentId:'albula-world-approach',fromNodeId:'stelvio-gate',segmentProgressMeters:cutoff-1},connector.lengthMeters,150),null);
 assert.equal(albulaConnectorTailProgress({segmentId:'albula-world-approach',fromNodeId:'albula-node-surava',segmentProgressMeters:151},connector.lengthMeters,150),null);
});