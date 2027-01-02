import {ObjectIndex} from './placement-engine.mjs';

// These authored surfaces are immutable, identity-transformed triangle meshes.
// A vertical probe cannot hit a triangle outside its exact X/Z bounds; the
// bucket is acceleration only, followed by Three's actual ray/triangle test.
const translatedSienaSurface=name=>name==='TINITALY contextual ground'||name.startsWith('Siena shared road ')||name==='Siena source mapped visual side road';
const knownSurface=name=>translatedSienaSurface(name)||name==='World road batch'||name==='World road gravel verge'||name==='Native surveyed road ribbon'||name==='Native surveyed shoulder ribbon'||name==='Native surveyed pavement strip'||name==='Native surveyed junction pavement'||name==='Native surveyed junction verge'||name==='Native surveyed road markings'||name==='Native mapped building batch'||name==='Native mapped wall surface'||name==='WORLD terrain detail patch'||name==='Flanders source-traced synthetic corridor terrain'||name.startsWith('Earth and stone road support · ');
function createVerticalTriangleIndex(T,object){
  const g=object.geometry,p=g.attributes.position,index=g.index,material=object.material;
  const count=index?.count??p.count;
  if(!knownSurface(object.name??'')||object.isSkinnedMesh||object.isInstancedMesh||object.layers.mask!==1||
    object.raycast!==T.Mesh.prototype.raycast||object.getVertexPosition!==T.Mesh.prototype.getVertexPosition||
    Array.isArray(material)||!material||g.morphAttributes.position?.length||g.drawRange.start!==0||g.drawRange.count<count||
    count<300||count>600000||!object.matrixWorld.elements.every((v,i)=>i>=12&&i<=14&&translatedSienaSurface(object.name??'')?Number.isFinite(v):v===(i%5===0?1:0)))return null;
  const [offsetX,offsetY,offsetZ]=object.matrixWorld.elements.slice(12,15);
  const cell=8,buckets=new Map(),wide=[];
  const key=(a,b)=>a+','+b,offset=i=>index?index.getX(i):i;
  for(let i=0;i<count-2;i+=3){
    const a=offset(i),b=offset(i+1),c=offset(i+2);
    const x0=Math.floor(Math.min(p.getX(a),p.getX(b),p.getX(c))/cell),x1=Math.floor(Math.max(p.getX(a),p.getX(b),p.getX(c))/cell);
    const z0=Math.floor(Math.min(p.getZ(a),p.getZ(b),p.getZ(c))/cell),z1=Math.floor(Math.max(p.getZ(a),p.getZ(b),p.getZ(c))/cell);
    if(![x0,x1,z0,z1].every(Number.isFinite))continue;
    if((x1-x0+1)*(z1-z0+1)>64){wide.push(i);continue;}
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      const k=key(x,z);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(i);
    }
  }
  const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0)),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3();
  return (x,z,lo,hi,stats,heightOnly=false)=>{
    ray.origin.set(x-offsetX,hi-offsetY,z-offsetZ);const far=Math.max(.001,hi-lo),local=buckets.get(key(Math.floor((x-offsetX)/cell),Math.floor((z-offsetZ)/cell)))??[];
    const test=i=>{
      stats.triangleTests++;a.fromBufferAttribute(p,offset(i));b.fromBufferAttribute(p,offset(i+1));c.fromBufferAttribute(p,offset(i+2));
      const intersection=material.side===T.BackSide?ray.intersectTriangle(c,b,a,true,hit):ray.intersectTriangle(a,b,c,material.side===T.FrontSide,hit);
      return intersection&&ray.origin.distanceTo(hit)<=far?hit.y+offsetY:null;
    };
    let top=null;
    for(const list of [local,wide])for(const i of list){
      const y=test(i);if(y===null)continue;
      if(!heightOnly)return true;
      top=top===null?y:Math.max(top,y);
    }
    return heightOnly?top:false;
  };
}

