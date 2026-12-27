import shapes from './roadside-sculpt.mjs?v=1';

// All instances keep their original transforms, colours and placement.
function sculpt(T,kind){
  const pos=[],rgb=[];
  function append(shape,sx,sy,sz,x,y,z,shade){
    for(const face of shape.faces){
      for(const i of face){
        const [a,b,c]=shape.points[i];
        pos.push(a*sx+x,b*sy+y,c*sz+z);
        const light=shade(b);
        rgb.push(light,light,light);
      }
    }
  }
  if(kind==='post'){
    append(shapes.post,1,1,1,0,0,0,h=>.7+.35*h);
    append(shapes.post,1.05,.235,1.055,0,.61,0,()=>.032);
  }else if(kind==='reflector'){
    for(const side of [-1,1])append(shapes.post,.075,.155,.32,side*.086,.648,0,()=>1);
  }else{
    const shade=h=>.72+.43*h;
    if(kind==='cluster'){
      append(shapes.rock,.79,.51,.67,0,.28,0,shade);
      append(shapes.rock,-.44,.32,-.43,.47,.16,.27,shade);
    }else append(shapes.rock,1,1.25,1,0,-.12,0,shade);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export function createRoadsideDetail(T,detail){
  const geometries=new Map(),materials=new Map(),items=[];
  function apply(item){
    const {mesh,kind,geometry,material}=item;
    if(detail>=55){
      if(!geometries.has(kind))geometries.set(kind,sculpt(T,kind));
      if(!materials.has(material)){
        const finish=material.clone();
        finish.vertexColors=true;
        materials.set(material,finish);
      }
      mesh.geometry=geometries.get(kind);
      mesh.material=materials.get(material);
    }else{
      mesh.geometry=geometry;
      mesh.material=material;
    }
    if(mesh.isInstancedMesh)mesh.boundingSphere=mesh.boundingBox=null;
  }
  return {
    add(mesh,kind='rock'){
      const item={mesh,kind,geometry:mesh.geometry,material:mesh.material};
      items.push(item);
      apply(item);
    },
    setDetail(value){
      if((detail>=55)===(value>=55))return;
      detail=value;
      items.forEach(apply);
    }
  };
}
