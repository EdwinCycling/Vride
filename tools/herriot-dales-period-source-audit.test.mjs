import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {buildHerriotWaterTerrain} from '../assets/james-herriot-water.mjs';
import {shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {createDalesSourceSurvey,runDalesSourceAudit,inspectNamedDalesSites} from './herriot-dales-period-source-audit.mjs';

test('local source triangles agree with the production Herriot terrain builder',()=>{
  const survey=createDalesSourceSurvey(),{grid,sourceMesh,env}=survey;
  for(const anchor of ['darrowby-crossroads-green','reeth-west-store','buttertubs-community-store']){
    const p=sourceMesh.pads.find(p=>p.anchor===anchor),step=grid.step,origin=-grid.size/2;
    const x0=origin+(Math.floor((p.x-origin)/step)-1)*step;
    const z0=origin+(Math.floor((p.z-origin)/step)-1)*step;
    const coarseGrid={x0,z0,step,nx:3,nz:3},geometry=new THREE.BufferGeometry();
    for(const [name,size] of [['color',3],['aMix',2],['aShade',1]])
      geometry.setAttribute(name,new THREE.BufferAttribute(new Float32Array(16*size),size));
    const mesh=buildHerriotWaterTerrain({THREE,frames:sourceMesh.crossings,pads:sourceMesh.pads,
      coarseGrid,coarseGeometry:geometry,coarseHeightAt:sourceMesh.coarseHeightAt,roadHeightAt:sourceMesh.roadHeightAt});
    for(const [dx,dz] of [[0,0],[.37,.81],[-3.1,2.4],[5.3,-4.7]]){
      const a=mesh.heightAt(p.x+dx,p.z+dz),b=env.ground(p.x+dx,p.z+dz);
      assert.ok(Number.isFinite(a)&&Math.abs(a-b)<.0001,JSON.stringify({anchor,dx,dz,a,b}));
    }
    for(const patch of mesh.patches??[])patch.geo?.dispose();
    geometry.dispose();
  }
});

test('physical source survey keeps timing lines fixed and reports actual profile-dependent results',()=>{
  for(const options of [{detail:0,sceneQuality:.45},{detail:60,sceneQuality:1},{detail:100,sceneQuality:1}]){
    const {survey,result,attempts}=runDalesSourceAudit(options),length=survey.trial.distanceMeters;
    assert.ok(length>22000&&length<23000);
    assert.match(survey.trial.recordKey,/^tt-herriot-dales-classic@/);
    assert.ok(attempts.length>100);
    for(const item of result.items){
      assert.ok(item.sourceOwner&&item.eventStation===(item.event==='start'?0:length));
      if(['timing-board','timekeeper'].includes(item.role))assert.equal(item.station,item.eventStation);
      else assert.ok(Math.abs(item.station-item.eventStation)>=20&&Math.abs(item.station-item.eventStation)<=100);
      const matching=attempts.find(c=>c.ok&&c.event===item.event&&c.role===item.role&&Math.abs(c.x-item.x)<1e-6&&Math.abs(c.z-item.z)<1e-6);
      assert.ok(matching);assert.ok(matching.gradePct<=3.00001);
      assert.ok(matching.minRoadClearanceM>=1.5&&!matching.protectedSamples&&!matching.wetSamples&&!matching.indexConflict);
    }
    if(options.detail===0)assert.ok(result.items.some(i=>i.role==='spectator'));
    if(options.detail===60){
      const named=inspectNamedDalesSites(survey);
      assert.ok(named.some(n=>n.anchor==='reeth-west-field-wall'));
      assert.ok(named.some(n=>n.anchor==='darrowby-crossroads-access-cottage-yard'&&n.privatePremises&&n.valid));
      assert.ok(named.every(n=>n.status!=='approved'));
    }
  }
});
