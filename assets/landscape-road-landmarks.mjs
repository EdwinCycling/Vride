// Reusable roadside objects. Local +Z faces the viewer/road. Dimensions are
// expressed in metres; the caller supplies ground heights relative to the base.
export function createTomSimpsonMemorial(T,{ground=()=>0}={}){
  const group=new T.Group();
  group.name='Tom Simpson memorial';
  let seed=21387;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  function granite(){
    const n=256,bytes=new Uint8Array(n*n*4),patches=Array.from({length:32*32},random);
    for(let i=0;i<n*n;i++){
      const grain=random(),fleck=random(),patch=patches[((i>>8)>>3)*32+((i&255)>>3)]-.5;
      const v=(grain<.07?58+random()*35:fleck>.90?180+random()*40:120+random()*39)+patch*27;
      bytes.set([v*.99,v,v*1.01,255],i*4);
    }
    const map=new T.DataTexture(bytes,n,n,T.RGBAFormat);
    map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
    map.repeat.set(2,2);map.needsUpdate=true;map.generateMipmaps=true;
    map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
    return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.012,roughness:.9,color:0xe0e2e4});
  }
  const stone=granite(),concrete=new T.MeshStandardMaterial({map:stone.map,color:0xf5ebd8,roughness:1}),
    bronze=new T.MeshStandardMaterial({color:0x746048,roughness:.72,metalness:.22});
  function add(geometry,material,x,y,z,rotation=0){
    const object=new T.Mesh(geometry,material);
    object.position.set(x,y,z);object.rotation.y=rotation;
    object.castShadow=true;object.receiveShadow=true;object.userData.sharedGeometry=true;
    group.add(object);return object;
  }
  const box=(w,h,d,m,x,y,z)=>add(new T.BoxGeometry(w,h,d),m,x,y,z);
  // Extend foundations below the sampled ground so steps meet the hillside.
  function founded(w,d,x,z,top,material){
    let bottom=Infinity;
    for(const xx of [x-w/2,x+w/2])for(const zz of [z-d/2,z+d/2])
      bottom=Math.min(bottom,ground(xx,zz)-.25);
    bottom=Math.min(bottom,top-.12);
    box(w,top-bottom,d,material,x,(top+bottom)/2,z);
  }
  founded(2.15,1.35,0,0,.12,concrete);
  for(let i=0;i<13;i++){
    const z=.85+i*.44,top=Math.max(ground(0,z)+.045,.10-(i+1)*.19);
    founded(1.58,.445,0,z,top,concrete);
  }
  // A short, irregular gravel path meets the road at the foot of the stairs.
  const vertices=[],uv=[],indices=[];
  for(let i=0;i<=12;i++){
    const z=6.13+i*.31,w=.68+random()*.17;
    for(const x of [-w,w]){vertices.push(x,ground(x,z)+.075,z);uv.push(x*.8,z*.8);}
    if(i<12){const n=i*2;indices.push(n,n+2,n+1,n+1,n+2,n+3);}
  }
  const path=new T.BufferGeometry();
  path.setIndex(indices);path.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  path.setAttribute('uv',new T.Float32BufferAttribute(uv,2));path.computeVertexNormals();
  add(path,concrete,0,0,0);
  box(1.38,.35,.72,stone,0,.295,0);
  box(1.45,.07,.77,stone,0,.49,0);
  const outline=new T.Shape();
  outline.moveTo(-.43,0);outline.lineTo(.43,0);outline.lineTo(.44,.55);
  for(const [x,y] of [[.42,.84],[.40,1.05],[.34,1.23],[.29,1.39],[.18,1.49],
    [.10,1.60],[-.04,1.65],[-.15,1.61],[-.25,1.50],[-.31,1.39],[-.37,1.25],
    [-.42,1.01],[-.45,.78],[-.43,.42]])outline.lineTo(x,y);
  outline.closePath();
  const slab=new T.ExtrudeGeometry(outline,{depth:.32,bevelEnabled:true,bevelThickness:.025,
    bevelSize:.025,bevelSegments:2,curveSegments:12});
  slab.translate(0,0,-.16);add(slab,stone,0,.52,0);
  // The polished inset follows the profile cut into the granite.
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=640;
  const c=canvas.getContext('2d');
  c.fillStyle='rgba(188,190,187,.23)';c.beginPath();c.moveTo(101,257);
  c.quadraticCurveTo(88,218,120,186);c.quadraticCurveTo(102,160,119,128);
  c.quadraticCurveTo(112,91,157,70);c.quadraticCurveTo(199,55,225,91);
  c.lineTo(236,120);c.lineTo(226,134);c.lineTo(249,157);c.lineTo(233,166);
  c.lineTo(236,187);c.quadraticCurveTo(222,213,196,219);c.lineTo(191,252);
  c.quadraticCurveTo(226,263,245,291);c.lineTo(91,291);c.closePath();c.fill();
  c.strokeStyle='rgba(68,70,68,.48)';c.lineWidth=2;c.stroke();
  c.fillStyle='#a89c83';c.textAlign='center';c.textBaseline='middle';
  for(const [text,y,size] of [['À LA MÉMOIRE DE',338,23],['TOM SIMPSON',384,36],
    ['CHAMPION DU MONDE',431,20],['13 JUILLET 1967',475,23],['SES AMIS CYCLISTES',522,19]]){
    c.font='600 '+size+'px Georgia, serif';c.fillText(text,192,y,350);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const engraved=new T.MeshStandardMaterial({map,transparent:true,alphaTest:.07,roughness:1,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2});
  const face=add(new T.PlaneGeometry(.76,1.31),engraved,0,1.20,.186);
  face.castShadow=false;
  box(.10,.16,.012,bronze,.30,.87,.185);
  box(.22,.015,.11,bronze,.39,.535,.24);
  // Small tributes at the plinth, as commonly seen at the memorial.
  const bottleMat=[0x697f8a,0xd78f32,0xcac0a6].map(color=>new T.MeshStandardMaterial({color,roughness:.56}));
  for(let i=0;i<5;i++){
    const x=-.54+i*.24,z=.28+(i%2)*.07,y=.53;
    add(new T.CylinderGeometry(.035,.042,.15,9),bottleMat[i%3],x,y+.075,z);
    add(new T.CylinderGeometry(.021,.021,.035,8),bronze,x,y+.16,z);
  }
  return group;
}

