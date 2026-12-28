import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_ATLAS_OVERVIEW,zoomWorldAtlas,panWorldAtlas} from '../assets/world-atlas-picker.js';
test('pan moves the zoomed viewport without changing scale; all boundaries clamp',()=>{
 const v=zoomWorldAtlas(WORLD_ATLAS_OVERVIEW,.5),[x,y,w,h]=v;
 assert.deepEqual(panWorldAtlas(v,50,20),[x+50,y+20,w,h]);
 assert.deepEqual(panWorldAtlas(v,-999,-999),[WORLD_ATLAS_OVERVIEW[0],WORLD_ATLAS_OVERVIEW[1],w,h]);
 assert.deepEqual(panWorldAtlas(v,999,999),[1580-w,820-h,w,h]);
 assert.deepEqual(panWorldAtlas(WORLD_ATLAS_OVERVIEW,100,100),WORLD_ATLAS_OVERVIEW);
 assert.deepEqual(panWorldAtlas(v,NaN,1),v);
 assert.deepEqual(panWorldAtlas(v,1,Infinity),v);
});
