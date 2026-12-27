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

test('photo assets load only at 90 and late arrivals respect slider reversal',async()=>{
  const requests=[];
  const detail=createRoadsideDetail(T,85,{loadTexture:url=>new Promise(resolve=>requests.push({url,resolve}))});
  const basic=new T.Texture(),grass=new T.MeshStandardMaterial({map:basic});
  detail.bind(grass,'grass');
  const shrub=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
  const rock=shrub.clone();
  detail.add(shrub,'shrub');
  detail.add(rock,'rock');
  detail.setRockMap(new T.Texture());
  const fallback=shrub.geometry;
  assert.equal(requests.length,0);
  detail.setDetail(90);
  assert.equal(requests.length,3);
  detail.setDetail(30);
  for(const item of requests)item.resolve(new T.Texture());
  await Promise.resolve();
  assert.equal(grass.map,basic);
  detail.setDetail(100);
  assert.ok(rock.geometry.attributes.uv&&rock.material.normalMap);
  assert.notEqual(grass.map,basic);
  assert.equal(shrub.geometry.index.count,30);
  detail.setDetail(85);
  assert.equal(grass.map,basic);
  assert.equal(shrub.geometry,fallback);
  assert.equal(rock.material.normalMap,null);
  assert.equal(requests.length,3);
});
