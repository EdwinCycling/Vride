import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hasBlackFrame,createRideRenderGuard} from '../assets/ride-render-guard.mjs';

function fixture(){
 let black=false,direct=0,composed=0;
 const gl={drawingBufferWidth:101,drawingBufferHeight:101,isContextLost:()=>false,RGBA:1,UNSIGNED_BYTE:1,
  readPixels(x,y,w,h,format,type,pixel){pixel.fill(black?0:80);}};
 const renderer={getContext:()=>gl,setRenderTarget:()=>{},domElement:{addEventListener:()=>{}}};
 const T={Raycaster:class{},Vector2:class{},Vector3:class{},Box3:class{}};
 const guard=createRideRenderGuard(T,renderer,{}, {},{renderDirect:()=>{direct++;black=false;}});
 return {guard,composer:{render:()=>{composed++;black=true;}},counts:()=>({direct,composed})};
}

test('a consistently black framebuffer switches to direct rendering',()=>{
 assert(hasBlackFrame(Array(8).fill([0,0,0])));
 assert(!hasBlackFrame(Array(8).fill([3,3,3])));
 const {guard,composer,counts}=fixture();
 guard.render(true,composer,0);guard.render(true,composer,3001);guard.render(true,composer,3002);
 assert.deepEqual(counts(),{direct:2,composed:2});
});

test('a failed post-processing pass immediately uses direct rendering',()=>{
 const {guard,counts}=fixture();
 guard.render(true,{render(){throw Error('WebGL framebuffer');}},0);
 guard.render(true,{render(){throw Error('Should stay in direct mode');}},1);
 assert.deepEqual(counts(),{direct:2,composed:0});
});
