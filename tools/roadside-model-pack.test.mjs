
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {roadsideHighDetailKinds} from '../assets/ride-roadside-models.js';
const directory=new URL('../assets/roadside-models/',import.meta.url);
test('The detailed roadside pack is self-contained with matching animations and bounded import sizes',()=>{
  let total=0;
  for(const [name,clips] of Object.entries({toeschouwer:['Cheer'],bidonaanreiker:['Handup','Bottle follow','Bottle cap follow','Face reaction'],'rocketbox-klapper':['Clap','Crowd face'],'rocketbox-zwaaier':['Wave','Crowd face'],buizerd:['SOAR L','SOAR R'],torenvalk:['HOVER L','HOVER R'],haas:['Hare hop prototype']})){
    const b=fs.readFileSync(new URL(name+'.glb',directory));
    assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);
    assert.equal(b.readUInt32LE(8),b.length);
    assert.ok(b.length<(name==='bidonaanreiker'?1_200_000:950_000),name);
    total+=b.length;
    const glb=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
    assert.ok(glb.buffers.every(data=>!data.uri),name);
    assert.ok((glb.images||[]).every(data=>!data.uri),name);
    for(const clip of clips)assert.ok(glb.animations.some(a=>a.name===clip&&a.channels.length),name+' '+clip);
    if(name==='toeschouwer'){
      assert.ok(glb.meshes.length>=8,'MakeHuman spectator retains a multi-part detailed body mesh');
      const attribution=fs.readFileSync(new URL('ATTRIBUTION.md',directory),'utf8');
      assert.match(attribution,/MakeHuman Community/i);assert.match(attribution,/CC0 1\.0/i);
    }
    if(name==='bidonaanreiker'){
      assert.match(glb.asset.extras.licenseText,/Copyright \(c\) 2020 Microsoft/i);
      const face=glb.animations.find(a=>a.name==='Face reaction');
      assert.ok(face.channels.some(c=>c.target.path==='weights'));
      for(const a of glb.animations)assert.ok(a.samplers.every(s=>Math.abs(glb.accessors[s.input].max[0]-10/3)<1e-5), a.name);
      for(const clip of clips.slice(1,3)){
        const paths=glb.animations.find(a=>a.name===clip).channels.map(c=>c.target.path);
        assert.ok(paths.includes('rotation')&&paths.includes('translation'),clip);
      }
    }
    if(name.startsWith('rocketbox-'))assert.ok(glb.nodes.every(n=>!/bottle/i.test(n.name||'')));
  }
  assert.ok(total<4_600_000);
  assert.deepEqual(roadsideHighDetailKinds,['feed','spectator','clap','wave','hare','goat','rabbit','buzzard','kestrel']);
});

test('reused SleutelStad goat/rabbit assets are original self-contained rigged files with the selected gait clips',()=>{for(const [name,clip] of [['dwerggeit','dwerggeit.Stap'],['konijn-wildkleur','konijn-wildkleur.Hup']]){const b=fs.readFileSync(new URL('../assets/leuven-streets/'+name+'.glb',import.meta.url));assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(8),b.length);assert.ok(b.length<450000);const j=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));assert.ok(j.animations.some(a=>a.name===clip&&a.channels.length>20));assert.ok(j.skins.length>0);assert.ok(j.buffers.every(data=>!data.uri));}const sw=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');for(const n of ['dwerggeit','konijn-wildkleur'])assert.ok(sw.includes('/assets/leuven-streets/'+n+'.glb'));});
