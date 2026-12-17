import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createRiderStudio} from '../assets/rider-studio.js';
const src=readFileSync(new URL('../ride.html',import.meta.url),'utf8'),start=src.indexOf('function createWorldRaceNameTag('),end=src.indexOf('function ensureWorldRaceActors(',start);
const ink=[],context={xDirection:1,save(){this.saved=this.xDirection},restore(){this.xDirection=this.saved},scale(x){this.xDirection*=Math.sign(x)},translate(){},clearRect(){},fillRect(){},strokeRect(){},fillText(text){ink.push([String(text),this.xDirection])}};
const create=vm.runInNewContext(src.slice(start,end)+';createWorldRaceNameTag',{THREE:T,document:{createElement:()=>({getContext:()=>context})}});
const studio=createRiderStudio(T),kit={id:'a',base:'#fcdd28',accent:'#192531',shorts:'#18202e'};
function make(){const m=studio.create('race-test',kit);create(m,27);return [m,m.riderBody.children.at(-1)];}
test('all 25 points of bib 27 are outside the jersey, within 15 mm at every slider tier and body roll',()=>{
 const [m,tag]=make(),ray=new T.Raycaster(),p=new T.Vector3(),forward=new T.Vector3(),p0=new T.Vector3(),q=new T.Quaternion(),attr=tag.geometry.attributes.position;
 for(const d of [15,55,100])for(const tilt of [-.018,0,.018]){studio.setDetail(m,d,0);m.riderBody.rotation.z=tilt;m.riderBody.position.y=tilt*.85;m.root.updateMatrixWorld(true);m.mesh.skeleton.update();tag.getWorldQuaternion(q);forward.set(0,0,1).applyQuaternion(q);
   const clear=[];
   for(const f of [-1,-.5,0,.5,1])for(const h of [-1,-.5,0,.5,1]){const x=f*.078;let min=Infinity,depth=0;for(let i=0;i<attr.count;i++){const dif=Math.abs(attr.getX(i)-x);if(dif<min){min=dif;depth=attr.getZ(i);}}p.set(x,h*.0465,depth);tag.localToWorld(p);p0.copy(p).addScaledVector(forward,.20);ray.set(p0,forward.clone().negate());ray.far=.40;const first=ray.intersectObject(m.mesh,false)[0];clear.push(first?(first.distance-.20):Infinity);}
   assert.equal(clear.filter(v=>v>.002).length,25,`detail ${d}, roll ${tilt}: ${clear.filter(v=>v>.002).length}/25 visible`);assert.ok(Math.max(...clear)<.015,`paper floats ${Math.max(...clear)} m at ${d}`);
 }});
test('number artwork reads left to right from the rider immediately behind it',()=>{const [,tag]=make(),q=tag.getWorldQuaternion(new T.Quaternion()),screenRight=new T.Vector3(-1,0,0),u=new T.Vector3(1,0,0).applyQuaternion(q);assert.ok(u.dot(screenRight)>.99);assert.deepEqual(ink.at(-1),['27',1]);});
