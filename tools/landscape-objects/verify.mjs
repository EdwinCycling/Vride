import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {LANDSCAPE_OBJECTS,createLandscapeObjectLibrary} from '../../assets/landscape-objects/catalog.mjs';
import {ALBULA_OBJECT_IDS} from '../../assets/albula-runtime/object-ids.mjs';
const root=new URL('../../assets/landscape-objects/',import.meta.url);
const repo=new URL('../../',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('manifest.json',root)));
assert.equal(manifest.schema,'vride.landscape-objects.v1');
const paths=new Set();
for(const f of manifest.files){
  assert.match(f.path,/^(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:mjs|glb)$/);
  assert(!paths.has(f.path));paths.add(f.path);
  const bytes=readFileSync(new URL(f.path,root));
  assert.equal(bytes.length,f.bytes,f.path);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sha256,f.path);
}
const registeredPaths=new Set(['catalog.mjs','model-revisions.mjs',...Object.values(LANDSCAPE_OBJECTS).map(spec=>spec.type==='model'?spec.file:spec.module)]);
assert.deepEqual([...paths].sort(),[...registeredPaths].sort(),'Manifest covers the registered catalogue exactly');
for(const [id,spec] of Object.entries(LANDSCAPE_OBJECTS)){
  assert.match(id,/^[a-z0-9-]+$/);
  if(spec.type==='model'){
    assert(paths.has(spec.file));
    const b=readFileSync(new URL(spec.file,root));
    assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);
    assert.equal(b.readUInt32LE(8),b.length);
    assert(existsSync(new URL(spec.source,repo)));
  }else if(spec.type==='factory'){
    assert(paths.has(spec.module));
    const module=await import(new URL(spec.module,root));
    assert.equal(typeof module[spec.export],'function',id);
  }else throw Error('Onbekend objecttype '+id);
}
for(const id of Object.values(ALBULA_OBJECT_IDS))assert.equal(LANDSCAPE_OBJECTS[id]?.type,'model');
let calls=0;
const template={clone:()=>({})};
const library=createLandscapeObjectLibrary({loadAsync:async()=>{calls++;return {scene:template};}});
const [a,b]=await Promise.all([library.load('alpine-rhb-locomotive'),library.load('alpine-rhb-locomotive')]);
assert.equal(a,b);assert.equal(calls,1);
assert.notEqual(await library.instantiate('alpine-rhb-locomotive'),await library.instantiate('alpine-rhb-locomotive'));
await assert.rejects(library.load('missing'));
console.log('Gedeelde landschapsobjecten gecontroleerd: '+Object.keys(LANDSCAPE_OBJECTS).length);
