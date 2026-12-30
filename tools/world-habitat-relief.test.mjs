import test from 'node:test';
import assert from 'node:assert/strict';
import {pineWoodlandRelief,windCanyonRelief,createHabitatRelief} from '../assets/world-habitat-relief.js';
const road=(m,d,side=1,y=120)=>({segmentProgressMeters:m,d,side,y});
test('wind walls retain a sheltered road but differ in height and taper width between the two sides',()=>{
 for(const m of [0,1800,2600,7000,10000]){
   assert.ok(windCanyonRelief(79,road(m,3.5),0,m)<119.5);
   assert.equal(windCanyonRelief(79,road(m,340),320,m),79);
 }
 const w=(d,side)=>windCanyonRelief(80,road(1800,d,side,80),side*d,55);
 assert.ok(Math.max(...Array.from({length:250},(_,d)=>w(d,1)))>110);
 const a=Array.from({length:220},(_,d)=>w(d,1)),b=Array.from({length:220},(_,d)=>w(d,-1));
 assert.ok(Math.abs(a.indexOf(Math.max(...a))-b.indexOf(Math.max(...b)))>=12);
});
test('Pine Hollow raises a broad hillside rather than a steep isolated road embankment; water remains cut',()=>{
 for (const m of [1400,1800,2600,6500,9900]){
  assert.ok(pineWoodlandRelief(25,road(m,2),0,m)<119.5);
  for (const d of [14,75,140,230])assert.equal(pineWoodlandRelief(25,road(m,d),0,m,1),25);
  assert.ok(pineWoodlandRelief(25,road(m,98),0,m)>57);
  assert.ok(Math.abs(pineWoodlandRelief(25,road(m,98),0,m)-pineWoodlandRelief(25,road(m,97),0,m))<1.6);
  assert.equal(pineWoodlandRelief(25,road(m,300),0,m),25);
 }
});
test('regional relief cannot bleed onto the adjoining paved route or the distant world',()=>{
 const samples=Array.from({length:200},(_,i)=>({...road(i*3,0,1,100),kind:'trail',x:i*3,z:0,segmentId:'trail',tx:1,tz:0}));
 const relief=createHabitatRelief(samples,[]);
 assert.equal(relief(20,300,65,{d:7,kind:'coast'},0,0),20);
 assert.equal(relief(20,1000,1000,null,0,0),20);
 assert.ok(relief(20,300,65,{d:65,kind:'trail'},0,0)>40);
});

test('Pine terrain must vary continuously between two nearby trail shelves and preserve each road',()=>{
 const samples=[];
 for(const [x,y,m] of [[0,90,3066],[67,211,4342]]){
  for(let z=-330;z<=330;z+=3)samples.push({kind:'trail',segmentId:'pine-hollow-mtb-'+x,x,y,z,tx:0,tz:1,segmentProgressMeters:m+z});
 }
 const relief=createHabitatRelief(samples,[{id:'pine-hollow-mtb',lengthMeters:15000}]);
 const h=x=>relief(73,x,0,null,0,0);
 assert.ok(Math.abs(h(33.25)-h(34.25))<3,'less than 3 metres change across the 1m midpoint witness');
 assert.ok(Math.max(...Array.from({length:67},(_,i)=>Math.abs(h(i+1)-h(i))))<5,'no sharp terrain step along entire cross-section');
 assert.ok(Math.abs(h(0)-89.38)<.002,'first exact shelf');
 assert.ok(Math.abs(h(67)-210.38)<.002,'second exact shelf');
 for(let x=-70;x<=138;x+=3)assert.equal(relief(73,x,0,null,1,0),73,'water protection exact');
});

test('Pine anchored support does not flatten a parallel paved road',()=>{
 const samples=[];
 for(const [x,y,kind,segmentId] of [[0,155,'trail','pine-hollow-mtb'],[30,102,'connector','paved']]){
  for(let z=-330;z<=330;z+=3)samples.push({kind,segmentId,x,y,z,tx:0,tz:1,segmentProgressMeters:3000+z});
 }
 const relief=createHabitatRelief(samples,[{id:'pine-hollow-mtb',lengthMeters:15000}]);
 assert.ok(Math.abs(relief(70,0,0,null,0,0)-154.38)<.002);
 assert.equal(relief(101.4,30,0,{kind:'connector',d:0},0,0),101.4);
 assert.equal(relief(70,0,0,null,1,0),70);
});
