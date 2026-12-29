import shapes from './roadside-sculpt.mjs?v=3';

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

function sculpt(T,kind,fine=false){
  const pos=[],rgb=[];
  function append(shape,sx,sy,sz,x,y,z,shade){
    for(const face of shape.faces){
      for(const i of face){
        const [a,b,c]=shape.points[i];
        pos.push(a*sx+x,b*sy+y,c*sz+z);
        const light=shade(b);
        if(Array.isArray(light))rgb.push(...light);
        else rgb.push(light,light,light);
      }
    }
  }
  if(kind==='shrub'||kind==='scrub'){
    const scale=kind==='scrub'?1.38:1;
    append(shapes.shrub,scale,scale,scale,0,0,0,h=>.46+.76*h);
  }else if(fine&&kind==='flower'){
    const {points,leaf,petal,pollen}=shapes.meadow;
    append({points,faces:leaf},1,1,1,0,0,0,h=>[.07+h*.36,.16+h*.86,.028+h*.08]);
    append({points,faces:petal},1,1,1,0,0,0,h=>.84+h*1.35);
    append({points,faces:pollen},1,1,1,0,0,0,()=>[1,.49,.032]);
  }else if(kind==='flower'){
    append(shapes.flower,1,1,1,0,0,0,h=>.55+2.6*h);
  }else if(kind==='post'){
    append(shapes.post,1,1,1,0,0,0,h=>.7+.35*h);
    append(shapes.post,1.05,.235,1.055,0,.61,0,()=>.032);
    if(fine){
      append(shapes.post,1.065,.047,1.07,0,.002,0,()=>.23);
      append(shapes.post,1.014,.016,1.018,0,.85,0,()=>.34);
    }
  }else if(fine&&kind==='reflector'){
    for(const side of [-1,1]){
      // A recessed rectangular surround keeps the pair under 240 triangles.
      const surround={
        points:[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]],
        faces:[[2,1,0],[3,2,0],[4,5,6],[4,6,7],[0,1,5],[0,5,4],
               [1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]]
      };
      append(surround,.01,.15,.049,side*.086-.005,.642,-.0245,()=>.32);
      for(const y of [.65,.718])append(shapes.post,.047,.067,.31,side*.092,y,0,()=>1.32);
    }
  }else if(kind==='reflector'){
    for(const side of [-1,1])append(shapes.post,.075,.155,.32,side*.086,.648,0,()=>1);
  }else{
    const shade=h=>.72+.43*h;
    if(kind==='cluster'){
      append(shapes.rock,.79,.51,.67,0,.28,0,shade);
      append(fine?shapes.shale:shapes.rock,-.44,.32,-.43,.47,.16,.27,shade);
      if(fine)append(shapes.shale,.31,.21,.29,-.45,.077,.42,shade);
    }else append(fine&&kind==='stone'?shapes.shale:shapes.rock,1,1.25,1,0,-.12,0,shade);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.computeVertexNormals();
  if(!['flower','post','reflector'].includes(kind)){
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

function plantedSprays(T,kind){
  const pos=[],uv=[],normals=[],indices=[],scale=kind==='scrub'?1.42:1;
  for(let i=0;i<5;i++){
    const angle=i*2.4,x=Math.cos(angle),z=Math.sin(angle),width=(i===0?1.82:1.26)*scale;
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      const offset=i===0?0:.32*scale;
      pos.push((u-.5)*width*x-offset*z,v*width*.84-.09*scale,(u-.5)*width*z+offset*x);
      uv.push(u,v);
      normals.push((2*u-1)*x*.6,.8,(2*u-1)*z*.6);
    }
    const a=4*i;
    indices.push(a,a+1,a+2,a,a+2,a+3);
  }
  const g=new T.BufferGeometry();
  for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['normal',normals,3]])g.setAttribute(name,new T.Float32BufferAttribute(data,size));
  g.setIndex(indices);
  return g;
}

// Assign a stable atlas cell per instance. The original UVs stay intact at lower levels.
export function usePlantAtlas(material,rows,enabled=false){
  const grid={value:enabled?1:0},previous=material.onBeforeCompile;
  const previousKey=material.customProgramCacheKey();
  material.userData.floraGrid=grid;
  material.customProgramCacheKey=()=>previousKey+'-flora-pos2-'+rows;
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    shader.uniforms.uPlantAtlas=grid;
    shader.vertexShader='uniform float uPlantAtlas;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      #ifdef USE_MAP
      if(uPlantAtlas>.5){
        // Same plant after re-batching. Hash the anchor, never the camera.
        vec2 anchor=modelMatrix[3].xz;
        #ifdef USE_INSTANCING
          anchor=(modelMatrix*instanceMatrix[3]).xz;
        #endif
        vec3 p=fract(floor(anchor.xyx*32.)*vec3(.1031,.1030,.0973));
        p+=dot(p,p.yzx+33.33);
        float cell=floor(fract((p.x+p.y)*p.z)*${rows*3}.);
        vec2 tile=vec2(mod(cell,3.),floor(cell/3.));
        vMapUv=(tile+.008+.984*uv)/vec2(3.,${rows}.);
      }
      #endif`);
  };
}