// Snapshot static scene geometry near the proposed sites. Small objects use
// conservative world bounds, including individual instances. Large merged
// meshes are tested against their actual triangles.
export function createScenePlacementProbe(T,scene,{areas=[],exclude=[],accelerate=true,herriotSupport=false,profile=false}={}) {
  const snapshotStart=performance.now(),stats={acceleratedMeshes:0,acceleratedQueries:0,triangleTests:0,buildMs:0,queries:0,queryMs:0,snapshotMs:0,memoHits:0,visualOwnersSkipped:0};
  const exactMemo=new Map();
  const index=new ObjectIndex(32),large=[],mask=new Set(),skip=new Set(exclude.filter(Boolean));
  const cell=48,mark=(x,z,r)=>{for(let a=Math.floor((x-r)/cell);a<=Math.floor((x+r)/cell);a++)
    for(let b=Math.floor((z-r)/cell);b<=Math.floor((z+r)/cell);b++)mask.add(a+','+b);};
  for(const a of areas)if(Number.isFinite(a.x)&&Number.isFinite(a.z))mark(a.x,a.z,a.radius??22);
  const relevant=b=>{
    const x0=Math.floor(b.min.x/cell),x1=Math.floor(b.max.x/cell),z0=Math.floor(b.min.z/cell),z1=Math.floor(b.max.z/cell);
    if((x1-x0+1)*(z1-z0+1)>mask.size*2){
      for(const key of mask){const [x,z]=key.split(',').map(Number);if(x>=x0&&x<=x1&&z>=z0&&z<=z1)return true;}
      return false;
    }
    for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++)if(mask.has(i+','+j))return true;
    return false;
  };
  const box=new T.Box3(),matrix=new T.Matrix4(),instance=new T.Matrix4();
  function add(b,source,exactSupport=false){
    if(!relevant(b)||!Number.isFinite(b.min.y))return;
    index.reserve({x:(b.min.x+b.max.x)/2,z:(b.min.z+b.max.z)/2,yaw:0,
      width:Math.max(.02,b.max.x-b.min.x),depth:Math.max(.02,b.max.z-b.min.z),lo:b.min.y,hi:b.max.y,
      furniture:!!source?.userData.placementFurniture,exactSupport,herriotGround:!!source?.userData.herriotGround});
  }
  scene.updateMatrixWorld(true);
  function visit(o){
    if(o.userData.placementVisualOnly){stats.visualOwnersSkipped++;return;}
    if(skip.has(o)||o.userData.placementGround||o.userData.placementDynamic)return;
    if(o.isMesh&&o.geometry?.attributes?.position){
      const g=o.geometry;if(!g.boundingBox)g.computeBoundingBox();
      if(!g.boundingBox||g.boundingBox.isEmpty())return;
      if(o.isInstancedMesh){
        if(!o.boundingBox)o.computeBoundingBox();
        if(!o.boundingBox||!relevant(box.copy(o.boundingBox).applyMatrix4(o.matrixWorld)))return;
        for(let i=0;i<o.count;i++){
          o.getMatrixAt(i,instance);matrix.multiplyMatrices(o.matrixWorld,instance);
          box.copy(g.boundingBox).applyMatrix4(matrix);add(box,o);
        }
      }else{
        box.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
        if(!relevant(box))return;
        const w=box.max.x-box.min.x,d=box.max.z-box.min.z;
        // Keep the legacy conservative obstacle bounds for normal placement.
        // Only Herriot access can request exact small support surface contact.
        const small=w<=32&&d<=32,exactSupport=herriotSupport&&o.name.startsWith('Earth and stone road support');
        if(small)add(box,o,exactSupport);
        if(!small||exactSupport)large.push({object:o,box:box.clone(),queries:0,fast:undefined,onlyHerriot:small,herriotGround:!!o.userData.herriotGround,profile:profile?{name:o.name||'(unnamed)',parent:o.parent?.name||'(unnamed)',geometry:g.type,material:o.material?.type,triangles:(g.index?.count??g.attributes.position.count)/3,tests:0,ms:0,fastTests:0,fastMs:0}:null});
      }
    }
    for(const child of o.children)visit(child);
  }
  visit(scene);stats.snapshotMs=performance.now()-snapshotStart;
  // Snapshot broad phase: preserve all large geometry, but query only its
  // exact bounding-box cells (or the bounded wide-mesh fallback). Original
  // insertion order is retained for deterministic probes and support checks.
  const largeCells=new Map(),wideLarge=[],largeCell=100;
  for(const [order,b] of large.entries()){
    b.order=order;const x0=Math.floor(b.box.min.x/largeCell),x1=Math.floor(b.box.max.x/largeCell),z0=Math.floor(b.box.min.z/largeCell),z1=Math.floor(b.box.max.z/largeCell);
    if((x1-x0+1)*(z1-z0+1)>256){wideLarge.push(b);continue;}
    for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){const k=i+','+j;if(!largeCells.has(k))largeCells.set(k,[]);largeCells.get(k).push(b);}
  }
  const nearbyLarge=(x,z)=>{const a=largeCells.get(Math.floor(x/largeCell)+','+Math.floor(z/largeCell))??[];return wideLarge.length?[...a,...wideLarge].sort((a,b)=>a.order-b.order):a;};
  const ray=new T.Raycaster(),p=new T.Vector3(),hits=[];
  const query=function(x,z,lo,hi,ignore=null){
    const probeStart=performance.now();stats.queries++;try{
    const q={x,z,width:.01,depth:.01,yaw:0};
    for(const b of index.query(q))if(!(herriotSupport&&ignore?.groundContact&&(b.exactSupport||b.herriotGround))&&!(ignore?.table&&b.furniture&&Math.hypot(x-ignore.x,z-ignore.z)<=1.4)&&b!==ignore&&x>=b.x-b.width/2&&x<=b.x+b.width/2&&
      z>=b.z-b.depth/2&&z<=b.z+b.depth/2&&b.hi>=lo&&b.lo<=hi)return true;
    for(const b of nearbyLarge(x,z)){
      if(b.onlyHerriot&&!ignore?.groundContact||herriotSupport&&ignore?.groundContact&&b.herriotGround)continue;
      if(x<b.box.min.x||x>b.box.max.x||z<b.box.min.z||z>b.box.max.z||hi<b.box.min.y||lo>b.box.max.y)continue;
      const surface=herriotSupport&&ignore?.groundContact&&b.object.name.startsWith('Earth and stone road support');
      const bottom=surface?Math.max(lo,ignore.groundY+.35):lo;
      if(bottom>hi)continue;
      // Production-wide immutable markings benefit from the same exact index
      // on first contact; all guards and fallback remain in its constructor.
      if(accelerate&&b.fast===undefined&&++b.queries>=(b.object.name==='Native surveyed road markings'?1:12)){
        const start=performance.now();b.fast=createVerticalTriangleIndex(T,b.object);stats.buildMs+=performance.now()-start;
        if(b.fast)stats.acceleratedMeshes++;
      }
      if(b.fast){stats.acceleratedQueries++;const start=b.profile?performance.now():0,hit=b.fast(x,z,bottom,hi,stats);if(b.profile){b.profile.fastTests++;b.profile.fastMs+=performance.now()-start;}if(hit)return true;continue;}
      ray.set(p.set(x,hi,z),new T.Vector3(0,-1,0));ray.near=0;ray.far=Math.max(.001,hi-bottom);
      const start=b.profile?performance.now():0;hits.length=0;ray.intersectObject(b.object,false,hits);
      if(b.profile){b.profile.tests++;b.profile.ms+=performance.now()-start;}
      if(hits.length)return true;
    }
    return false;
    }finally{stats.queryMs+=performance.now()-probeStart;}
  };
  // Only cache exact repeated probes against this immutable scene snapshot.
  // Table-specific and ground-contact ignore rules are never memoized.
  const obstacleAt=function(x,z,lo,hi,ignore=null){
    if(!accelerate||ignore!==null||![x,z,lo,hi].every(Number.isFinite))return query(x,z,lo,hi,ignore);
    const k=x+'|'+z+'|'+lo+'|'+hi;if(exactMemo.has(k)){stats.memoHits++;return exactMemo.get(k);}
    if(exactMemo.size>=24000)exactMemo.clear();
    const result=query(x,z,lo,hi,ignore);exactMemo.set(k,result);return result;
  };
  // A road embankment is walkable soil only where its actual surface has a
  // continuous, gentle grade. Return its top height for the access-path audit.
  obstacleAt.supportHeightAt=(x,z,base)=>{
    if(!herriotSupport||!Number.isFinite(base))return null;
    let top=null;
    for(const b of nearbyLarge(x,z)){
      if(!b.object.name.startsWith('Earth and stone road support')||
         x<b.box.min.x||x>b.box.max.x||z<b.box.min.z||z>b.box.max.z||b.box.max.y<base)continue;
      if(accelerate&&b.fast===undefined){
        const start=performance.now();b.fast=createVerticalTriangleIndex(T,b.object);stats.buildMs+=performance.now()-start;
        if(b.fast)stats.acceleratedMeshes++;
      }
      const lo=base-.5,hi=b.box.max.y+.05;let y=null;
      if(b.fast){stats.acceleratedQueries++;y=b.fast(x,z,lo,hi,stats,true);}
      else{
        ray.set(p.set(x,hi,z),new T.Vector3(0,-1,0));ray.near=0;ray.far=Math.max(.001,hi-lo);
        hits.length=0;ray.intersectObject(b.object,false,hits);y=hits[0]?.point.y??null;
      }
      if(y!==null&&y>base)top=top===null?y:Math.max(top,y);
    }
    return top;
  };
  obstacleAt.stats=()=>({...stats,...(profile?{largeMeshes:large.map(b=>b.profile).filter(Boolean).sort((a,b)=>b.ms-a.ms).slice(0,40)}:{})});return obstacleAt;
}
