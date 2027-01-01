import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname,join,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {validateCompiled} from '../../assets/ventoux-runtime/study-model.mjs';
import {VENTOUX_NETWORK} from '../../assets/ventoux-runtime/network.mjs';
import {decodeCanopyTile} from '../../assets/ventoux-runtime/canopy-data.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../assets/ventoux-runtime');
const read=p=>readFileSync(join(root,p));
const json=p=>JSON.parse(read(p).toString('utf8'));
const fail=message=>{throw Error('Ventoux runtime: '+message);};
const manifest=json('manifest.json');
if(manifest.schema!=='vride.ventoux.runtime.v1'||!Array.isArray(manifest.files))fail('ongeldig manifest');
const required=['NOTICE.md','source.json','network.mjs','study-model.mjs','world-install.mjs',
  'world-adapter.mjs','world-catalogue.mjs','world-scene.mjs','ride-scene.mjs','native-start-readiness.mjs','native-terrain-edge.mjs','french-architecture.mjs','context-scene.mjs',
  'horizon-scene.mjs','road-curve.mjs','road-markers.mjs','surface-materials.mjs','stone-detail-fade.mjs','terrain-style.mjs','ventoux-sky.mjs',
  'provence-trees.mjs','ventoux-flora.mjs','pavement-strip.mjs','junction-surface.mjs','karst-patches.mjs','landscape-surface.mjs','context-woodland.mjs','provence-ecology.mjs','provence-groundcover.mjs','terrain-transition.mjs','canopy-data.mjs','facades.json','textures/chalet-reynard-front.jpg','refined/index.json','ortho-hd/index.json','canopy.json','roadside.json','models/ventoux-tdf-tower.glb',
  'compiled/compiled.json','context/terrain.json','context/terrain.u16','horizon/terrain.json','horizon/terrain.u16','building-survey.json','textures/manifest.json',
  ...['stadium_limestone_gravel_floor','forrest_ground_01','old_stone_wall_03','asphalt_02']
    .flatMap(a=>['diffuse','normal'].map(c=>'textures/'+a+'-'+c+'.jpg'))];
const seen=new Set();
for(const file of manifest.files){
  const p=file.path;
  if(typeof p!=='string'||! /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/.test(p)||seen.has(p))fail('ongeldig bestand '+p);
  if(!required.includes(p)&&! /^(?:compiled\/tiles\/\d{4}_\d{4}\.u16|ortho\/\d{4}_\d{4}\.webp|ortho-hd\/\d{4}_\d{4}\.webp|refined\/\d{4}_\d{4}\.u16z|canopy\/\d{4}_\d{4}\.u40)$/.test(p))fail('onverwacht bestand '+p);
  const bytes=read(p);
  if(bytes.length!==file.bytes||createHash('sha256').update(bytes).digest('hex')!==file.sha256)fail('controle mislukt '+p);
  seen.add(p);
}
for(const p of required)if(!seen.has(p))fail('ontbreekt '+p);
function walk(dir){
  for(const name of readdirSync(dir)){
    const path=join(dir,name),stat=lstatSync(path);
    if(stat.isSymbolicLink())fail('symbolische koppeling');
    if(stat.isDirectory())walk(path);
    else if(!stat.isFile()||(!seen.has(relative(root,path).split(sep).join('/'))&&path!==join(root,'manifest.json')))
      fail('bestand buiten manifest '+path);
  }
}
walk(root);
const data=validateCompiled(json('compiled/compiled.json'));
validateCompiled(VENTOUX_NETWORK);
const ids=data.terrain.requiredTileIds;
const canopy=json('canopy.json');
if(canopy.schema!=='vride.ventoux.canopy-packed.v1'||canopy.sampleMeters!==2||canopy.recordBytes!==5||
  !Array.isArray(canopy.tiles)||canopy.tiles.length!==ids.length||
  new Set(canopy.tiles.map(t=>t.id)).size!==ids.length)fail('ongeldige vegetatie-index');
