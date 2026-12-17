import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {createRiderStudio} from '../assets/rider-studio.js';
import {RIDE_BIKE_MODELS, resolveRideBike, chooseAIRideBike} from '../assets/ride-bike-catalog.js';

const studio=createRiderStudio(T),kit={id:'a',base:'#fcdd28',accent:'#192531',shorts:'#18202e'};
const mk=(id,model,paint)=>studio.create(id,kit,resolveRideBike(model,paint));
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
const palette=m=>{
  const shader={uniforms:{},vertexShader:'#include <common>\n#include <color_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>'};
  m.mesh.material.onBeforeCompile(shader);
  return shader.uniforms.riderPalette.value;
};

test('catalog normalizes unknown presets and supplies distinct, selected dual-tone lakken',()=>{
  assert.equal(resolveRideBike('unknown','ruby').modelId,'madone');
  assert.equal(resolveRideBike('aeroad','invalid').paintId,'pearl');
  const pearl=resolveRideBike('aeroad','pearl');assert.equal(pearl.hex,'#ecebe4');assert.equal(pearl.accent,'#292e34');
  for(const entry of RIDE_BIKE_MODELS)for(const p of entry.paints){
    const rider=mk('paint-qa',entry.id,p.id),swatch=palette(rider);
    assert.equal(swatch[8].getHexString(),p.hex.slice(1));assert.equal(swatch[16].getHexString(),p.accent.slice(1));
    const a=rider.mesh.geometry.attributes;
    assert.ok(Array.from(a.paintRole.array).some((role,i)=>role===16&&a.skinIndex.getX(i)===0));
  }
});
test('both frame models stay distinct and retain a true 55 mm rim and shared axle/contact geometry at all LODs',()=>{
  const models=[mk('fit','madone'),mk('fit','aeroad')];
  for(const level of [15,55,100]){
    for(const rider of models){
      studio.setDetail(rider,level,0);
      const g=rider.mesh.geometry, p=g.attributes.position, bones=g.attributes.skinIndex, roles=g.attributes.paintRole;
      near(rider.wheels[0].position.z,-.455);near(rider.wheels[1].position.z,.635);
      const {seatTube:tube,chainstayDropouts}=g.userData;
      let min=Infinity;
      for(let i=0;i<tube.count;i++){
        const a=tube.start+i;
        for(const b of [a+1,a+tube.ringSize]){
          if(b>=tube.start+tube.count)continue;
          const y=p.getY(a)-.355,z=p.getZ(a)+.455,dy=p.getY(b)-p.getY(a),dz=p.getZ(b)-p.getZ(a);
          const f=Math.max(0,Math.min(1,-(y*dy+z*dz)/(dy*dy+dz*dz||1)));
          min=Math.min(min,Math.hypot(y+f*dy,z+f*dz)-.355);
        }
      }
      assert.ok(min>.006,`${g.userData.bikeModel} clearance ${min} at detail ${level}`);
      for(const d of chainstayDropouts){let y=0,z=0;for(let i=0;i<d.sides;i++){y+=p.getY(d.first+i);z+=p.getZ(d.first+i);}near(y/d.sides,.355);near(z/d.sides,-.455);}
      for(const axle of [4,5]){
        const face=[];
        for(let i=0;i<p.count;i++)if(bones.getX(i)===axle&&roles.getX(i)===9)face.push(Math.hypot(p.getY(i),p.getZ(i)));
        assert.ok(face.length>10);near(Math.max(...face)-Math.min(...face),.055);
      }
    }
    const a=models[0].mesh.geometry,b=models[1].mesh.geometry;
    assert.notEqual(a,b);assert.notDeepEqual(a.attributes.position.array.slice(0,34000),b.attributes.position.array.slice(0,34000));
  }
});
test('model/paint switch keeps current rider geometry level, animation rig, kit and attachment points',()=>{
  const m=mk('player','madone','ruby');studio.setDetail(m,100,0);
  const old=m.mesh.geometry, skel=m.mesh.skeleton;
  studio.setBike(m,resolveRideBike('aeroad','pearl'));
  assert.equal(m.lod,2);assert.notEqual(m.mesh.geometry,old);assert.equal(m.mesh.skeleton,skel);assert.equal(m.kitId,kit.id);
  const g=m.mesh.geometry;studio.setBike(m,resolveRideBike('aeroad','cyan'));
  assert.equal(m.mesh.geometry,g);assert.equal(palette(m)[8].getHexString(),'12b5aa');
  studio.setKit(m,{...kit,id:'pink',base:'#ff4466'});
  assert.equal(palette(m)[8].getHexString(),'12b5aa');assert.equal(palette(m)[0].getHexString(),'ff4466');
  const v=new T.Vector3(),v2=new T.Vector3();
  for(let i=0;i<=24;i++){
    const p=i*Math.PI/12;m.crankArm.rotation.x=p;m.steering.rotation.y=.07*Math.cos(p);
    studio.poseLegs(m,p);studio.poseArms(m);m.root.updateMatrixWorld(true);
    for(const l of m.legs){v.set(l.side*.104,l.side*.165,0);m.crankArm.localToWorld(v);near(v.distanceTo(l.shoe.getWorldPosition(v2)),0,.00001);}
    for(const a of m.arms){v.set(a.side*.22,.035,.075);m.steering.localToWorld(v);near(v.distanceTo(a.glove.getWorldPosition(v2)),0,.00001);}
  }
});
test('30-rider mix is deterministic, visually varied, caches 2x3 geometries and adds no mesh draws',()=>{
  const ids=Array.from({length:30},(_,i)=>'race-field-'+i);
  const picks=ids.map(chooseAIRideBike);assert.deepEqual(ids.map(chooseAIRideBike),picks);
  assert.equal(new Set(picks.map(x=>x.modelId)).size,2);
  assert.ok(new Set(picks.map(x=>x.modelId+':'+x.paintId)).size>=7);
  for(const modelId of ['madone','aeroad'])assert.ok(picks.filter(x=>x.modelId===modelId).length>=7);
  const pack=picks.map((bike,i)=>studio.create(ids[i],kit,bike));
  const geos=new Set();let triangles=0;
  pack.forEach((m,i)=>{
    const detail=[15,55,100][i%3];studio.setDetail(m,detail,0);
    geos.add(m.mesh.geometry);let meshes=0;m.root.traverse(n=>{if(n.isMesh)meshes++;});assert.equal(meshes,1);
    triangles+=m.mesh.geometry.index.count/3;
  });
  assert.equal(geos.size,6);assert.ok(triangles<530000,triangles);
});
