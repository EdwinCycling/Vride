import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
import {loadSimAsphaltAggregate,SIM_ASPHALT_AGGREGATE} from '../assets/simulated-asphalt-aggregate.mjs';
const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
test('loads matching diffuse and normal together only for standalone SIM, safe fallback outside scope',async()=>{
 let calls=[];const load=async path=>(calls.push(path),{path});const readable=()=>true;
 const pair=await loadSimAsphaltAggregate(true,load,readable);assert.deepEqual(calls,SIM_ASPHALT_AGGREGATE);assert.deepEqual([pair.diffuse.path,pair.normal.path],SIM_ASPHALT_AGGREGATE);
 calls=[];assert.equal(await loadSimAsphaltAggregate(false,load,readable),null);assert.deepEqual(calls,[]);
 assert.equal(await loadSimAsphaltAggregate(true,async path=>{if(path.includes('nor_gl'))throw Error('missing');return {path};},readable),null);
 assert.equal(await loadSimAsphaltAggregate(true,load,()=>false),null);
 for(const path of SIM_ASPHALT_AGGREGATE)assert(existsSync(new URL('../'+path,import.meta.url)));
});
test('road atlas paint and RNG calls preserved: only harsh stroke suppressed when clean pair loaded',()=>{
 assert(html.includes('const simAsphaltAggregate=SIM_ROUTE&&!WORLD_ROUTE&&!TRACK_ROUTE&&!location.search.includes(\'embedded\')'));
 assert(html.includes('m.loadSimAsphaltAggregate(true,loadImg,readable)).catch(()=>null) : null;'));
 assert(html.includes('scan = imgAsphalt, suppressHarshCracks = false'));
 assert(html.includes('g.drawImage(scan, x, y, 439, 512)'));
 assert(html.includes('if(!suppressHarshCracks)g.stroke();'));
 assert(html.includes('const asphaltMap = asphaltTex(simAsphaltAggregate ? {scan:simAsphaltAggregate.diffuse,suppressHarshCracks:true} : {});'));
 assert(html.includes('const asphaltNormal = imgTex(simAsphaltAggregate?.normal ?? imgAsphaltN); asphaltNormal.repeat.set(7 / 3, 4);'));
 const current=html.slice(html.indexOf('function asphaltTex('),html.indexOf('function wetTex()'));
 assert.match(current,/for \(let i = 0; i < 14; i\+\+\).*cracks/s);
 assert.match(current,/let x = rnd\(\) \* W, y = rnd\(\) \* Hh, a = rnd\(\) \* 6\.28;/);
 assert.match(current,/g\.lineWidth = 1 \+ rnd\(\) \* 2/);
 assert.match(current,/for \(let k = 0, n = 20 \+ rnd\(\) \* 50; k < n; k\+\+\) \{ a \+= \(rnd\(\) - 0\.5\) \* 1\.1/);
 assert.match(current,/if \(edgeLines\) \{ g\.fillRect\(36, 0, 16, Hh\); g\.fillRect\(972, 0, 16, Hh\); \}/);
 assert.match(current,/if \(centerLine\) g\.fillRect\(505, 0, 14, Hh \/ 3\)/);
 assert(html.includes('roughnessMap: wetTex()'));assert(html.includes('normalScale: new THREE.Vector2(1.2, 1.2)'));
 assert(html.includes('const worldAsphaltMap = WORLD_ROUTE ? asphaltTex({ centerLine: false }) : asphaltMap;'));
});

test('executed actual atlas generator consumes identical RNG and paint geometry in both modes',()=>{
 const source=html.slice(html.indexOf('function asphaltTex('),html.indexOf('function wetTex()'));
 function run(clean){
  let seed=8183,calls=0,strokes=0,paints=[],draw=[];
  const g={drawImage:(img,...xy)=>draw.push([img.id,...xy]),fillRect:(...xy)=>paints.push(xy),scale(){},createLinearGradient(){return {addColorStop(){}}},beginPath(){},moveTo(){},lineTo(){},stroke(){strokes++}};
  const ctx=vm.createContext({imgAsphalt:{id:'old'},scan:{id:'clean'},XMAS:false,canvas2d:()=>[{},g],rnd:()=>{calls++;seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296},MAX_ANISO:8,THREE:{CanvasTexture:class{},RepeatWrapping:1,SRGBColorSpace:'srgb'}});
  vm.runInContext(source+`\nasphaltTex(${clean?'{scan,suppressHarshCracks:true}':'{}'});`,ctx);
  return {calls,seed,paints,strokes,draw};
 }
 const original=run(false),candidate=run(true);assert.equal(original.strokes,14);assert.equal(candidate.strokes,0);
 assert.equal(candidate.calls,original.calls);assert.equal(candidate.seed,original.seed);assert.deepEqual(candidate.paints,original.paints);assert.deepEqual(candidate.draw.map(x=>x.slice(1)),original.draw.map(x=>x.slice(1)));assert(candidate.draw.every(x=>x[0]==='clean'));
});
