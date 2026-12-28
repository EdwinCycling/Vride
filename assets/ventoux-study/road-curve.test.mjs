import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../vendor/three/0.160.0/build/three.module.js';
import {createVentouxRoadCurve} from './road-curve.mjs';
import {pointAt} from './study-model.mjs';

test('the smooth carriageway stays aligned with the rider on all roads',()=>{
  const data=JSON.parse(readFileSync(new URL('../ventoux-runtime/compiled/compiled.json',import.meta.url)));
  for(const edge of data.edges){
    const curve=createVentouxRoadCurve(THREE,edge);
    for(let i=0;i<=100;i++){
      const t=i/100,p=pointAt(edge,t*edge.lengthMeters),q=curve.getPointAt(t);
      assert.ok(Math.hypot(p[0]-q.x,p[1]-q.z)<1,edge.id+' at '+t);
    }
  }
});