export function createVentouxSummitSign(T){
  const group=new T.Group(),metal=new T.MeshStandardMaterial({color:0x747a76,roughness:.73,metalness:.45});
  const back=new T.MeshStandardMaterial({color:0x3e4640,roughness:.83});
  function add(g,m,x,y,z,rotation=0){
    const o=new T.Mesh(g,m);o.position.set(x,y,z);o.rotation.y=rotation;
    o.castShadow=true;o.receiveShadow=true;o.userData.sharedGeometry=true;group.add(o);return o;
  }
  // The post ends behind the lower edge so both faces remain unobstructed.
  add(new T.CylinderGeometry(.043,.043,2.0,10),metal,0,.9,0);
  add(new T.BoxGeometry(1.55,.56,.05),back,0,2.12,0);
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=280;
  const c=canvas.getContext('2d');c.fillStyle='#41463d';c.fillRect(0,0,768,280);
  c.strokeStyle='#777b6b';c.lineWidth=7;c.strokeRect(5,5,758,270);
  c.fillStyle='#e3dfd1';c.textAlign='center';c.textBaseline='middle';
  c.font='500 65px sans-serif';c.fillText('Sommet du Ventoux',384,91,720);
  c.font='500 62px sans-serif';c.fillText('1909 m',384,194,700);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const face=new T.MeshStandardMaterial({map,roughness:.92});
  add(new T.PlaneGeometry(1.52,.53),face,0,2.12,.026);
  add(new T.PlaneGeometry(1.52,.53),face,0,2.12,-.026,Math.PI);
  return group;
}