for(const tile of canopy.tiles){
  const path='canopy/'+tile.id+'.u40';
  if(!ids.includes(tile.id)||!tile.url?.startsWith('https://data.geopf.fr/wms-r?')||
    !/^[a-f0-9]{64}$/.test(tile.sourceSha256)||!Number.isFinite(tile.validFraction)||
    tile.validFraction<0||tile.validFraction>1||!Number.isInteger(tile.count)||tile.count<0||
    !seen.has(path)||tile.bytes!==tile.count*5)fail('ongeldige vegetatietegel '+tile.id);
  const bytes=read(path);
  if(bytes.length!==tile.bytes||createHash('sha256').update(bytes).digest('hex')!==tile.sha256)
    fail('vegetatietegel wijkt af '+tile.id);
  const peaks=decodeCanopyTile(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),tile.count);
  if(peaks.some(([, ,h])=>h>45))fail('ongeldige vegetatiehoogte '+tile.id);
}
const hd=json('ortho-hd/index.json');
if(hd.schema!=='vride.ventoux.ortho-hd.v1'||hd.pixelMeters!==.5||!Array.isArray(data.ortho?.hdTileIds)||
  JSON.stringify(hd.tiles.map(t=>t.id))!==JSON.stringify(data.ortho.hdTileIds))fail('ongeldige fijne beeldindex');
for(const tile of hd.tiles){
  const path='ortho-hd/'+tile.id+'.webp',bytes=read(path);
  if(!ids.includes(tile.id)||!seen.has(path)||bytes.length!==tile.bytes||
    createHash('sha256').update(bytes).digest('hex')!==tile.sha256||tile.sourceParts?.length!==4||
    tile.sourceParts.some(p=>!p.url.startsWith('https://data.geopf.fr/')||! /^[a-f0-9]{64}$/.test(p.sha256)))fail('ongeldige fijne beeldtegel '+tile.id);
}
if(seen.size!==required.length+4*ids.length+hd.tiles.length)fail('onverwachte tegels');
const fine=json('refined/index.json'),tileSources=new Map(data.terrain.tiles.map(t=>[t.id,t.sourceSha256]));
if(fine.schema!=='vride.ventoux.refined.v1'||fine.stepMeters!==2||fine.tiles.length!==ids.length||
  new Set(fine.tiles.map(t=>t.id)).size!==ids.length)fail('ongeldige fijne LiDAR-index');
for(const tile of fine.tiles){
  const path='refined/'+tile.id+'.u16z',bytes=read(path);
  if(!seen.has(path)||tileSources.get(tile.id)!==tile.sourceSha256||bytes.length!==tile.bytes||
    createHash('sha256').update(bytes).digest('hex')!==tile.sha256||gunzipSync(bytes).length!==501*501*2)
    fail('ongeldige fijne LiDAR-tegel '+tile.id);
}
const facades=json('facades.json');
if(facades.schema!=='vride.ventoux.facades.v1'||facades.files.some(t=>
  createHash('sha256').update(read('textures/'+t.file)).digest('hex')!==t.sha256))fail('ongeldige gevelbron');
for(const id of ids){
  if(!seen.has('compiled/tiles/'+id+'.u16')||!seen.has('ortho/'+id+'.webp'))fail('tegel ontbreekt '+id);
  if(read('compiled/tiles/'+id+'.u16').length!==(1000/data.terrain.stepMeters+1)**2*2)fail('ongeldige tegel '+id);
}
if(data.ortho?.tiles?.length!==ids.length||data.ortho.tiles.some(t=>!ids.includes(t.id)))fail('onvolledige beelddekking');
if(JSON.stringify(data.edges.map(e=>e.id))!==JSON.stringify(VENTOUX_NETWORK.edges.map(e=>e.id)))fail('netwerk wijkt af');
const survey=json('building-survey.json'),materials=json('textures/manifest.json');
const horizon=json('horizon/terrain.json'),horizonData=read('horizon/terrain.u16');
if(horizon.stepMeters!==200||horizon.validFraction<.8||horizon.verticalDatum!=='EGM96'||
   horizonData.length!==horizon.width*horizon.height*2||
   createHash('sha256').update(horizonData).digest('hex')!==horizon.sha256)fail('ongeldige verre horizon');
if(survey.schema!=='vride.ventoux.bdtopo.v1'||survey.stats.measuredHeight<3000||
  data.features.filter(f=>Number.isFinite(f.ign?.eaveHeight)).length!==survey.stats.measuredHeight)fail('onvolledige IGN gebouwhoogtes');
if(materials.schema!=='vride.ventoux.materials.v1'||materials.files.length!==8||
  materials.files.some(f=>f.license!=='CC0-1.0'||!seen.has('textures/'+f.file)||
    createHash('sha256').update(read('textures/'+f.file)).digest('hex')!==f.sha256))fail('ongeldige materiaalherkomst');
console.log('Ventoux runtime gecontroleerd: '+ids.length+' hoogte- en beeldtegels');
