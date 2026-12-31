import test from 'node:test';
import assert from 'node:assert/strict';
import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
import {ObjectIndex} from '../assets/landscape-objects/placement-engine.mjs';
import {createLimburgKit,limburgSites,reserveLimburg} from '../assets/landscape-objects/limburg-kit.mjs';

const kit=createLimburgKit();
test.after(()=>kit.dispose());
const proof={source:'fixture',finalRoute:true,front:true,access:true,fits:true,
  sight:[{x:0,z:30,y:2},{x:60,z:35,y:2}]};
const env=()=>({index:new ObjectIndex(),ground:(x,z)=>.0008*z,
  water:()=>false,obstacleAt:()=>false,roadDistance:()=>3});
for(const [kind,s] of Object.entries(limburgSites)){
  let near;
  for(const lod of ['near','far'])test(kind+' '+lod,()=>{
    const g=kit.make(kind,lod),a=new T.Box3().setFromObject(g,true);
    assert.ok(a.min.x>=-s.width/2&&a.max.x<=s.width/2);
    assert.ok(a.min.z>=-s.depth/2&&a.max.z<=s.depth/2);
    assert.ok(a.min.y<=-.135&&a.max.y<=s.height);
    let count=0;
    g.traverse(o=>{if(o.isMesh)count+=(o.geometry.index??o.geometry.attributes.position).count*(o.count??1)});
    if(lod==='near')near=count;
    else assert.ok(count<near*.5);
    function free(x,y,z,d){
      const ray=new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(0,0,-1),0,d);
      assert.equal(ray.intersectObject(g).length,0);
    }
    if(kind==='cafe'||kind==='courtyard'){
      for(const x of [-.78,0,.78])for(const y of [.22,.85,1.4,1.95]){
        if(kind==='cafe')free(x,y,2.4,3.98);
        else free(x,y,11,15);
      }
    }else if(kind==='kiln')for(const x of [-3,0,3])free(x,1,2,3);
    else free(.065,1.25,2,2.2);
  });
  test(kind+' placement',()=>{
    const e=env();
    for(const f of [{x:0,z:0,yaw:0},{x:55,z:-10,yaw:1.28}]){
      assert.equal(reserveLimburg(kind,f,e).ok,false);
      for(const patch of [{ground:x=>.2*x},{water:()=>true},{roadDistance:()=>1.49},{obstacleAt:()=>true}]){
        assert.equal(reserveLimburg(kind,f,{...e,...patch},proof).ok,false);
      }
      const result=reserveLimburg(kind,f,e,proof);
      assert.ok(result.ok,result.reason);
      assert.equal(reserveLimburg(kind,f,e,proof).reason,'reserved');
    }
    assert.equal(e.index.items.length,2);
  });
}

