import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createWildlifeStudio} from '../assets/wildlife-studio.mjs';
const read=file=>readFileSync(new URL('../'+file,import.meta.url));
test('wildlife files contain required pivots and attribution',()=>{
  for(const name of ['cow','horse','sheep','deer','wolf','eagle','gull','ibex-horns']){
    const b=read('assets/wildlife/'+name+'.glb');
    assert.equal(b.readUInt32LE(8),b.length);
    const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
    if(name==='ibex-horns')continue;
    const flying=['gull','eagle'].includes(name);
    if(!flying)assert.match(JSON.stringify(g.asset),/CC BY 4.0/);
    for(const node of flying?['Port','Starboard']:['Head','Tail'])assert.ok(g.nodes.some(n=>n.name===node),name+' '+node);
  }
});
test('simple level needs no renderer or downloads',()=>{
  const simple={};
  assert.equal(createWildlifeStudio({}).mount('cow',42,84,()=>simple),simple);
});
