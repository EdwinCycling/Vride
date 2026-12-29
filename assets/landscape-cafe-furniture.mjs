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
  const materials={
    iron:new T.MeshStandardMaterial({color:0x45473c,roughness:.72,metalness:.27}),
    wood:new T.MeshStandardMaterial({color:0x92704a,roughness:.88}),
    stone:new T.MeshStandardMaterial({color:0xc9bd9f,roughness:.92})
  };
  const dummy=new T.Object3D();
  function add(group,placements){
    if(!placements.length)return;
    const batches=new Map();
    function part(shape,mat,frame,position,scale=[1,1,1],rotation=null){
      dummy.position.fromArray(position);dummy.scale.fromArray(scale);
      dummy.quaternion.identity();if(rotation)dummy.quaternion.copy(rotation);
      dummy.updateMatrix();
      const key=shape.uuid+mat;
      if(!batches.has(key))batches.set(key,{shape,mat,matrices:[]});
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
      part(top,'stone',frame,[0,.77,0]);part(rim,'iron',frame,[0,.738,0]);
      rod(frame,[0,.06,0],[0,.74,0],.038);
      for(let k=0;k<4;k++){
        const a=k*Math.PI/2,dx=Math.cos(a)*.32,dz=Math.sin(a)*.32;
        rod(frame,[0,.17,0],[dx,.035,dz],.024);
        part(box,'iron',frame,[dx,.025,dz],[.09,.04,.07]);
      }
      for(const side of [-1,1]){
        // The chair faces the table. The curved back stays on the outer side.
        const chair=frame.clone().multiply(localFrame(side*.76,0,0,side*Math.PI/2));
        for(const xx of [-1,1])for(const zz of [-1,1])
          rod(chair,[xx*.21,.025,zz*.21],[xx*.17,.46,zz*.17],.015);
        for(const xx of [-1,1])rod(chair,[xx*.19,.22,-.19],[xx*.19,.22,.19],.011);
        part(bow,'iron',chair,[0,0,0]);
        for(let k=0;k<4;k++)part(box,'wood',chair,[0,.46,(k-1.5)*.095],[.42,.035,.081]);
        for(let k=0;k<3;k++)part(box,'wood',chair,[0,.65+k*.09,.205+k*.008],[.36,.063,.029]);
      }
    }
    for(const {shape,mat,matrices} of batches.values()){
      const mesh=new T.InstancedMesh(shape,materials[mat],matrices.length);
      matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
      mesh.userData.sharedGeometry=true;mesh.castShadow=mesh.receiveShadow=true;
      mesh.computeBoundingSphere();group.add(mesh);
    }
  }
  return {add};
}
