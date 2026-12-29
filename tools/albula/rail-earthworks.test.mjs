import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRailEarthworks,createRailTerrainPatch} from '../../assets/albula-runtime/rail-earthworks.mjs';
import {makeRailStations,railPoseAt} from '../../assets/albula-runtime/railway.mjs';

const line=(points,extra={})=>({points,...extra});
test('surface track cuts and fills the bed while tunnels retain the terrain',()=>{
  const earth=createRailEarthworks([
    line([[0,0,100],[100,0,102]]),
    line([[0,40,100],[100,40,100]],{bridge:true}),
    line([[0,80,100],[100,80,100]],{tunnel:true})
  ]);
  assert(Math.abs(earth.heightAt(50,0,108)-100.81)<1e-8);
  assert(Math.abs(earth.heightAt(50,0,98)-100.81)<1e-8);
  assert.equal(earth.heightAt(50,20,108),108);
  assert.equal(earth.heightAt(50,40,95),95);
  assert(earth.heightAt(50,40,105)<100);
  assert.equal(earth.heightAt(50,80,110),110);
});
test('nearby tracks at different heights keep terrain below the lower track',()=>{
  const earth=createRailEarthworks([
    line([[0,0,100],[100,0,100]],{bridge:true}),
    line([[0,1,104],[100,1,104]],{bridge:true})
  ]);
  assert(earth.heightAt(50,1,108)<=99.81+1e-8);
});
test('refined terrain stays below sleepers on steep ground at all terrain levels',()=>{
  for(const spacing of [5,10,20]){
    const M=5,x0=-2*spacing,z0=-2*spacing;
    const points=[[-1.8*spacing,-1.3*spacing,100],[1.8*spacing,1.3*spacing,102]];
    const earthworks=createRailEarthworks([line(points)]);
    const positions=[],colors=[],rockWeights=[],grassWeights=[],cells=[];
    for(let j=0;j<M;j++)for(let i=0;i<M;i++){
      const x=x0+i*spacing,z=z0+j*spacing;
      positions.push(x,105+.12*x+.09*z,z);colors.push(1,1,1);rockWeights.push(0);grassWeights.push(1);
      if(i<M-1&&j<M-1&&earthworks.coversCell(x+spacing/2,z+spacing/2,spacing))cells.push([i,j]);
    }
    const patch=createRailTerrainPatch({earthworks,positions,colors,rockWeights,grassWeights,
      M,x0,z0,spacing,cells});
    assert(patch&&patch.indices.length>0);
    for(let t=.05;t<.96;t+=.01){
      const x=points[0][0]+t*(points[1][0]-points[0][0]),z=points[0][1]+t*(points[1][1]-points[0][1]);
      const y=100+2*t,u=(x-x0)/spacing,v=(z-z0)/spacing,i=Math.floor(u),j=Math.floor(v);
      assert(patch.heightAtCell(i,j,u-i,v-j)<y+.05,'terrain intersects the sleeper');
    }
  }
});
test('mapped steep and overlapping Albula track cannot be buried by the terrain',()=>{
  const data=JSON.parse(readFileSync(new URL('../../assets/albula-runtime/compiled/compiled.json',import.meta.url)));
  const earth=createRailEarthworks(data.rail),stations=makeRailStations(data.rail);
  for(const distance of [8905,23390]){
    const p=railPoseAt(stations,distance);
    for(const side of [-.975,0,.975]){
      const x=p.x-p.dz*side,z=p.z+p.dx*side;
      assert(earth.heightAt(x,z,p.y+8)<p.y+.05, 'sleeper at '+distance+' m');
    }
  }
});
