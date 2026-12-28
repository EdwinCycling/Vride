import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hasBlackFrame,createRideRenderGuard} from '../assets/ride-render-guard.mjs';

function fixture(){
 let black=false,direct=0,composed=0,bound=null,reads=0,wait=false,deleted=0;
 const bytes=new Uint8Array(32);
 const gl={
  drawingBufferWidth:101,drawingBufferHeight:101,RGBA:1,UNSIGNED_BYTE:2,
  PIXEL_PACK_BUFFER:3,STREAM_READ:4,SYNC_GPU_COMMANDS_COMPLETE:5,
  ALREADY_SIGNALED:6,CONDITION_SATISFIED:7,TIMEOUT_EXPIRED:8,WAIT_FAILED:9,
  isContextLost:()=>false,createBuffer:()=>({}),bindBuffer:(_,b)=>{bound=b;},
  bufferData:()=>{},fenceSync:()=>({}),flush:()=>{},
  clientWaitSync:()=>wait?8:6,deleteSync:()=>{deleted++;},deleteBuffer:()=>{},
  readPixels(x,y,w,h,format,type,offset){
   assert(bound,'readPixels must use a pixel pack buffer');
   assert.equal(typeof offset,'number');reads++;
   bytes.fill(black?0:80,offset,offset+4);
  },
  getBufferSubData:(_,offset,out)=>{assert(bound);out.set(bytes);}
 };
 const handlers={};
 const renderer={getContext:()=>gl,setRenderTarget:()=>{},domElement:{addEventListener:(k,fn)=>{handlers[k]=fn;}}};
 const T={Raycaster:class{},Vector2:class{},Vector3:class{},Box3:class{}};
 const guard=createRideRenderGuard(T,renderer,{traverseVisible:()=>{}},{},{renderDirect:()=>{direct++;black=false;}});
 return {guard,composer:{render:()=>{composed++;black=true;}},setWait:v=>{wait=v;},
  counts:()=>({direct,composed,reads,deleted}),handlers};
}

test('a black framebuffer is checked asynchronously and falls back to direct rendering',()=>{
 assert(hasBlackFrame(Array(8).fill([0,0,0])));
 assert(!hasBlackFrame(Array(8).fill([3,3,3])));
 const {guard,composer,counts,setWait}=fixture();
 guard.render(true,composer,0);
 assert.equal(counts().reads,0);
 guard.render(true,composer,1000);
 assert.equal(counts().reads,8);
 setWait(true);guard.render(true,composer,1100);
 assert.equal(counts().deleted,0);
 setWait(false);guard.render(true,composer,1200);
 guard.render(true,composer,4000);
 guard.render(true,composer,4100);
 assert.equal(counts().direct,1);
 guard.render(true,composer,4200);
 assert.equal(counts().direct,2);
});

test('a failed post-processing pass immediately uses direct rendering',()=>{
 const {guard,counts}=fixture();
 guard.render(true,{render(){throw Error('WebGL framebuffer');}},0);
 guard.render(true,{render(){throw Error('Should stay in direct mode');}},1);
 assert.equal(counts().direct,2);
});

test('context restoration drops pending GPU readbacks',()=>{
 const {guard,composer,counts,handlers}=fixture();
 guard.render(true,composer,0);guard.render(true,composer,1000);
 handlers.webglcontextrestored();
 guard.render(true,composer,2000);
 assert.equal(counts().reads,8);
});
