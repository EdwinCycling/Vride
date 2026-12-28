import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const start=html.indexOf("if(!XMAS&&(!testTrainerEnabled||localTestParams?.get('qaSaharaRampFinish')!=='off')){");
const end=html.indexOf('sandMat.onBeforeCompile=shader',start);assert.ok(start>0&&end>start);
const code=html.slice(start,end);
const execute=new Function('XMAS','testTrainerEnabled','localTestParams','loadImg','imgTex','sandMat','return (async()=>{'+code+'})();');
function fake({xmas=false,trainer=false,off=false,failLoad=false,failTexture=false}={}){
 const calls=[];const old={dispose:()=>calls.push('disposed')},sandMat={map:old,color:{set:color=>calls.push(color)}};
 return {calls,old,sandMat,run:()=>execute(xmas,trainer,{get:()=>off?'off':null},async url=>{calls.push(url);if(failLoad)throw Error('missing');return 'image';},(img,srgb)=>{calls.push([img,srgb]);if(failTexture)throw Error('texture');return {img,srgb};},sandMat)};
}
test('approved material applies only to existing Sahara apron, default production and explicit QA-off',async()=>{
 const gate=html.slice(html.indexOf("const desertLayout=worldLayouts.get('sahara-dunes')"),start);assert.match(gate,/if\(desertLayout && shoreApron\)/);assert.match(gate,/createCoastSandApproach/);
 const a=fake();await a.run();assert.deepEqual(a.calls,['assets/sahara-compacted-sand-diff_1k.jpg?v=1',['image',true],0xffffff,'disposed']);assert.notEqual(a.sandMat.map,a.old);
 for(const options of [{xmas:true},{trainer:true,off:true}]){const b=fake(options);await b.run();assert.deepEqual(b.calls,[]);assert.equal(b.sandMat.map,b.old);}
});
test('missing JPEG or WebGL texture leaves original gravel map and color untouched',async()=>{
 for(const options of [{failLoad:true},{failTexture:true}]){const a=fake(options);await a.run();assert.equal(a.sandMat.map,a.old);assert.ok(!a.calls.includes('disposed')&&!a.calls.includes(0xffffff));}
});
test('baked texture is a bounded JPEG and precached under the same query version',()=>{
 const image=readFileSync(new URL('../assets/sahara-compacted-sand-diff_1k.jpg',import.meta.url));assert.equal(image.length,183056);assert.equal(image.readUInt16BE(0),0xffd8);assert.equal(image.readUInt16BE(image.length-2),0xffd9);
 const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');assert.ok(sw.includes('/assets/sahara-compacted-sand-diff_1k.jpg?v=1'));
});