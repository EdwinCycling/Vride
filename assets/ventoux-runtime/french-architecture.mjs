// Architectural details are interpretations. The footprints and measured eaves
// come from the separate OSM/IGN data. Positions here use those footprints.
export const VENTOUX_LANDMARKS = Object.freeze({
  '45024500': {name:'Église Saint-Pierre',style:'basilica'},
  '83907199': {name:'Chapelle Sainte-Croix',style:'chapel'},
  '83906092': {name:'Le Chalet Reynard',style:'restaurant'},
  '1563876173': {name:'Observatoire du Mont-Ventoux',style:'observatory'},
});

export function createFrenchArchitecture(T){
  const box=new T.BoxGeometry(1,1,1);
  const cylinder=new T.CylinderGeometry(.5,.5,1,10);
  const circle=new T.CircleGeometry(.5,20);
  const ring=new T.TorusGeometry(.5,.095,6,20);
  const scroll=new T.TorusGeometry(.5,.13,6,16,Math.PI*1.65);
  const triangle=(()=>{
    const s=new T.Shape();s.moveTo(-.5,0);s.lineTo(.5,0);s.lineTo(0,.35);s.closePath();
    return new T.ExtrudeGeometry(s,{depth:.15,bevelEnabled:false});
  })();
  const slopingWall=(()=>{
    // Chalet Reynard has a small, single-pitch upper room above the terrace.
    const s=new T.Shape();s.moveTo(-.5,0);s.lineTo(.5,0);
    s.lineTo(.5,1.05);s.lineTo(-.5,.75);s.closePath();
    const g=new T.ExtrudeGeometry(s,{depth:1,bevelEnabled:false});
    g.translate(0,0,-.5);return g;
  })();
  const signPlane=new T.PlaneGeometry(1,1);
  function archPath(path,w,h,bottom){
    const r=w/2,shoulder=bottom+h-r;
    path.moveTo(-r,bottom);path.lineTo(r,bottom);path.lineTo(r,shoulder);
    path.quadraticCurveTo(r,shoulder+r,0,shoulder+r);
    path.quadraticCurveTo(-r,shoulder+r,-r,shoulder);path.closePath();
  }
  const archPanel=(()=>{
    const s=new T.Shape();archPath(s,1,2,-1);
    return new T.ExtrudeGeometry(s,{depth:.06,bevelEnabled:false});
  })();
  const archFrame=(()=>{
    const s=new T.Shape();archPath(s,1.34,2.24,-1.12);
    const h=new T.Path();archPath(h,1.03,2.02,-1.01);s.holes.push(h);
    return new T.ExtrudeGeometry(s,{depth:.18,bevelEnabled:false});
  })();
  const materials={
    stone:new T.MeshStandardMaterial({color:0xffffff,roughness:.96}),
    wood:new T.MeshStandardMaterial({color:0x684d36,roughness:.94}),
    dark:new T.MeshStandardMaterial({color:0x415458,roughness:.30,metalness:.10}),
    iron:new T.MeshStandardMaterial({color:0x4a4b41,roughness:.75,metalness:.3})
  };
  // A subdued sky and ground reflection keeps shaded glazing readable without
  // requiring a scene-wide environment map.
  materials.dark.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      vec3 reflection=mix(vec3(.065,.078,.055),vec3(.30,.39,.46),smoothstep(-.08,.32,reflected.y));
      float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
      outgoingLight+=reflection*(.12+.32*fresnel);
      #include <opaque_fragment>`);
  };
  const shapes={box,cylinder,circle,ring,scroll,triangle,archPanel,archFrame,slopingWall};
  return function batch(group){
    const batches=new Map();
    function put(shape,material,x,y,z,angle,sx,sy,sz,color=0xffffff,roll=0,pitch=0){
      const key=shape+'|'+material;
      if(!batches.has(key))batches.set(key,[]);
      batches.get(key).push({x,y,z,angle,sx,sy,sz,color,roll,pitch});
    }
    function add(f,h0,h,front,{tileHeight,detail,signMaterial}){
      const ringPts=f.ring.slice(0,-1),style=VENTOUX_LANDMARKS[f.osmId]?.style;
      if(!detail&&!style)return;
      let area=0;
      for(let i=0;i<ringPts.length;i++){
        const a=ringPts[i],b=ringPts[(i+1)%ringPts.length];area+=a[0]*b[1]-b[0]*a[1];
      }
      const faces=[];
      for(let i=0;i<ringPts.length;i++){
        const a=ringPts[i],b=ringPts[(i+1)%ringPts.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
        if(len<.1)continue;
        const sign=area>0?1:-1,nx=sign*dz/len,nz=-sign*dx/len,angle=Math.atan2(nx,nz);
        const at=(d,y,out=0)=>[a[0]+dx*d/len+nx*out,y,a[1]+dz*d/len+nz*out];
        faces.push({i,len,nx,nz,angle,at});
        if(detail&&len>1.3){
          const [x,,z]=at(len/2,0,.065),ground=tileHeight(x,z);
          // A stone plinth and projecting cornice catch light along the street.
          put('box','stone',x,ground+.22,z,angle,len+.05,.42,.18,0xb6a48b);
          put('box','stone',x,h0+h-.48,z,angle,len+.13,.23,.30,0xd1bb9c);
          if(h>6.5)put('box','stone',x,h0+h-.82,z,angle,len+.06,.10,.20,0xbda78d);
          const historic=!!f.tags?.historic||['basilica','chapel'].includes(style)||
            (style!=='restaurant'&&Math.sin(f.box[0]*2.13+f.box[1]*.83)>.88);
          if(historic&&len>5&&h>4){
            for(let k=0;k<Math.min(10,Math.floor(h/.62));k++){
              const y=h0+.40+k*.62;if(y>h0+h-.7)break;
              for(const d of [k%2?.27:.42,len-(k%2?.27:.42)]){
                const [xx,,zz]=at(d,0,.07);
                put('box','stone',xx,y,zz,angle,k%2?.54:.84,.36,.15,0xc8b497);
              }
            }
          }
        }
      }
      if(style==='restaurant'){
        const face=faces.find(v=>v.i===front);if(!face)return;
        const {len,angle,at}=face;
        function chalet(shape,mat,d,y,out,w,height,depth,color,pitch=0){
          const [x,yy,z]=at(d,y,out);put(shape,mat,x,yy,z,angle,w,height,depth,
            mat==='wood'||mat==='dark'?0xffffff:color,0,pitch);
        }
        // The ground floor opens onto the adjoining terrace. The smaller
        // upper room sits behind it, as shown in the 2018 reference photo.
        const bays=Math.max(2,Math.floor(len/2.5)),bay=len/bays;
        for(let i=0;i<bays;i++){
          const d=(i+.5)*bay;
          chalet('box','wood',d,h0+1.48,.08,bay-.12,2.55,.16,0x765d46);
          chalet('box','dark',d,h0+1.48,.18,bay-.30,2.36,.08,0x3d5354);
          chalet('box','wood',d,h0+1.48,.24,.055,2.36,.06,0x765d46);
        }
        const width=Math.min(9,len*.52),center=len*.36,depth=4.5;
        const base=h0+3.10,upper=2.85,frontOut=-.48;
        chalet('slopingWall','stone',center,base,frontOut-depth/2,width,upper,depth,0x999b90);
        const [rx,ry,rz]=at(center,base+upper*.90+.10,frontOut-depth/2);
        put('box','stone',rx,ry,rz,angle,width+.45,.16,depth+.46,0x63675d,
          (area<0?1:-1)*Math.atan2(upper*.30,width));
        for(let i=0;i<3;i++){
          const d=center+(i-1)*width*.24;
          chalet('box','wood',d,base+.92,frontOut+.08,width*.21,1.42,.15,0x765d46);
          chalet('box','dark',d,base+.92,frontOut+.17,width*.19,1.25,.08,0x3d5354);
        }
        if(signMaterial){
          const [x,y,z]=at(center,base+2.02,frontOut+.19);
          const sign=new T.Mesh(signPlane,signMaterial('LA TERRASSE · CHALET REYNARD'));
          sign.userData.sharedGeometry=true;sign.position.set(x,y,z);
          sign.rotation.y=angle;sign.scale.set(width*.75,.40,1);group.add(sign);
        }
        // The adjoining mapped outline contains the open terrace and canopy.
        return;
      }
      if(detail&&!['basilica','chapel'].includes(style)){
        const face=faces.find(v=>v.i===front);
        if(face&&face.len>4){
          const {len,angle,at}=face,center=len/2;
          function frame(d,y,w,h,depth,color){
            const [x,yy,z]=at(d,y,.13);put('box','stone',x,yy,z,angle,w,h,depth,color);
          }
          frame(center-.59,h0+1.01,.12,2.4,.22,0xc7b194);
          frame(center+.59,h0+1.01,.12,2.4,.22,0xc7b194);
          frame(center,h0+2.20,1.42,.19,.28,0xd3bea1);
        }
      }
      if(!style||!['basilica','chapel'].includes(style))return;
      const face=faces.find(v=>v.i===front)??faces[0];if(!face)return;
      const {len,angle,at}=face,stone=style==='basilica'?0xd6c4a4:0xc9bca1;
      const center=len/2,base=h0-.15;
      function part(shape,mat,d,y,out,sx,sy,sz,color=0xffffff,roll=0){
        const [x,yy,z]=at(d,y,out);put(shape,mat,x,yy,z,angle,sx,sy,sz,color,roll);
      }
      // Arched portals and a circular opening follow the named building's front.
      const doorScale=style==='basilica'?1.5:1.0,doorY=base+doorScale;
      part('archPanel','wood',center,doorY,.10,doorScale,doorScale,1);
      part('archFrame','stone',center,doorY,.13,doorScale,doorScale,1,stone);
      part('box','iron',center,doorY-.22,.21,.045,doorScale*1.45,.045);
      if(style==='chapel'){
        part('ring','stone',center,base+3.45,.14,.68,.68,.68,stone);
        part('circle','dark',center,base+3.45,.15,.43,.43,1);
        part('box','iron',center,h0+h+1.05,.05,.11,1.05,.12);
        part('box','iron',center,h0+h+1.24,.05,.64,.11,.12);
        return;
      }
      // Saint-Pierre has a two-storey, pilastered front and a wrought-iron
      // campanile. These pieces are fitted within the mapped church footprint.
      const spread=Math.min(len*.40,5.6);
      for(const d of [center-spread,center-spread*.70,center+spread*.70,center+spread]){
        part('box','stone',d,base+h*.48,.18,.38,h*.87,.32,stone);
        part('box','stone',d,base+.43,.25,.58,.60,.44,stone);
        part('box','stone',d,base+h*.87,.25,.64,.35,.45,stone);
      }
      part('box','stone',center,base+h*.53,.22,spread*2.35,.35,.42,stone);
      part('archPanel','dark',center,base+h*.76,.13,.90,.93,1);
      part('archFrame','stone',center,base+h*.76,.16,.90,.93,1,stone);
      part('triangle','stone',center,base+h-.08,.10,spread*2.25,2.5,1,stone);
      for(const d of [center-spread*1.04,center+spread*1.04])
        part('scroll','stone',d,base+h*.62,.18,1.35,1.35,.8,stone);
      // A small square belfry and open iron campanile, kept on the footprint.
      const td=clampLocal(center+spread*.72,1.4,len-1.4),ty=h0+h;
      part('box','stone',td,ty+1.25,-1.05,2.55,3.8,2.55,stone);
      part('box','stone',td,ty+3.20,-1.05,2.95,.28,2.95,stone);
      part('archPanel','dark',td,ty+1.65,.25,1.15,.85,1);
      for(const d of [td-.60,td+.60])for(const out of [-1.65,-.45])
        part('box','iron',d,ty+4.12,out,.09,1.55,.09);
      part('box','iron',td,ty+4.82,-1.05,1.42,.12,1.42);
      part('cylinder','iron',td,ty+4.20,-1.05,.40,.48,.40);
      part('box','iron',td,ty+5.25,-1.05,.09,.85,.09);
      part('box','iron',td,ty+5.42,-1.05,.52,.09,.09);
    }
    function finish(){
      const obj=new T.Object3D();
      for(const [key,items] of batches){
        const [shape,mat]=key.split('|'),mesh=new T.InstancedMesh(shapes[shape],materials[mat],items.length);
        mesh.userData.sharedGeometry=true;mesh.castShadow=true;mesh.receiveShadow=true;
        items.forEach((v,i)=>{
          obj.position.set(v.x,v.y,v.z);obj.rotation.set(v.pitch,v.angle,v.roll,'YXZ');obj.scale.set(v.sx,v.sy,v.sz);
          obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);mesh.setColorAt(i,new T.Color(v.color));
        });
        group.add(mesh);
      }
    }
    return {add,finish};
  };
}
function clampLocal(x,a,b){return Math.max(a,Math.min(b,x));}
