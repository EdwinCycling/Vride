import {T} from '../../assets/landscape-objects/herriot/workshop.mjs';
import {createLimburgKit,limburgSites} from './limburg-kit.mjs';

export const mappedMonumentStyles=new Map([
  [274517393,{wall:0x99533c,roof:0x565459,height:4.8,feature:'chapel'}],
  [900591058,{wall:0x9e8d70,roof:0x786e5c,height:4.2,feature:'kiln',flat:true}],
  [276810738,{wall:0xb8a886,roof:0x594a40,height:7.3,hip:true}]
]);

// Small facade details stay on the mapped wall. Their road-facing orientation
// is an interpretation until the entrance has independent evidence.
export function createMonumentFacades(T){
  const arch=(radius,spring)=>{
    const shape=new T.Shape();shape.moveTo(-radius,0);shape.lineTo(-radius,spring);
    shape.absarc(0,spring,radius,Math.PI,0,true);shape.lineTo(radius,0);shape.closePath();return shape;
  };
  const panel=new T.ShapeGeometry(arch(.5,1.05));
  const frame=new T.Shape();frame.moveTo(-.65,0);frame.lineTo(-.65,1.05);
  frame.absarc(0,1.05,.65,Math.PI,0,true);frame.lineTo(.65,0);frame.lineTo(.5,0);
  frame.lineTo(.5,1.05);frame.absarc(0,1.05,.5,0,Math.PI,false);frame.lineTo(-.5,0);frame.closePath();
  const surround=new T.ExtrudeGeometry(frame,{depth:.07,bevelEnabled:false,curveSegments:12});
  const box=new T.BoxGeometry(1,1,1),dark=new T.MeshStandardMaterial({color:0x302b25,roughness:1,side:T.DoubleSide});
  const stone=new T.MeshStandardMaterial({color:0xffffff,roughness:.9,side:T.DoubleSide});
  const iron=new T.MeshStandardMaterial({color:0x39352d,roughness:.8,metalness:.15});
  const glass=new T.MeshStandardMaterial({color:0x465b68,roughness:.35,side:T.DoubleSide});
  const ball=new T.SphereGeometry(.5,8,6);
  const dummy=new T.Object3D();
  function add(group,panels){
    function batch(geometry,material,items){
      if(!items.length)return;
      const mesh=new T.InstancedMesh(geometry,material,items.length);
      items.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(0,p.yaw,0);
        dummy.scale.set(...p.scale);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
        if(p.color!==undefined)mesh.setColorAt(i,new T.Color(p.color));});
      mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.receiveShadow=true;group.add(mesh);
    }
    const darkPanels=[],windows=[],frames=[],bars=[],columns=[],finials=[];
    for(const p of panels){
      const nx=Math.sin(p.yaw),nz=Math.cos(p.yaw),scaleY=p.height/1.55;
      const base={...p,x:p.x+nx*.035,z:p.z+nz*.035};
      (p.kind==='chapelWindow'?windows:darkPanels).push({...base,scale:[p.width,scaleY,1]});
      frames.push({...base,scale:[p.width,scaleY,1],color:p.kind==='kiln'?0xa99a7c:0xb4a38c});
      if(p.kind==='chapel')for(let j=-3;j<=3;j++){
        const u=j*p.width/8;
        bars.push({x:base.x+Math.cos(p.yaw)*u+nx*.025,z:base.z-Math.sin(p.yaw)*u+nz*.025,
          y:p.y+p.height*.34,yaw:p.yaw,scale:[.025,p.height*.68,.03]});
      }
      if(p.kind==='chapel')for(const side of [-1,1]){
        const u=side*p.width*.86,x=base.x+Math.cos(p.yaw)*u,z=base.z-Math.sin(p.yaw)*u;
        columns.push({x,y:p.y+p.height*.56,z,yaw:p.yaw,scale:[.18,p.height*1.12,.18]});
        finials.push({x,y:p.y+p.height*1.15,z,yaw:p.yaw,scale:[.22,.25,.22]});
      }
    }
    batch(panel,dark,darkPanels);batch(panel,glass,windows);batch(surround,stone,frames);
    batch(box,iron,bars);batch(box,stone,columns);batch(ball,stone,finials);
  }
  return {add,dispose(){for(const g of [panel,surround,box,ball])g.dispose();for(const m of [dark,stone,iron,glass])m.dispose();}};
}

// Models replace their own mapped footprint only. Their foundations follow the terrain.
export function streamMonuments(scene,plans){
  const kit=createLimburgKit(),active=new Map();
  const foundation=new T.BoxGeometry(1,1,1);
  const stone=new T.MeshStandardMaterial({color:0x807367,roughness:.96});
  function remove(root){
    scene.remove(root);
    root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
  }
  function update(x,z){
    for(const plan of plans){
      if(plan.mode!=='kit')continue;
      const d=Math.hypot(plan.x-x,plan.z-z),lod=d>950?null:d<140?'near':'far';
      const old=active.get(plan);
      if((old?.lod??null)===lod)continue;
      if(old){remove(old.root);active.delete(plan);}
      if(!lod)continue;
      const root=new T.Group();root.name=plan.label+'-'+lod;
      for(const module of plan.modules){
        const kind=plan.kind==='kiln'?'kilnMouth':plan.kind,spec=limburgSites[kind];
        const model=kit.make(kind,lod);
        model.scale.set(module.width/spec.width,1,module.depth/spec.depth);
        const part=new T.Group();part.position.set(module.x,module.y,module.z);part.rotation.y=module.yaw;
        part.add(model);
        const top=-.14,bottom=module.base-module.y,height=top-bottom;
        if(height>0){
          const base=new T.Mesh(foundation,stone);
          base.position.y=(top+bottom)/2;base.scale.set(module.width,height,module.depth);part.add(base);
        }
        root.add(part);
      }
      root.traverse(o=>{if(o.isMesh)o.receiveShadow=o.castShadow=true;});
      scene.add(root);active.set(plan,{lod,root});
    }
  }
  update.dispose=()=>{
    for(const {root} of active.values())remove(root);
    active.clear();kit.dispose();foundation.dispose();stone.dispose();
  };
  return update;
}
