import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../assets/vendor/three/0.160.0/build/three.module.js';
import {floraLibrary,treeNames,shrubNames,grassNames} from '../../assets/flora-library.mjs';
import {reduceFloraCrown,ventouxTreeSpecies,ventouxUnderstorySpecies,treeRowToPlantRow} from '../../assets/ventoux-runtime/ventoux-flora.mjs';
import {pavementWeight,makePavementStrip} from '../../assets/ventoux-runtime/pavement-strip.mjs';
import {makeKarstPatches,karstReliefAt} from '../../assets/ventoux-runtime/karst-patches.mjs';

test('Ventoux uses the original flora library with bounded, distinct crown LODs',()=>{
  const read=p=>Uint8Array.from(readFileSync(new URL('../../assets/'+p,import.meta.url))).buffer;
  const trees=floraLibrary(T,read('flora-trees.bin')),under=floraLibrary(T,read('flora-understory.bin'),14);
  for(const name of ['pine','fir','cedar','oak','beech','maple','ash']){
    const m=trees(treeNames.indexOf(name)),mid=reduceFloraCrown(T,m.crown,.43,1.2),
      far=reduceFloraCrown(T,m.crown,.14,1.65);
    assert.ok(mid.index.count>far.index.count&&far.index.count>0);
    assert.ok(mid.index.count<m.crown.index.count);
    assert.ok(Number.isFinite(mid.boundingSphere.radius));
    mid.dispose();far.dispose();m.trunk.dispose();m.crown.dispose();
  }
  for(const name of ['hawthorn','juniper','hazel','broom','dogwood','blackthorn',...grassNames]){
    const i=[...shrubNames,...grassNames].indexOf(name),m=under(i);
    assert.ok(i>=0&&m.crown.index.count>0);m.trunk.dispose();m.crown.dispose();
  }
});
test('habitats produce stable, varied and plausible local species',()=>{
  const seen=new Set(),shrubs=new Set();
  for(let x=0;x<600;x+=11)for(let z=0;z<500;z+=13){
    for(const g of ['cedar','pine','aleppo','oak','beech','broad']){
      const s=ventouxTreeSpecies(g,x,z,950);assert.ok(treeNames.includes(s));seen.add(s);
      assert.equal(s,ventouxTreeSpecies(g,x,z,950));
    }
    const s=ventouxUnderstorySpecies(x,z,850,'forest');
    assert.ok(shrubNames.includes(s));shrubs.add(s);
  }
  assert.ok(seen.size>=7&&shrubs.size>=5);
  assert.ok(['broom','juniper','hawthorn'].includes(ventouxUnderstorySpecies(40,70,1600,'scrub')));
});
test('pavement sinks at ends and smoothly retreats from intersecting roads',()=>{
  assert.equal(pavementWeight(4,9,0),0);
  assert.equal(pavementWeight(4,3.8,20),0);
  assert.equal(pavementWeight(4,10,20),1);
  assert.equal(pavementWeight(20,10,20),0);
  const strip=makePavementStrip(t=>({x:t*30,z:0,nx:0,nz:1,y:0}),30,1,
    p=>({building:4,clearance:Math.abs(p.x-15)}));
  assert.ok(strip.indices.length>0&&strip.positions.length/3===strip.uv.length/2);
  for(let i=0;i<strip.positions.length;i+=3){
    const x=strip.positions[i],y=strip.positions[i+1],z=strip.positions[i+2];
    if(Math.abs(x-15)<3.8)assert.ok(y<=.14+1e-8&&z<=3.12+1e-8);
  }
  assert.ok(strip.positions.filter((_,i)=>i%3===0).length>100);
});
test('karst beds follow terrain, avoid road masks and bury their outer edges',()=>{
  const opts={heightAt:(x,z)=>100+.08*x-.03*z,clearAt:(x,z)=>x>0,
    appearanceAt:()=>({color:[.5,.5,.5],rock:1,grass:0}),uvAt:(x,z)=>[x,z]};
  assert.equal(makeKarstPatches(T,[[-10,0,.08,-.03]],opts),null);
  const g=makeKarstPatches(T,[[20,0,.08,-.03]],opts),p=g.getAttribute('position');
  assert.ok(g&&g.index.count>0&&p.getY(0)>opts.heightAt(p.getX(0),p.getZ(0)));
  for(let i=p.count-18;i<p.count;i++)assert.ok(p.getY(i)<opts.heightAt(p.getX(i),p.getZ(i)));
  assert.equal(g.getAttribute('orthoUv').count,p.count);
  assert.ok([...g.getAttribute('normal').array].every(Number.isFinite));
  g.dispose();
});

test('tree placement preserves angle and depth when converted to plant rows',()=>{
  assert.deepEqual(treeRowToPlantRow([1,2,3,7,10,1.3]),[1,2,3,7,10,7,1.3]);
  assert.deepEqual(treeRowToPlantRow([1,2,3,7,10,.4,5]),[1,2,3,7,10,5,.4]);
});
test('limestone relief is continuous, bounded and absent on roads and in woodland',()=>{
  assert.equal(karstReliefAt(20,30,1800,4,'bare_rock'),0);
  assert.equal(karstReliefAt(20,30,1800,40,'forest'),0);
  assert.equal(karstReliefAt(20,30,1300,40,null),0);
  const a=karstReliefAt(20,30,1800,40,'scree'),b=karstReliefAt(20.01,30,1800,40,'scree');
  assert.ok(a>0&&a<1.3&&Math.abs(a-b)<.01);
});