export function createRoadsideDetail(T,detail,{loadTexture,plantFinish=null}={}){
  const maps=new Map(),pending=new Set(),bindings=[];
  function request(kind){
    if(maps.has(kind)||pending.has(kind)||(!loadTexture&&typeof document==='undefined'))return;
    pending.add(kind);
    const file=kind==='grass'?'flora-grasses.webp':kind==='shrub'?'flora-shrubs.webp':'verge-'+kind+(kind==='bark'||kind==='normal'?'.jpg':'.webp');
    const url=new URL('./'+file,import.meta.url).href;
    const promise=loadTexture?loadTexture(url):new T.TextureLoader().loadAsync(url);
    promise.then(map=>{
      if(kind!=='normal')map.colorSpace=T.SRGBColorSpace;
      map.anisotropy=4;
      if(kind==='bark'||kind==='normal')map.wrapS=map.wrapT=T.RepeatWrapping;
      if(kind==='shrub')maps.set('scrub',map);
      maps.set(kind,map);
      if(detail>=90)refresh();
    },()=>pending.delete(kind));
  }
  function bind(material,kind){
    bindings.push({material,kind,original:material.map,color:material.color.clone()});
    updateMap(bindings.at(-1));
  }
  function updateMap({material,kind,original,color}){
    if(detail>=90)request(kind);
    const active=detail>=90&&maps.has(kind);
    material.map=active?maps.get(kind):original;
    material.color.copy(color);
    if(kind==='grass'&&material.userData.floraGrid)material.userData.floraGrid.value=active?1:0;
  }
  function refresh(){bindings.forEach(updateMap);items.forEach(apply);}
  function tier(value){return value>=90?2:value>=55?1:0;}
  const geometries=new Map(),materials=new Map(),items=[];
  // Only surveyed source placements opt in: their instance scale carries a
  // physical width and height, and their origin is the surveyed ground root.
  const sourceEnvelopes=new WeakMap();
  function normalizeSourceGeometry(geometry){
    if(sourceEnvelopes.has(geometry))return sourceEnvelopes.get(geometry);
    const pos=geometry.attributes.position;
    let radius=0,minY=Infinity,maxY=-Infinity;
    for(let i=0;i<pos.count;i++){
      radius=Math.max(radius,Math.hypot(pos.getX(i),pos.getZ(i)));
      minY=Math.min(minY,pos.getY(i));maxY=Math.max(maxY,pos.getY(i));
    }
    if(!Number.isFinite(radius)||radius<=0||!Number.isFinite(maxY-minY)||maxY<=minY)return geometry;
    const normalized=geometry.clone().translate(0,-minY,0).scale(.5/radius,1/(maxY-minY),.5/radius);
    normalized.computeBoundingBox();normalized.computeBoundingSphere();
    sourceEnvelopes.set(geometry,normalized);
    return normalized;
  }
  let foliage;
  function apply(item){
    const {mesh,kind,geometry,material}=item;
    if(detail>=55){
      const fine=detail>=90&&['flower','post','reflector','cluster','stone'].includes(kind);
      const plant=kind==='shrub'||kind==='scrub';
      const rock=['rock','stone','cluster'].includes(kind);
      if(plant&&detail>=90)request('shrub');
      if(rock&&detail>=90&&maps.has('rock'))request('normal');
      const photo=detail>=90&&((plant&&maps.has(kind))||(rock&&maps.has('rock')));
      const key=material.uuid+':'+kind+':'+photo+':'+fine;
      const shape=photo&&plant?kind+'-photo':fine?kind+'-fine':kind;
      if(!geometries.has(shape))geometries.set(shape,photo&&plant?plantedSprays(T,kind):sculpt(T,kind,fine));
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
        if(fine&&kind==='flower'){
          // Only neutral petals inherit the regional instance colour.
          finish.onBeforeCompile=shader=>{
            shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',
              '#include <color_vertex>\nif(abs(color.r-color.g)>.01)vColor.rgb=color.rgb;');
          };
        }
        if(fine&&kind==='reflector')finish.roughness=.28;
        if(photo&&plant){
          finish.map=maps.get(kind);
          finish.alphaTest=.34;
          finish.side=T.DoubleSide;
          finish.vertexColors=false;
          finish.flatShading=false;
          finish.color.setScalar(material.color.r===1?1.95:1.15);
          usePlantAtlas(finish,4,true);
        }else if(photo&&rock){
          finish.map=maps.get('rock');
          finish.color.lerp(new T.Color(0xffffff),.76);
        }
        if(plantFinish&&(kind==='shrub'||kind==='scrub'||kind==='flower'))plantFinish(finish,kind);
        materials.set(key,finish);
      }
      if(photo&&rock&&maps.has('normal')&&!materials.get(key).normalMap){
        const finish=materials.get(key);
        finish.normalMap=maps.get('normal');
        finish.normalScale.set(.66,.66);
        finish.needsUpdate=true;
      }
      mesh.geometry=geometries.get(shape);
      mesh.material=materials.get(key);
    }else{
      mesh.geometry=geometry;
      mesh.material=material;
    }
    if(item.normalizeSourceEnvelope)mesh.geometry=normalizeSourceGeometry(mesh.geometry);
    if(mesh.isInstancedMesh)mesh.boundingSphere=mesh.boundingBox=null;
  }
  return {
    bind,
    setRockMap(map){maps.set('rock',map);if(detail>=90)refresh();},
    add(mesh,kind='rock',{normalizeSourceEnvelope=false}={}){
      const item={mesh,kind,geometry:mesh.geometry,material:mesh.material,normalizeSourceEnvelope:kind==='shrub'&&normalizeSourceEnvelope};
      items.push(item);
      if(plantFinish&&(kind==='shrub'||kind==='scrub'||kind==='flower'))plantFinish(item.material,kind);
      apply(item);
    },
    setDetail(value){
      if(tier(detail)===tier(value))return;
      detail=value;
      refresh();
    }
  };
}
