import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../vendor/three/0.160.0/build/three.module.js';
import {landmarkModels} from '../landmark-models.mjs';
import {createTomSimpsonMemorial,createVentouxSummitSign,createClimbKilometreStone} from '../landscape-road-landmarks.mjs';
import {locateTomSimpsonMemorial,locateCalculatedClimbStones,locateVentouxSummitSign} from '../ventoux-runtime/road-markers.mjs';
import {routeLegs,sampleRoute,VENTOUX_ROUTES} from '../ventoux-runtime/study-model.mjs';
const data=JSON.parse(readFileSync(new URL('../ventoux-runtime/compiled/compiled.json',import.meta.url)));

test('Simpson memorial retains its mapped position and faces the road',()=>{
  const m=locateTomSimpsonMemorial(data.origin,data.edges);
  assert.ok(m&&m.distance>5&&m.distance<25);
  assert.equal(m.edgeId,'ventoux-road-6');
  assert.ok(Math.abs(data.origin[0]+m.x-882794.321805287)<.001);
  assert.ok(Math.abs(data.origin[1]-m.z-6343835.491587027)<.001);
  assert.ok(Math.cos(m.angle)*(m.roadPoint[1]-m.z)+Math.sin(m.angle)*(m.roadPoint[0]-m.x)>0);
  assert.equal(landmarkModels.tomSimpsonMemorial.factory,'createTomSimpsonMemorial');
  assert.equal(locateTomSimpsonMemorial(data.origin,[]),null);
});

test('calculated stones follow the three measured climbs and do not duplicate shared sections',()=>{
  const stones=locateCalculatedClimbStones(data);
  assert.ok(stones.length>=50);
  for(const id of ['bedoin-up','malaucene-up','sault-up'])
    assert.ok(stones.some(s=>s.routeId===id),id);
  for(const s of stones){
    const r=routeLegs(data,VENTOUX_ROUTES.find(d=>d.id===s.routeId));
    const a=sampleRoute(r,s.station),b=sampleRoute(r,s.station+1000);
    assert.equal(s.slope,Math.round((b.height-a.height)/10)+'%');
    assert.equal(s.summit,Math.round((r.lengthMeters-s.station)/1000)+' km');
    assert.ok(Math.abs(Math.hypot(s.x-a.point[0],s.z-a.point[1])-4.8)<.01);
    assert.ok(stones.every(t=>t===s||Math.hypot(t.x-s.x,t.z-s.z)>=55));
  }
  assert.deepEqual(locateCalculatedClimbStones(null),[]);
});

test('reusable models have ground-connected foundations and readable sign faces',()=>{
  const original=globalThis.document,labels=[];
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},
    beginPath(){},moveTo(){},quadraticCurveTo(){},lineTo(){},closePath(){},fill(){},stroke(){},
    fillText(text){labels.push(text);}})})};
  try{
    const memorial=createTomSimpsonMemorial(T,{ground:(x,z)=>-z*.6});
    assert.ok(memorial.children.length>=15);
    assert.equal(memorial.children.filter(o=>o.geometry?.parameters?.depth===.445).length,13);
    assert.ok(memorial.children.some(o=>o.geometry?.type==='BufferGeometry'));
    assert.ok(labels.includes('TOM SIMPSON'));
    const summitSign=createVentouxSummitSign(T),post=summitSign.children[0];
    assert.ok(post.position.y+post.geometry.parameters.height/2<1.92);
    assert.ok(labels.includes('Sommet du Ventoux'));assert.ok(labels.includes('1909 m'));
    createClimbKilometreStone(T,{slope:'9%',summit:'3 km'});
    assert.ok(labels.includes('9%'));assert.ok(labels.includes('3 km'));
    const summit=locateVentouxSummitSign(data);
    assert.ok(Number.isFinite(summit.x)&&Number.isFinite(summit.angle));
  }finally{globalThis.document=original;}
});
