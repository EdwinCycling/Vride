import {ObjectIndex} from './placement-engine.mjs';

// Snapshot static scene geometry near the proposed sites. Small objects use
// conservative world bounds, including individual instances. Large merged
// meshes are tested against their actual triangles.
export function createScenePlacementProbe(T,scene,{areas=[],exclude=[]}={}) {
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
  function add(b,source){
    if(!relevant(b)||!Number.isFinite(b.min.y))return;
    index.reserve({x:(b.min.x+b.max.x)/2,z:(b.min.z+b.max.z)/2,yaw:0,
      width:Math.max(.02,b.max.x-b.min.x),depth:Math.max(.02,b.max.z-b.min.z),lo:b.min.y,hi:b.max.y,
      furniture:!!source?.userData.placementFurniture});
  }
  scene.updateMatrixWorld(true);
  function visit(o){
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
        if(w<=32&&d<=32)add(box,o);
        else large.push({object:o,box:box.clone()});
      }
    }
    for(const child of o.children)visit(child);
  }
  visit(scene);
  const ray=new T.Raycaster(),p=new T.Vector3(),hits=[];
  return function obstacleAt(x,z,lo,hi,ignore=null){
    const q={x,z,width:.01,depth:.01,yaw:0};
    for(const b of index.query(q))if(!(ignore?.table&&b.furniture&&Math.hypot(x-ignore.x,z-ignore.z)<=1.4)&&b!==ignore&&x>=b.x-b.width/2&&x<=b.x+b.width/2&&
      z>=b.z-b.depth/2&&z<=b.z+b.depth/2&&b.hi>=lo&&b.lo<=hi)return true;
    for(const b of large){
      if(x<b.box.min.x||x>b.box.max.x||z<b.box.min.z||z>b.box.max.z||hi<b.box.min.y||lo>b.box.max.y)continue;
      ray.set(p.set(x,hi,z),new T.Vector3(0,-1,0));ray.near=0;ray.far=Math.max(.001,hi-lo);
      hits.length=0;ray.intersectObject(b.object,false,hits);
      if(hits.length)return true;
    }
    return false;
  };
}
