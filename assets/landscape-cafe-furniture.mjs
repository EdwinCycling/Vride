// Reusable, metre-scaled café furniture. Placements are [x, groundY, z, yaw].
// The same geometry is instanced for every terrace in a terrain tile.
export function createCafeFurnitureLibrary(T){
  const box=new T.BoxGeometry(1,1,1),tube=new T.CylinderGeometry(1,1,1,8),
    top=new T.CylinderGeometry(.42,.42,.045,24),
    rim=new T.CylinderGeometry(.425,.425,.025,24);
  const V=(x,y,z)=>new T.Vector3(x,y,z),up=V(0,1,0);
  const bow=new T.TubeGeometry(new T.CatmullRomCurve3([
    V(-.20,.46,.17),V(-.21,.78,.20),V(-.13,.91,.23),
    V(.13,.91,.23),V(.21,.78,.20),V(.20,.46,.17)
  ]),18,.015,6,false);
  const cup=new T.CylinderGeometry(.043,.029,.067,12),handle=new T.TorusGeometry(.022,.005,5,10);
  const materials={
    glaze:new T.MeshStandardMaterial({color:0xffffff,roughness:.27}),
    iron:new T.MeshStandardMaterial({color:0x45473c,roughness:.72,metalness:.27}),
    wood:new T.MeshStandardMaterial({color:0xffffff,roughness:.88}),
    stone:new T.MeshStandardMaterial({color:0xffffff,roughness:.92})
  };
  const dummy=new T.Object3D();
  function add(group,placements){
    if(!placements.length)return;
    const batches=new Map();
    function part(shape,mat,frame,position,scale=[1,1,1],rotation=null,tint=0xffffff){
      dummy.position.fromArray(position);dummy.scale.fromArray(scale);
      dummy.quaternion.identity();if(rotation)dummy.quaternion.copy(rotation);
      dummy.updateMatrix();
      const key=shape.uuid+mat;
      if(!batches.has(key))batches.set(key,{shape,mat,matrices:[],tints:[]});
      batches.get(key).tints.push(tint);
      batches.get(key).matrices.push(frame.clone().multiply(dummy.matrix));
    }
    function rod(frame,a,b,r){
      const p=V(...a),d=V(...b).sub(p),length=d.length();
      const q=new T.Quaternion().setFromUnitVectors(up,d.normalize());
      part(tube,'iron',frame,p.addScaledVector(d,length/2).toArray(),[r,length,r],q);
    }
    function localFrame(x,y,z,yaw){
      return new T.Matrix4().compose(V(x,y,z),new T.Quaternion().setFromAxisAngle(up,yaw),V(1,1,1));
    }
    for(const [x,y,z,yaw=0] of placements){
      const frame=localFrame(x,y,z,yaw);
      // Position seed, independent of tile loading order. Keep the 1.1 m envelope.
      let seed=Math.imul(Math.round(x*100),73856093)^Math.imul(Math.round(z*100),19349663);
      const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      const wood=[0x91512f,0xae7545,0x346356,0x355d72,0x813b30][Math.floor(random()*5)];
      const surface=[0xd4c9af,0xeae3d8,0xb6ac99][Math.floor(random()*3)];
      part(top,'stone',frame,[0,.77,0],[1,1,1],null,surface);
      const servings=Math.floor(random()*3);
      for(let i=0;i<servings;i++){
        const dx=i?-.22:.22,dz=(random()-.5)*.24;
        part(tube,'glaze',frame,[dx,.799,dz],[.078,.013,.078]);
        part(cup,'glaze',frame,[dx,.839,dz]);
        part(handle,'glaze',frame,[dx+.044,.842,dz]);
        part(tube,'glaze',frame,[dx,.873,dz],[.036,.002,.036],null,0x532615);
      }
      part(rim,'iron',frame,[0,.738,0]);
      rod(frame,[0,.06,0],[0,.74,0],.038);
      for(let k=0;k<4;k++){
        const a=k*Math.PI/2,dx=Math.cos(a)*.32,dz=Math.sin(a)*.32;
        rod(frame,[0,.17,0],[dx,.035,dz],.024);
        part(box,'iron',frame,[dx,.025,dz],[.09,.05,.07]);
      }
      for(const side of [-1,1]){
        // The chair faces the table. The curved back stays on the outer side.
        const chair=frame.clone().multiply(localFrame(side*(.70+.06*random()),0,(random()-.5)*.085,side*Math.PI/2+(random()-.5)*.25));
        for(const xx of [-1,1])for(const zz of [-1,1])
          rod(chair,[xx*.21,.009,zz*.21],[xx*.17,.46,zz*.17],.015);
        for(const xx of [-1,1])rod(chair,[xx*.19,.22,-.19],[xx*.19,.22,.19],.011);
        part(bow,'iron',chair,[0,0,0]);
        for(let k=0;k<4;k++)part(box,'wood',chair,[0,.46,(k-1.5)*.095],[.42,.035,.081],null,wood);
        const n=random()<.5?2:3;
        for(let k=0;k<n;k++)part(box,'wood',chair,[0,.65+k*.18/(n-1),.205+k*.008],[.39,n===2?.094:.063,.029],null,wood);
      }
    }
    for(const {shape,mat,matrices,tints} of batches.values()){
      const mesh=new T.InstancedMesh(shape,materials[mat],matrices.length);
      matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
      if(mat!=='iron')tints.forEach((v,i)=>mesh.setColorAt(i,new T.Color(v)));
      mesh.userData.sharedGeometry=true;mesh.castShadow=mesh.receiveShadow=true;
      mesh.computeBoundingSphere();group.add(mesh);
    }
  }
  return {add,dispose(){for(const g of [box,tube,top,rim,bow,cup,handle])g.dispose();for(const m of Object.values(materials))m.dispose();}};
}
