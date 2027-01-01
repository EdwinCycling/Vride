import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createAlbulaTileProvider,createAlbulaCanopyProvider} from '../../assets/albula-runtime/terrain-packs.mjs';
import {WORLD_MAP_GRAPH,ALBULA_WORLD_OFFSET} from '../../assets/world-map-graph.js';
import {makeRailStations,railPoseAt} from '../../assets/albula-runtime/railway.mjs';
import {pointAt,profileHeight} from '../../assets/ventoux-runtime/study-model.mjs';
import {terrainAppearance,contextAppearance} from '../../assets/ventoux-runtime/terrain-style.mjs';
const base=new URL('../../assets/albula-runtime/',import.meta.url),compiled=new URL('compiled/',base);
const json=p=>JSON.parse(readFileSync(new URL(p,base),'utf8'));
const data=json('compiled/compiled.json'),canopy=json('compiled/canopy.json');
test('packed real Swiss terrain and canopy decode through the browser adapter without external requests',async()=>{
 const restore=globalThis.fetch,calls=new Map();
 globalThis.fetch=async input=>{const url=new URL(input);assert(url.href.startsWith(base.href));calls.set(url.href,(calls.get(url.href)??0)+1);return new Response(readFileSync(url));};
 try{
  const tileProvider=createAlbulaTileProvider(compiled),canopyProvider=createAlbulaCanopyProvider(base),tiles=data.terrain.tiles.slice(0,2);
  for(const t of tiles){const {height,image}=await tileProvider(t.id);assert.equal(height.byteLength,201*201*2);const webp=Buffer.from(await image.arrayBuffer());assert.equal(webp.toString('ascii',0,4),'RIFF');assert.equal(webp.toString('ascii',8,12),'WEBP');const meta=canopy.tiles.find(x=>x.id===t.id);const c=await canopyProvider(meta);assert.equal(c.byteLength,meta.count*5);}
  await tileProvider(tiles[0].id);await canopyProvider(canopy.tiles.find(t=>t.id===tiles[0].id));assert([...calls.values()].every(n=>n===1),'Pack caches reuse requests');
 }finally{globalThis.fetch=restore;}
});
test('measured local road centreline and station height agree with native world pose',()=>{
 for(const source of data.edges){source.stations=source.elevationProfile.map(p=>p[0]);const edge=WORLD_MAP_GRAPH.segments.find(e=>e.id===source.id);
  for(const fraction of [0,.013,.25,.49,.8,1]){const d=edge.lengthMeters*fraction,p=pointAt(source,d),native=edge.nativePoseAt(d);assert(Math.hypot(native.x-ALBULA_WORLD_OFFSET[0]-p[0],native.z-ALBULA_WORLD_OFFSET[1]-p[1])<.001);assert(Math.abs(profileHeight(source.elevationProfile,d)-native.y)<.001);}
 }
});
test('Swiss altitude settings are isolated from the default Ventoux appearance',()=>{
 const p=[6000,800,2300,.05,null];assert.deepEqual(terrainAppearance(...p),terrainAppearance(...p,'ventoux'));
 assert(terrainAppearance(...p,'albula').rock<terrainAppearance(...p,'ventoux').rock);
 const a=terrainAppearance(500,500,2100,.05,null,'albula');assert(contextAppearance(500,500,2100,.05,a,'albula').meadow>=contextAppearance(500,500,2100,.05,a,'ventoux').meadow);
});
test('native rendering keeps existing placement and headlamp; train is separate and French landmarks gated',()=>{
 const ride=readFileSync(new URL('../../assets/ventoux-runtime/ride-scene.mjs',import.meta.url),'utf8');const adapter=readFileSync(new URL('world-scene.mjs',base),'utf8');
 assert.match(ride,/renderExternal\(hostCamera,bike,offset,lighting=\{\},placement=null,playing=true\)/);
 assert.match(ride,/syncRideHeadlamp\(sharedHeadlamp,trainView\?null:lighting.headlamp,offset\)/);
 assert.match(ride,/placements.update\(trainView\|\|preparingPlacement&&\(document.hidden\|\|!startupPlacementSettled\(\)\)\?null:placement,camera\)/);
 assert.match(ride,/const summitSign=region==='ventoux'\?/);assert.match(ride,/if\(summitSign&&summitSign.x/);
 assert.match(ride,/mesh.userData\.placementGround=true;mesh.receiveShadow=true/);
 assert.match(adapter,/renderExternal\(camera,bike,offset,lighting,placement,playing\)/);
 assert.match(adapter,/seekPosition\(p.x-offset\[0\],p.y,p.z-offset\[1\]\)/);
});
test('all selectable Albula road lanes have surveyed source coverage; missing rail coverage is explicitly held',async()=>{
 const restore=globalThis.fetch;globalThis.fetch=async input=>{const url=new URL(input);assert(url.href.startsWith(base.href));return new Response(readFileSync(url));};
 try{
  const provider=createAlbulaTileProvider(compiled),tiles=new Map(data.terrain.tiles.map(t=>[t.id,t])),loaded=new Map();let checked=0;const misses=[];let edgeName="",station=0,laneOffset=0;
  async function lane(x,z){const e=data.origin[0]+x,n=data.origin[1]-z,id=String(Math.floor(e/1000)).padStart(4,'0')+'_'+String(Math.floor(n/1000)+1).padStart(4,'0');
   if(!tiles.has(id)){misses.push({edgeName,station,laneOffset,id,x,z});return;}const t=tiles.get(id);if(!loaded.has(id))loaded.set(id,new DataView((await provider(id)).height));
   const grid=loaded.get(id),i=Math.min(199,Math.max(0,Math.floor((e-t.bounds[0])/5))),j=Math.min(199,Math.max(0,Math.floor((t.bounds[3]-n)/5)));
   for(const at of [j*201+i,j*201+i+1,(j+1)*201+i,(j+1)*201+i+1])assert.notEqual(grid.getUint16(at*2,true),65535,`No data ${id} (${i},${j})`);checked++;
  }
  async function scan(length,pose,width){for(let d=0;d<=length;d=Math.min(length,d+25)){const a=pose(Math.max(0,d-3)),b=pose(Math.min(length,d+3)),q=pose(d),dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;
    for(const k of [-width,0,width]){station=d;laneOffset=k;await lane(q[0]-dz/l*k,q[1]+dx/l*k);}if(d===length)break;}}
  for(const edge of data.edges){edgeName=edge.id;edge.stations=edge.elevationProfile.map(x=>x[0]);await scan(edge.lengthMeters,d=>pointAt(edge,d),2.2);}
  edgeName="albula-rail";const rail=makeRailStations(data.rail);await scan(rail.at(-1).d,d=>{const q=railPoseAt(rail,d);return [q.x,q.z];},.5);
  assert(!misses.some(m=>m.edgeName!=='albula-rail'),'Road source coverage incomplete');
  assert(checked>9000&&misses.length>0);assert(!WORLD_MAP_GRAPH.segments.some(e=>e.id==='albula-rail'));
  console.log(`Albula survey coverage: ${checked} valid three-lane probes, ${loaded.size} real source tiles; held rail missing ${misses.length} probes at ${misses[0].station}–${misses.at(-1).station}m in ${[...new Set(misses.map(x=>x.id))].join(', ')}`);
 }finally{globalThis.fetch=restore;}
});
