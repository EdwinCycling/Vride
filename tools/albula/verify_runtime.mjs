import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {decodeCanopyTile} from '../../assets/ventoux-runtime/canopy-data.mjs';
import {makeRailStations,railPoseAt,railPhase} from '../../assets/albula-runtime/railway.mjs';
const root=new URL('../../assets/albula-runtime/',import.meta.url);
const read=p=>readFileSync(new URL(p,root)),json=p=>JSON.parse(read(p));
const manifest=json('manifest.json');
assert.equal(manifest.schema,'vride.albula.runtime.v1');
const seen=new Set();
for(const f of manifest.files){
  assert.match(f.path,/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.[a-zA-Z0-9.]+$/);
  assert(!seen.has(f.path));seen.add(f.path);
  const bytes=read(f.path);
  assert.equal(bytes.length,f.bytes,f.path);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sha256,f.path);
}
const data=json('compiled/compiled.json'),index=json('compiled/pack-index.json');
assert.equal(data.schema,'vride.albula.scene.v1');
assert.equal(index.schema,'vride.albula.packs.v1');
assert.equal(data.terrain.tiles.length,124);
assert.equal(data.terrain.stepMeters,5);
const packs=new Map();
for(const p of index.packs){
  const compressed=read('compiled/'+p.file);
  assert.equal(compressed.length,p.bytes);
  assert.equal(createHash('sha256').update(compressed).digest('hex'),p.sha256);
  packs.set(p.file,gunzipSync(compressed));
}
for(const t of data.terrain.tiles){
  const [x,n]=t.id.split('_').map(Number);
  assert.deepEqual(t.bounds,[x*1000,(n-1)*1000,(x+1)*1000,n*1000],t.id);
  const entry=index.tiles[t.id],pack=packs.get(entry.pack);
  assert.equal(entry.heightLength,201*201*2);
  assert(entry.imageOffset+entry.imageLength<=pack.length);
  assert.equal(pack.toString('ascii',entry.imageOffset,entry.imageOffset+4),'RIFF');
  assert.equal(pack.toString('ascii',entry.imageOffset+8,entry.imageOffset+12),'WEBP');
}
const canopy=json('compiled/canopy.json'),canopyPacks=new Map();
assert.equal(canopy.schema,'vride.albula.canopy.v1');
assert.equal(canopy.tiles.length,data.terrain.tiles.length);
assert.equal(canopy.sources.length,canopy.tiles.length);
for(const p of canopy.packs){
  const b=read(p.file);
  assert.equal(b.length,p.bytes);
  assert.equal(createHash('sha256').update(b).digest('hex'),p.sha256);
  canopyPacks.set(p.file,b);
}
for(const t of canopy.tiles){
  assert(data.terrain.tiles.some(tile=>tile.id===t.id));
  const b=canopyPacks.get(t.pack);
  assert(b&&t.offset+t.bytes<=b.length&&t.bytes===t.count*5);
  const bytes=b.subarray(t.offset,t.offset+t.bytes);
  const peaks=decodeCanopyTile(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),t.count);
  assert(peaks.every(([, ,h])=>h>=3&&h<=32));
}
assert(canopy.sources.every(s=>s.url.startsWith('https://data.geo.admin.ch/ch.swisstopo.swisssurface3d-raster/')&&
  /^[0-9a-f]{64}$/.test(s.sha256)));
const pass=data.edges[3].elevationProfile.at(-1)[1];
assert(pass>2280&&pass<2340,'Hoogte van de Albulapas');
for(let i=0;i<data.edges.length;i++){
  const e=data.edges[i],p=e.elevationProfile;
  assert.equal(e.points.length,p.length);
  assert.equal(p[0][0],0);
  for(let j=1;j<p.length;j++)assert(p[j][0]>p[j-1][0]);
  assert(Math.abs(p.at(-1)[0]-e.lengthMeters)<.02);
  if(i)assert.equal(data.edges[i-1].elevationProfile.at(-1)[1],p[0][1]);
}
assert(data.water.some(w=>w.tags.name==='Lai da Palpuogna'));
assert(data.features.some(f=>f.model?.kind==='church'));
const rail=makeRailStations(data.rail);
assert(rail.at(-1).d>40000);
assert(data.rail.some(r=>r.tunnel)&&data.rail.some(r=>r.bridge));
assert.notEqual(railPoseAt(rail,1000).x,railPoseAt(rail,1100).x);
assert.equal(railPhase(0,1000).distance,0);
assert.equal(railPhase(35+1000/11+1,1000).direction,-1);
const source=json('compiled/source-manifest.json');
assert.equal(source.projection,'EPSG:2056');
assert.equal(source.swisstopo.length,248);
assert.equal(source.osm.license,'ODbL-1.0');
const osm=JSON.parse(gunzipSync(read('compiled/osm-source.json.gz')));
assert.equal(osm.network.schema,'vride.albula.network-source.v1');
for(const folder of ['context','horizon']){
  const m=json(folder+'/terrain.json'),bytes=read(folder+'/terrain.u16');
  assert.equal(m.projection,'EPSG:2056');assert.equal(bytes.length,m.width*m.height*2);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),m.sha256);
}
console.log('Albula-bronnen, '+data.terrain.tiles.length+' tegels en spoor gecontroleerd');