const climbParts=new WeakMap();
export function createClimbKilometreStone(T,marker){
  let parts=climbParts.get(T);
  if(!parts){
    const capShape=new T.Shape();
    capShape.moveTo(-.18,0);capShape.lineTo(.18,0);
    capShape.absarc(0,0,.18,0,Math.PI,false);capShape.closePath();
    const cap=new T.ExtrudeGeometry(capShape,{depth:.36,bevelEnabled:false,curveSegments:12});
    cap.translate(0,0,-.18);
    parts={
      base:new T.BoxGeometry(.61,.12,.61),body:new T.BoxGeometry(.36,.52,.36),cap,
      face:new T.PlaneGeometry(.33,.48),
      concrete:new T.MeshStandardMaterial({color:0x958e7f,roughness:1}),
      white:new T.MeshStandardMaterial({color:0xe6e1d5,roughness:1}),
      yellow:new T.MeshStandardMaterial({color:0xc9a642,roughness:.86}),capLabels:new Map(),
      capFace:new T.PlaneGeometry(.31,.105),side:new T.PlaneGeometry(.33,.48)
    };
    climbParts.set(T,parts);
  }
  const group=new T.Group();
  function add(g,m,x,y,z,rotation=0){
    const o=new T.Mesh(g,m);o.position.set(x,y,z);o.rotation.y=rotation;
    o.castShadow=true;o.receiveShadow=true;o.userData.sharedGeometry=true;group.add(o);
  }
  add(parts.base,parts.concrete,0,.03,0);
  add(parts.body,parts.white,0,.35,0);
  add(parts.cap,parts.yellow,0,.61,0);
  const canvas=document.createElement('canvas');canvas.width=192;canvas.height=288;
  const c=canvas.getContext('2d');c.fillStyle='#e6e1d5';c.fillRect(0,0,192,288);
  c.fillStyle='#33352f';c.textAlign='center';c.textBaseline='middle';
  for(const [text,y,size] of [['Pente à',45,30],[marker.slope,100,42],['Sommet à',172,29],[marker.summit,229,37]]){
    c.font='600 '+size+'px sans-serif';c.fillText(text,96,y,182);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const face=new T.MeshStandardMaterial({map,roughness:1});
  add(parts.face,face,0,.35,.181);
  const sideCanvas=document.createElement('canvas');sideCanvas.width=192;sideCanvas.height=288;
  const side=sideCanvas.getContext('2d');side.fillStyle='#e6e1d5';side.fillRect(0,0,192,288);
  side.fillStyle='#33352f';side.textAlign='center';side.textBaseline='middle';
  side.font='600 35px sans-serif';side.fillText('Altitude',96,94,180);
  side.font='600 40px sans-serif';side.fillText(Math.round(marker.elevation)+' m',96,155,180);
  const sideMap=new T.CanvasTexture(sideCanvas);sideMap.colorSpace=T.SRGBColorSpace;
  const sideMaterial=new T.MeshStandardMaterial({map:sideMap,roughness:1});
  add(parts.side,sideMaterial,.181,.35,0,Math.PI/2);
  add(parts.side,sideMaterial,-.181,.35,0,-Math.PI/2);
  const road=marker.road||'D 974';
  if(!parts.capLabels.has(road)){
    const cap=document.createElement('canvas');cap.width=192;cap.height=64;
    const ctx=cap.getContext('2d');ctx.fillStyle='#c9a642';ctx.fillRect(0,0,192,64);
    ctx.fillStyle='#33352f';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='600 42px sans-serif';ctx.fillText(road,96,32,180);
    const texture=new T.CanvasTexture(cap);texture.colorSpace=T.SRGBColorSpace;
    parts.capLabels.set(road,new T.MeshStandardMaterial({map:texture,roughness:.9}));
  }
  add(parts.capFace,parts.capLabels.get(road),0,.67,.181);
  return group;
}
