import shapes from './roadside-sculpt.mjs?v=2';

// All instances keep their original transforms, colours and placement.
function foliageTexture(T){
  const c=document.createElement('canvas');
  c.width=c.height=256;
  const g=c.getContext('2d');
  let seed=3187;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  g.fillStyle='#404f3b';g.fillRect(0,0,256,256);
  for(let i=0;i<1900;i++){
    const x=random()*256,y=random()*256,a=random()*Math.PI;
    const value=100+Math.floor(random()*155);
    g.fillStyle='rgb('+value+','+Math.min(255,value+19)+','+Math.floor(value*.72)+')';
    g.beginPath();g.ellipse(x,y,4+random()*5,2+random()*2,a,0,Math.PI*2);g.fill();
  }
  const map=new T.CanvasTexture(c);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  return map;
}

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
  if(kind==='shrub'||kind==='scrub'){
    const scale=kind==='scrub'?1.38:1;
    append(shapes.shrub,scale,scale,scale,0,0,0,h=>.46+.76*h);
  }else if(kind==='flower'){
    append(shapes.flower,1,1,1,0,0,0,h=>.55+2.6*h);
  }else if(kind==='post'){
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
  if(kind==='shrub'||kind==='scrub'){
    const uv=[];
    for(let i=0;i<pos.length;i+=3){
      const x=pos[i],y=pos[i+1],z=pos[i+2];
      // Project each flat face along its strongest normal to avoid stretched leaves.
      const normal=g.attributes.normal,j=i/3;
      const a=Math.abs(normal.getX(j)),b=Math.abs(normal.getY(j)),c=Math.abs(normal.getZ(j));
      if(a>b&&a>c)uv.push(z,y);
      else if(b>c)uv.push(x,z);
      else uv.push(x,y);
    }
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  }
  g.computeBoundingSphere();
  return g;
}

export function createRoadsideDetail(T,detail){
  const geometries=new Map(),materials=new Map(),items=[];
  let foliage;
  function apply(item){
    const {mesh,kind,geometry,material}=item;
    if(detail>=55){
      if(!geometries.has(kind))geometries.set(kind,sculpt(T,kind));
      const key=material.uuid+':'+kind;
      if(!materials.has(key)){
        const finish=material.clone();
        finish.vertexColors=true;
        if(kind==='scrub')finish.color.setHex(0x758542);
        if((kind==='shrub'||kind==='scrub')&&typeof document!=='undefined'){
          finish.map=foliage??=foliageTexture(T);
          finish.color.multiplyScalar(1.35);
        }
        if(kind==='stone')finish.color.setHex(0x827b6b);
        if(kind==='flower')finish.side=T.DoubleSide;
        materials.set(key,finish);
      }
      mesh.geometry=geometries.get(kind);
      mesh.material=materials.get(key);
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
