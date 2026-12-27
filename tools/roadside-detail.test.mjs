import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createRoadsideDetail} from '../assets/roadside-detail.mjs';
import {createRiderStudio} from '../assets/rider-studio.js';

test('roadside detail switches in place and shares bounded meshes',()=>{
  const detail=createRoadsideDetail(T,30);
  for(const kind of ['post','reflector','rock','cluster','stone','scrub','shrub','flower']){
    const g=new T.BoxGeometry(),m=new T.MeshStandardMaterial();
    const a=new T.InstancedMesh(g,m,1),b=new T.Mesh(g,m);
    a.setMatrixAt(0,new T.Matrix4().makeTranslation(3,4,5));
    const before=a.instanceMatrix.array.slice();
    detail.add(a,kind);
    detail.setDetail(55);
    detail.add(b,kind);
    assert.equal(a.geometry,b.geometry);
    assert.notEqual(a.geometry,g);
    assert.ok(a.geometry.attributes.position.count/3<=240);
    assert.ok(a.geometry.attributes.normal.array.every(Number.isFinite));
    detail.setDetail(50);
    assert.equal(a.geometry,g);
    assert.equal(a.material,m);
    assert.deepEqual(before,a.instanceMatrix.array);
  }
});
test('simple riders recover their lighter print and geometry after a detail change',()=>{
  const studio=createRiderStudio(T),r=studio.create('a',{id:'a',base:'#ffdd22',accent:'#334455',shorts:'#112233'});
  const {geometry,material}=r.mesh;
  for(const [slider,lod] of [[35,1],[75,2],[30,0]]){
    studio.setDetail(r,slider,1);
    assert.equal(r.lod,lod);
    assert.equal(r.mesh.material===material,lod===0);
  }
  assert.equal(r.mesh.geometry,geometry);
});
