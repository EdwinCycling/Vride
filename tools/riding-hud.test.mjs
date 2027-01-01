import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {orderPacerHudEntries, renderPacerHudRows} from '../assets/pacer-hud.mjs';
import {createRideTimeScene, makeOpponentBeamTexture, formatDeviceRideClock} from '../assets/ride-time-scene.js';

test('pacer panel shares the metrics transparency without dimming its text',()=>{
 const css=readFileSync(new URL('../assets/ride-hud-layout.css',import.meta.url),'utf8');
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
 const rule=(selector,property='')=>{
  let start=-1;
  while((start=css.indexOf(selector+' {',start+1))!==-1){
   const block=css.slice(start,css.indexOf('}',start)+1);
   if(block.includes(property))return block;
  }
  assert.fail('Missing '+selector+' '+property);
 };
 const dock=rule('#rideHudDock','--ride-hud-surface'),metric=rule('#rideHudDock #metrics .metric','background:'),panel=rule('#rideHudDock #pacerPanel','background:');
 assert.match(dock,/--ride-hud-surface:\s*rgba\([^)]*,\s*\.34\)/);
 for(const surface of [metric,panel]){
  assert.match(surface,/background:\s*var\(--ride-hud-surface\)/);
  assert.match(surface,/backdrop-filter:\s*blur\(var\(--ride-hud-blur\)\)/);
  assert.doesNotMatch(surface,/(?:^|[;{\s])opacity\s*:/);
 }
 assert.match(rule('#rideHudDock .pacer-row'),/background:\s*transparent/);
 assert.match(rule('#rideHudDock .pacer-row.you'),/background:\s*rgba/);
 assert.match(html,/ride-hud-layout\.css\?v=16/);
 assert.match(sw,/ride-hud-layout\.css\?v=16/);
});

test('pacer positions use cumulative distance across laps and stable ties',()=>{
 const input=[{id:'behind',distance:999},{id:'you',distance:1002,you:true},{id:'front',distance:1010},{id:'tie',distance:1002}];
 assert.deepEqual(orderPacerHudEntries(input).map(x=>[x.id,x.position]),[['front',1],['you',2],['tie',3],['behind',4]]);
 assert.equal(input[0].id,'behind');
 assert.deepEqual(orderPacerHudEntries([{id:'pending',distance:NaN}]),[]);
});

test('compact rows move with the riders and keep signed gaps',()=>{
 class Element {
  constructor(){this.children=[];this.dataset={};this.style={};this.classList={toggle(){}};this.fields={};}
  set innerHTML(value){for(const key of ['.pacer-rank','[data-role="name"]','.pacer-dot','.pacer-gap','.pacer-watts'])this.fields[key]=new Element();}
  querySelector(key){return this.fields[key];}
  setAttribute(key,value){this[key]=value;}
  remove(){if(this.parent){const a=this.parent.children;a.splice(a.indexOf(this),1);this.parent=null;}}
  insertBefore(node,ref){node.remove();const i=ref?this.children.indexOf(ref):this.children.length;this.children.splice(i,0,node);node.parent=this;}
 }
 const previous=globalThis.document;globalThis.document={createElement:()=>new Element()};
 try{
  const host=new Element(),rows=[{id:'you',you:true,name:'Jij',distance:100,power:200,color:'green'},
   {id:'a',name:'A',distance:110,power:210,color:'red'},{id:'b',name:'B',distance:90,power:180,color:'blue'}];
  renderPacerHudRows(host,rows);assert.deepEqual(host.children.map(x=>x.dataset.racerId),['a','you','b']);
  assert.equal(host.children[0].querySelector('.pacer-gap').textContent,'+10 m');
  assert.equal(host.children[2].querySelector('.pacer-gap').textContent,'−10 m');
  rows[2].distance=120;renderPacerHudRows(host,rows.slice(0,3));
  assert.deepEqual(host.children.map(x=>x.dataset.racerId),['b','a','you']);
  renderPacerHudRows(host,rows.slice(0,2));assert.equal(host.children.length,2);
 }finally{globalThis.document=previous;}
});

test('opponent beams have soft edges and switch with the night lighting',()=>{
 const tex=makeOpponentBeamTexture(T),{data,width,height}=tex.image;
 const alpha=(x,y)=>data[(y*width+x)*4+3];
 assert.equal(alpha(0,64),0);assert.ok(alpha(32,64)>100);assert.ok(alpha(32,127)<10);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),sun=new T.DirectionalLight(),hemi=new T.HemisphereLight();
 scene.background=new T.Color(0x7799aa);scene.fog=new T.FogExp2(0x7799aa,.01);
 const sunDir=new T.Vector3(1,.5,0),sky={visible:true,material:{uniforms:{sunPosition:{value:sunDir.clone()}}}};
 const clock={},label={dataset:{}};
 const fx=createRideTimeScene(T,{scene,camera,sky,sun,sunDir,hemi,renderer:{toneMappingExposure:1},readout:{dataset:{},querySelector:key=>key==='time'?clock:label}});
 const root=new T.Group(),pair=fx.bike(root),beam=pair.children.find(x=>x.name==='Opponent headlight road beam');
 assert.ok(beam);assert.equal(beam.material.opacity,0);
 const base={elapsed:0,route:'leuven',pose:{x:0,y:0,z:0,tx:1,tz:0},weather:{sun:10,hemi:2.2,fogCol:[.5,.6,.7],dome:0,expo:1},skyUniforms:{uH:{value:new T.Vector3()},uZ:{value:new T.Vector3()},uA:{value:0},uPaint:{value:0}},now:Date.UTC(2026,11,22,12)};
 for(let i=0;i<80;i++)fx.step({...base,mode:'dark',renderAt:i*250});
 assert.ok(beam.material.opacity>.5);
 for(let i=80;i<200;i++)fx.step({...base,mode:'standard',renderAt:i*250});
 assert.equal(beam.material.opacity,0);
 fx.step({...base,mode:'noon',renderAt:50000});assert.equal(clock.textContent,'12:00');
 fx.step({...base,mode:'real',renderAt:50250,now:new Date(2026,5,21,15,7).getTime()});
 assert.equal(clock.textContent,'15:07');assert.equal(label.dataset.i18n,'Local time');
});

test('local clock uses device time and pace adjustment remains in the controls tab',()=>{
 const date=new Date(2026,5,21,15,7);assert.equal(formatDeviceRideClock(date.getTime()),'15:07');
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 const menu=readFileSync(new URL('../assets/ride-control-center.mjs',import.meta.url),'utf8');
 const panel=html.slice(html.indexOf('<aside id="pacerPanel"'),html.indexOf('</aside>',html.indexOf('<aside id="pacerPanel"')));
 assert.doesNotMatch(panel,/data-pacer|pacerAdjust/);assert.match(menu,/data-pacer="-1"/);assert.match(menu,/data-pacer="1"/);
});
