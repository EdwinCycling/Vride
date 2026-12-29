import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../assets/vendor/three/0.160.0/build/three.module.js';
import {createLandscapeSampler,landscapeCurvature} from '../../assets/ventoux-runtime/landscape-surface.mjs';
import {backgroundGround} from '../../assets/ventoux-runtime/context-woodland.mjs';
import {provenceGroundcover,wildlifeFlight,harePose} from '../../assets/ventoux-runtime/provence-ecology.mjs';
import {makeProvenceGroundcover} from '../../assets/ventoux-runtime/provence-groundcover.mjs';

test('background interpolation preserves measured heights and a plane',()=>{
  const read=(x,z)=>100+x*4+z*2,sample=createLandscapeSampler(6,5,20,read);
  for(let z=0;z<5;z++)for(let x=0;x<6;x++)assert.equal(sample(x,z).height,read(x,z));
  const p=sample(2.4,1.7);
  assert.ok(Math.abs(p.height-read(2.4,1.7))<1e-8);
  assert.equal(p.dx,.2);assert.equal(p.dz,.1);
});
test('interpolation is continuous at cell boundaries and stays within the cell range',()=>{
  const values=[[2,10,5,7],[4,12,3,6],[1,8,4,9],[3,7,6,2]];
  const sample=createLandscapeSampler(4,4,100,(x,z)=>values[z][x]);
  for(let z=.03;z<3;z+=.07)for(let x=.03;x<3;x+=.07){
    const i=Math.floor(x),j=Math.floor(z),corners=[values[j][i],values[j][i+1],values[j+1][i],values[j+1][i+1]];
    const h=sample(x,z).height;
    assert.ok(h>=Math.min(...corners)-1e-8&&h<=Math.max(...corners)+1e-8);
  }
  assert.ok(Math.abs(sample(1-1e-6,1.4).height-sample(1+1e-6,1.4).height)<1e-4);
});
test('missing data remains missing',()=>{
  const s=createLandscapeSampler(4,4,10,(x,z)=>x===2&&z===2?null:7);
  assert.equal(s(1.5,1.5),null);assert.equal(s(.5,.5).height,7);
});
test('curvature is continuous and only affects the distant landscape',()=>{
  assert.equal(landscapeCurvature(9000,-2500,100,.2,.3).height,100);
  const a=landscapeCurvature(50000,-2500,1000,0,0);
  assert.ok(a.height<1000&&a.dx<0&&a.dz===0);
});
test('woodland placement matches the rendered triangles and excludes missing cells',()=>{
  const pos=[0,0,0, 10,10,0, 0,20,10, 10,30,10],valid=[1,1,1,1];
  assert.deepEqual(backgroundGround(pos,valid,2,2,0,0,10,2,3),{height:8,dx:1,dz:2});
  valid[3]=0;assert.equal(backgroundGround(pos,valid,2,2,0,0,10,2,3),null);
});
test('plant selection respects habitat, steep rock and summit altitude',()=>{
  assert.equal(provenceGroundcover(10,20,1900,.1,'scree'),null);
  assert.equal(provenceGroundcover(10,20,900,1.2,'forest'),null);
  assert.equal(provenceGroundcover(10,20,900,.2,'vineyard'),null);
  assert.equal(provenceGroundcover(10,20,900,.2,'forest').type,'fern');
  assert.equal(provenceGroundcover(10,20,1650,.2,'scree').type,'cushion');
  const p=provenceGroundcover(10,20,900,.2,'forest');
  assert.ok(p.density>=0&&p.density<=1);
  assert.deepEqual(p,provenceGroundcover(10,20,900,.2,'forest'));
});
test('wildlife paths are finite and grounded movement stays near its anchor',()=>{
  const anchor=[30,900,-50];
  for(let t=0;t<200;t+=.3){
    for(const species of ['buzzard','kestrel']){
      const p=wildlifeFlight(species,t,anchor);
      assert.ok(Object.values(p).every(Number.isFinite)&&p.y>915);
    }
    const p=harePose(t,anchor);
    assert.ok(Math.hypot(p.x-anchor[0],p.z-anchor[2])<.7);
  }
});
test('plant meshes are deterministic, finite and have valid indices',()=>{
  for(const kind of ['fern','herbs','cushion','turf']){
    const a=makeProvenceGroundcover(T,kind),b=makeProvenceGroundcover(T,kind);
    assert.deepEqual(a.attributes.position.array,b.attributes.position.array);
    assert.ok([...a.attributes.position.array,...a.attributes.normal.array].every(Number.isFinite));
    assert.ok(Math.max(...a.index.array)<a.attributes.position.count);
    assert.ok(a.boundingSphere.radius>0);
    a.dispose();b.dispose();
  }
});

import {transitionHeight,makeTerrainTransition,TRANSITION_METERS} from '../../assets/ventoux-runtime/terrain-transition.mjs';

test('terrain joins meet their endpoints without overshoot',()=>{
  assert.equal(TRANSITION_METERS,90);
  for(const [a,b,sa,sb] of [[100,140,800,-500],[140,100,-800,500],[5,5,20,-20]]){
    assert.equal(transitionHeight(a,b,sa,sb,0),a);
    assert.equal(transitionHeight(a,b,sa,sb,1),b);
    for(let i=0;i<=100;i++){
      const h=transitionHeight(a,b,sa,sb,i/100);
      assert.ok(h>=Math.min(a,b)-1e-8&&h<=Math.max(a,b)+1e-8);
    }
  }
});
test('terrain joins face up and retain the sampled endpoint',()=>{
  const edge=[0,5,10].map(z=>({x:0,y:100,z,normal:[0,1,0],color:[.2,.3,.4],rock:.2,grass:.5}));
  const surface=()=>({height:110,dx:0,dz:0,color:[.4,.5,.6],rock:.4,grass:.7});
  const mat=new T.MeshBasicMaterial();
  for(const out of [[1,0],[-1,0]]){
    const mesh=makeTerrainTransition(T,edge,out,surface,mat);
    const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal;
    assert.equal(p.getY(0),100);assert.ok(Math.abs(p.getY(4)-109.92)<1e-4);
    assert.ok(n.getY(1)>0&&n.getY(3)>0);
    mesh.geometry.dispose();
  }
  assert.equal(makeTerrainTransition(T,edge,[1,0],()=>null,mat),null);mat.dispose();
});
