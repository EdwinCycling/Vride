// Architectural details are interpretations. The footprints and measured eaves
// come from the separate OSM/IGN data. Positions here use those footprints.
export const VENTOUX_LANDMARKS = Object.freeze({
  '45024500': {name:'Église Saint-Pierre',style:'basilica'},
  '83907199': {name:'Chapelle Sainte-Croix',style:'chapel'},
  '83906092': {name:'Le Chalet Reynard',style:'restaurant'},
  '1563876173': {name:'Observatoire du Mont-Ventoux',style:'observatory'},
  '308901454': {name:'Radar DGAC du Mont-Ventoux',style:'radome'},
  '69088895': {name:'Église Notre-Dame-de-la-Tour',style:'clock-basilica'},
  '86106700': {name:'Église Saint-Michel',style:'fortified-church'},
});

// Small, static road bikes for the terrace. The wheel, frame and contact
// dimensions follow a road bicycle. Locations are interpreted from the scene.
export function addParkedRoadBikes(T,group,placements){
  if(!placements.length)return;
  const wheel=new T.TorusGeometry(.322,.019,6,30),rim=new T.TorusGeometry(.298,.008,5,30);
  const tube=new T.CylinderGeometry(1,1,1,7),box=new T.BoxGeometry(1,1,1);
  const batches=new Map(),spokes=[],up=new T.Vector3(0,1,0),V=(x,y,z=0)=>new T.Vector3(x,y,z);
  const white=0xffffff,tyre=0x292b2a,metal=0xa8aaa3,dark=0x333632;
  function put(shape,local,color,frame){
    if(!batches.has(shape))batches.set(shape,[]);
    batches.get(shape).push([frame.clone().multiply(local),color]);
  }
  function part(shape,p,scale,color,frame,q=new T.Quaternion()){
    put(shape,new T.Matrix4().compose(p,q,scale),color,frame);
  }
  function rod(a,b,r,color,frame){
    const d=b.clone().sub(a),len=d.length();
    const q=new T.Quaternion().setFromUnitVectors(up,d.normalize());
    part(tube,a.clone().lerp(b,.5),V(r,len,r),color,frame,q);
  }
  for(const [x,y,z,yaw,paint] of placements){
    const q=new T.Quaternion().setFromEuler(new T.Euler(.11,yaw,0,'YXZ'));
    const frame=new T.Matrix4().compose(V(x,y,z),q,V(1,1,1));
    const rear=V(-.56,.342),front=V(.57,.342),crank=V(-.035,.33),
      seat=V(-.23,.83),head=V(.32,.80),low=V(.36,.65);
    for(const hub of [rear,front]){
      part(wheel,hub,V(1,1,1),tyre,frame);part(rim,hub,V(1,1,1),metal,frame);
      rod(hub.clone().add(V(0,0,-.055)),hub.clone().add(V(0,0,.055)),.025,metal,frame);
      for(let j=0;j<20;j++){
        const a=j*Math.PI*2/20;
        const p=hub.clone().add(V(Math.cos(a)*.292,Math.sin(a)*.292,0)).applyMatrix4(frame);
        const h=hub.clone().add(V(0,0,j%2?.025:-.025)).applyMatrix4(frame);
        spokes.push(...p.toArray(),...h.toArray());
      }
    }
    for(const [a,b,r] of [[rear,crank,.015],[rear,seat,.013],[crank,seat,.023],
      [seat,head,.021],[head,low,.024],[low,crank,.026],[low,front,.018]])
      rod(a,b,r,paint,frame);
    rod(seat,V(-.25,.93),.014,metal,frame);
    part(box,V(-.27,.94),V(.24,.045,.095),dark,frame);
    rod(head,V(.30,.91),.015,metal,frame);rod(V(.30,.91),V(.42,.93),.014,dark,frame);
    rod(V(.42,.93,-.21),V(.42,.93,.21),.014,dark,frame);
    for(const side of [-1,1]){
      rod(V(.42,.93,side*.21),V(.49,.85,side*.21),.014,dark,frame);
      rod(crank,V(-.035+side*.11,.33-side*.08,side*.07),.011,metal,frame);
      part(box,V(-.035+side*.11,.33-side*.08,side*.09),V(.08,.025,.06),dark,frame);
    }
  }
  const material=new T.MeshStandardMaterial({color:white,roughness:.72,metalness:.18});
  for(const [geometry,rows] of batches){
    const mesh=new T.InstancedMesh(geometry,material,rows.length);
    rows.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(color));});
    mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(spokes,3));
  group.add(new T.LineSegments(g,new T.LineBasicMaterial({color:metal,transparent:true,opacity:.65})));
}

// Parked vehicles at the Chalet. Shapes share geometry and materials so the
// roadside detail stays inexpensive when the rider passes it.
export function addParkedCars(T,group,placements){
  if(!placements.length)return;
  const bodyShape=new T.Shape();
  bodyShape.moveTo(-2.02,.37);bodyShape.lineTo(-2.07,.72);
  bodyShape.quadraticCurveTo(-1.99,.91,-1.69,.99);
  bodyShape.lineTo(1.63,.98);bodyShape.quadraticCurveTo(2.07,.88,2.06,.68);
  bodyShape.lineTo(2.01,.37);bodyShape.closePath();
  const body=new T.ExtrudeGeometry(bodyShape,{depth:1.67,bevelEnabled:true,
    bevelThickness:.075,bevelSize:.055,bevelSegments:2,steps:1,curveSegments:5});
  body.translate(0,0,-.835);
  const cabShape=new T.Shape();
  cabShape.moveTo(-1.55,.93);cabShape.lineTo(-1.02,1.48);
  cabShape.quadraticCurveTo(-.87,1.62,-.60,1.63);
  cabShape.lineTo(.54,1.63);cabShape.quadraticCurveTo(.76,1.60,.91,1.43);
  cabShape.lineTo(1.39,.95);cabShape.closePath();
  const cab=new T.ExtrudeGeometry(cabShape,{depth:1.42,bevelEnabled:true,
    bevelThickness:.04,bevelSize:.035,bevelSegments:2,curveSegments:5});
  cab.translate(0,0,-.71);
  const glass=[];
  function quad(a,b,c,d){glass.push(...a,...b,...c,...a,...c,...d);}
  for(const z of [-.758,.758]){
    quad([-1.38,1.03,z],[-.94,1.49,z],[-.25,1.53,z],[-.25,1.03,z]);
    quad([-.16,1.03,z],[-.16,1.53,z],[.52,1.53,z],[1.22,1.03,z]);
  }
  // Glass sits outside the bevelled body shell.
  quad([.96,1.49,-.64],[.96,1.49,.64],[1.48,1.02,.76],[1.48,1.02,-.76]);
  quad([-1.61,1.02,-.74],[-1.61,1.02,.74],[-1.10,1.52,.63],[-1.10,1.52,-.63]);
  const windows=new T.BufferGeometry();
  windows.setAttribute('position',new T.Float32BufferAttribute(glass,3));windows.computeVertexNormals();
  const tyre=new T.CylinderGeometry(.31,.31,.18,18),hub=new T.CylinderGeometry(.17,.17,.19,12);
  const arch=new T.CylinderGeometry(.37,.37,.025,20);
  tyre.rotateX(Math.PI/2);hub.rotateX(Math.PI/2);arch.rotateX(Math.PI/2);
  const box=new T.BoxGeometry(1,1,1),batches=new Map(),obj=new T.Object3D();
  const materials={
    paint:new T.MeshStandardMaterial({color:0xffffff,roughness:.37,metalness:.27}),
    glass:new T.MeshStandardMaterial({color:0x344953,roughness:.19,metalness:.28,side:T.DoubleSide}),
    rubber:new T.MeshStandardMaterial({color:0x252624,roughness:1}),
    metal:new T.MeshStandardMaterial({color:0xa0a29b,roughness:.48,metalness:.55}),
    lamp:new T.MeshStandardMaterial({color:0xe6e1ca,roughness:.28}),
    rear:new T.MeshStandardMaterial({color:0x9e3024,roughness:.35})
  };
  function put(shape,mat,frame,x,y,z,sx=1,sy=1,sz=1,color=0xffffff){
    const key=shape.uuid+'|'+mat;
    if(!batches.has(key))batches.set(key,{shape,mat,rows:[]});
    obj.position.set(x,y,z);obj.rotation.set(0,0,0);obj.scale.set(sx,sy,sz);obj.updateMatrix();
    batches.get(key).rows.push([frame.clone().multiply(obj.matrix),color]);
  }
  const contactPlane=new T.PlaneGeometry(4.65,2.12);contactPlane.rotateX(-Math.PI/2);
  const contactPixels=new Uint8Array(32*32*4);
  for(let i=0;i<32*32;i++){
    const u=((i%32)-15.5)/15.5,v=(Math.floor(i/32)-15.5)/15.5;
    const alpha=Math.max(0,1-Math.max(Math.abs(u),Math.abs(v)))**.6;
    contactPixels.set([255,255,255,Math.round(alpha*255)],i*4);
  }
  const contactMap=new T.DataTexture(contactPixels,32,32,T.RGBAFormat);
  contactMap.magFilter=contactMap.minFilter=T.LinearFilter;contactMap.needsUpdate=true;
  const contactMaterial=new T.MeshBasicMaterial({map:contactMap,color:0x24231e,transparent:true,
    opacity:.62,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const contacts=new T.InstancedMesh(contactPlane,contactMaterial,placements.length);
  let contactIndex=0;
  for(const [x,y,z,angle,color,normal] of placements){
    const up=new T.Vector3(0,1,0),q=new T.Quaternion().setFromAxisAngle(up,angle);
    if(normal)q.premultiply(new T.Quaternion().setFromUnitVectors(up,new T.Vector3(...normal).normalize()));
    const frame=new T.Matrix4().compose(new T.Vector3(x,y,z),q,new T.Vector3(1,1,1));
    const contact=frame.clone();contact.setPosition(new T.Vector3(0,.035,0).applyMatrix4(frame));
    contacts.setMatrixAt(contactIndex++,contact);
    put(body,'paint',frame,0,0,0,1,1,1,color);
    put(cab,'paint',frame,0,0,0,1,1,1,color);
    put(windows,'glass',frame,0,0,0);
    for(const xx of [-1.32,1.32])for(const zz of [-.86,.86]){
      put(arch,'rubber',frame,xx,.32,zz*.99);
      put(tyre,'rubber',frame,xx,.32,zz*1.07);put(hub,'metal',frame,xx,.32,zz*1.10);
    }
    for(const side of [-1,1]){
      put(box,'lamp',frame,2.105,.74,side*.56,.065,.17,.39);
      put(box,'rear',frame,-2.135,.76,side*.60,.065,.20,.30);
      put(box,'paint',frame,.80,1.08,side*.85,.23,.12,.19,color);
      for(const xx of [-.75,.42])put(box,'metal',frame,xx,.97,side*.858,.19,.035,.045);
    }
    put(box,'rubber',frame,2.115,.51,0,.06,.12,1.05);
    put(box,'rubber',frame,-2.15,.48,0,.045,.09,1.43);
    put(box,'lamp',frame,2.153,.64,0,.025,.11,.34);
    put(box,'lamp',frame,-2.185,.65,0,.025,.11,.34);
  }
  contacts.userData.sharedGeometry=true;group.add(contacts);
  for(const {shape,mat,rows} of batches.values()){
    const mesh=new T.InstancedMesh(shape,materials[mat],rows.length);
    rows.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);if(mat==='paint')mesh.setColorAt(i,new T.Color(color));});
    mesh.userData.sharedGeometry=true;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
  }
}

export function createFrenchArchitecture(T,{chaletTexture}={}){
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
  const chaletFace=chaletTexture?new T.MeshStandardMaterial({
    map:chaletTexture,color:0xe9e9e9,roughness:.94,side:T.DoubleSide
  }):null;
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
  const pyramid=new T.CylinderGeometry(0,.7071,1,4);
  const shapes={box,cylinder,circle,ring,scroll,triangle,archPanel,archFrame,slopingWall,pyramid};
  return function batch(group){
    const batches=new Map();
    function addRadome(f,tileHeight){
      const ring=f.ring.slice(0,-1),cx=ring.reduce((s,p)=>s+p[0],0)/ring.length,
        cz=ring.reduce((s,p)=>s+p[1],0)/ring.length,base=tileHeight(cx,cz);
      const points=[],uv=[],indices=[];
      let perimeter=0;
      for(let i=0;i<ring.length;i++){
        const a=ring[i],b=ring[(i+1)%ring.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
        const n=points.length/3,lowA=tileHeight(a[0],a[1])-.7,lowB=tileHeight(b[0],b[1])-.7;
        points.push(a[0],lowA,a[1],b[0],lowB,b[1],
          cx+(a[0]-cx)*.49,base+4.0,cz+(a[1]-cz)*.49,
          cx+(b[0]-cx)*.49,base+4.0,cz+(b[1]-cz)*.49);
        uv.push(perimeter/3,0,(perimeter+length)/3,0,perimeter/3,1.5,(perimeter+length)/3,1.5);
        indices.push(n,n+2,n+1,n+1,n+2,n+3);perimeter+=length;
      }
      const shell=new T.BufferGeometry();
      shell.setAttribute('position',new T.Float32BufferAttribute(points,3));
      shell.setAttribute('uv',new T.Float32BufferAttribute(uv,2));shell.setIndex(indices);shell.computeVertexNormals();
      const concrete=new T.Mesh(shell,new T.MeshStandardMaterial({color:0xb6a48c,roughness:.98,side:T.DoubleSide}));
      concrete.castShadow=concrete.receiveShadow=true;group.add(concrete);
      const collar=new T.Mesh(new T.CylinderGeometry(3.55,4.35,.72,20),
        new T.MeshStandardMaterial({color:0xc9d2d3,roughness:.55,metalness:.18}));
      collar.position.set(cx,base+4.25,cz);collar.castShadow=true;group.add(collar);
      const radius=4.05,centerY=base+7.82;
      const dome=new T.Mesh(new T.SphereGeometry(radius,40,28),
        new T.MeshStandardMaterial({color:0xe4e9e7,roughness:.78}));
      dome.position.set(cx,centerY,cz);dome.castShadow=dome.receiveShadow=true;group.add(dome);
      // The visible panel joints follow the dual of an icosahedral grid.
      const ico=new T.IcosahedronGeometry(1,2),v=ico.attributes.position,edges=new Map();
      const key=q=>[q.x,q.y,q.z].map(a=>Math.round(a*10000)).join(',');
      for(let i=0;i<v.count;i+=3){
        const a=new T.Vector3().fromBufferAttribute(v,i),b=new T.Vector3().fromBufferAttribute(v,i+1),
          c=new T.Vector3().fromBufferAttribute(v,i+2),mid=a.clone().add(b).add(c).normalize();
        for(const [p,q] of [[a,b],[b,c],[c,a]]){
          const k=[key(p),key(q)].sort().join('|');
          if(!edges.has(k))edges.set(k,[]);edges.get(k).push(mid);
        }
      }
      const lines=[];
      for(const pair of edges.values())if(pair.length===2){
        let last=pair[0];
        for(let j=1;j<=3;j++){
          const next=pair[0].clone().lerp(pair[1],j/3).normalize();
          for(const q of [last,next])lines.push(cx+q.x*(radius+.012),centerY+q.y*(radius+.012),cz+q.z*(radius+.012));
          last=next;
        }
      }
      ico.dispose();
      const seams=new T.BufferGeometry();seams.setAttribute('position',new T.Float32BufferAttribute(lines,3));
      group.add(new T.LineSegments(seams,new T.LineBasicMaterial({color:0x9ca9aa,transparent:true,opacity:.55})));
      const door=new T.Mesh(new T.BoxGeometry(1.15,1.85,.13),
        new T.MeshStandardMaterial({color:0xd9d8c9,roughness:.92}));
      door.position.set(cx,base+1.05,cz+6.6);door.castShadow=true;group.add(door);
    }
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
        if(chaletFace){
          // The upper wall uses a rectified photograph of this building. It is
          // attached to the sloping 3-D wall, with the roof and sides separate.
          const g=new T.BufferGeometry();
          g.setAttribute('position',new T.Float32BufferAttribute([
            -width/2,0,0,width/2,0,0,-width/2,upper*.75,0,width/2,upper*1.05,0
          ],3));
          g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,0,1,1,1],2));
          g.setIndex([0,1,2,2,1,3]);g.computeVertexNormals();
          const facade=new T.Mesh(g,chaletFace);
          const [x,y,z]=at(center,base,frontOut+.025);
          facade.position.set(x,y,z);facade.rotation.y=angle;
          facade.receiveShadow=true;group.add(facade);
        }else for(let i=0;i<3;i++){
          const d=center+(i-1)*width*.24;
          chalet('box','wood',d,base+.92,frontOut+.08,width*.21,1.42,.15,0x765d46);
          chalet('box','dark',d,base+.92,frontOut+.17,width*.19,1.25,.08,0x3d5354);
        }
        if(signMaterial&&!chaletFace){
          const [x,y,z]=at(center,base+2.02,frontOut+.19);
          const sign=new T.Mesh(signPlane,signMaterial('LA TERRASSE · CHALET REYNARD'));
          sign.userData.sharedGeometry=true;sign.position.set(x,y,z);
          sign.rotation.y=angle;sign.scale.set(width*.75,.40,1);group.add(sign);
        }
        // The adjoining mapped outline contains the open terrace and canopy.
        return;
      }
      if(detail&&!style){
        const face=faces.find(v=>v.i===front);
        if(face&&face.len>3){
          const {len,angle,at}=face,center=len/2;
          function frame(d,y,w,h,depth,color){
            const [x,yy,z]=at(d,y,.13);put('box','stone',x,yy,z,angle,w,h,depth,color);
          }
          frame(center-.59,h0+1.01,.12,2.4,.22,0xc7b194);
          frame(center+.59,h0+1.01,.12,2.4,.22,0xc7b194);
          frame(center,h0+2.20,1.42,.19,.28,0xd3bea1);
          // Raised timber panels and a handle sit on the door leaf.
          for(const y of [.57,1.54]){
            const [x,yy,z]=at(center,h0+y,.145);
            put('box','wood',x,yy,z,angle,.78,.70,.045);
          }
          const [hx,hy,hz]=at(center+.35,h0+1.05,.20);
          put('box','iron',hx,hy,hz,angle,.045,.20,.07);
        }
      }
      if(!style||!['basilica','chapel','clock-basilica','fortified-church'].includes(style))return;
      const face=faces.find(v=>v.i===front)??faces[0];if(!face)return;
      // The nave's side walls also have high arched openings. Their spacing is
      // inferred within the mapped footprint; the main portal remains distinct.
      if(detail){
        for(const side of faces){
          if(side.i===face.i||side.len<7)continue;
          const count=Math.max(1,Math.min(8,Math.floor((side.len-2)/4.8)));
          const width=style==='fortified-church' ? .65 :Math.min(1.15,h*.13);
          const height=style==='fortified-church' ? 1.65 :Math.min(3.1,h*.34);
          for(let j=0;j<count;j++){
            const d=side.len*(j+1)/(count+1),y=h0+h*.59;
            const [x,yy,z]=side.at(d,y,.095);
            put('archPanel','dark',x,yy,z,side.angle,width,height/2,1);
            const [fx,fy,fz]=side.at(d,y,.13);
            put('archFrame','stone',fx,fy,fz,side.angle,width,height/2,1,0xc9bca1);
          }
        }
      }
      const {len,angle,at}=face,stone=style==='basilica'?0xd6c4a4:0xc9bca1;
      const center=len/2,base=h0-.15;
      function part(shape,mat,d,y,out,sx,sy,sz,color=0xffffff,roll=0){
        const [x,yy,z]=at(d,y,out);put(shape,mat,x,yy,z,angle,sx,sy,sz,color,roll);
      }
      if(style==='clock-basilica'||style==='fortified-church'){
        // Sault's clock tower meets the portal. Malaucène has a fortified
        // long wall and a belfry on the north side of the nave.
        const sault=style==='clock-basilica',stone=0xc6b69b;
        const doorD=sault?center:len*.64,doorScale=1.45;
        part('archPanel','wood',doorD,base+doorScale,.10,doorScale,doorScale,1);
        part('archFrame','stone',doorD,base+doorScale,.15,doorScale,doorScale,1,stone);
        if(sault){
          part('ring','stone',center,base+h*.72,.16,1.8,1.8,1.2,stone);
          part('circle','dark',center,base+h*.72,.18,1.5,1.5,1);
        }else{
          for(let d=1.2;d<len-.8;d+=2.1)
            part('box','stone',d,h0+h-.05,.05,.80,.85,.75,stone);
        }
        const td=sault?center:len*.49,tw=sault?4.7:4.4,baseY=h0+h-(sault?1.1:2.4),
          out=-tw*.39,th=sault?6.0:5.7;
        part('box','stone',td,baseY+th/2,out,tw,th,tw,stone);
        part('box','stone',td,baseY+th-.18,out,tw+.35,.26,tw+.35,stone);
        const [tx,ty,tz]=at(td,baseY+th+1.15,out);
        put('pyramid','stone',tx,ty,tz,angle+Math.PI/4,tw+0.25,2.4,tw+0.25,0x9b9180);
        const [bx,,bz]=at(td,0,out);
        for(let side=0;side<4;side++){
          const a=angle+side*Math.PI/2,nx=Math.sin(a),nz=Math.cos(a),ux=Math.cos(a),uz=-Math.sin(a);
          for(const d of [-.90,.90]){
            const x=bx+nx*(tw/2+.03)+ux*d,z=bz+nz*(tw/2+.03)+uz*d,y=baseY+th*.58;
            put('archPanel','dark',x,y,z,a,.84,1.30,1);
            put('archFrame','stone',x+nx*.03,y,z+nz*.03,a,.84,1.30,1,stone);
          }
        }
        if(sault){
          const y=baseY+th+.32;
          part('circle','stone',td,y,.035,1.18,1.18,1,0xe6e1d3);
          part('box','iron',td,y+.10,.065,.045,.30,.035);
          part('box','iron',td+.10,y,.065,.25,.045,.035);
        }
        if(detail&&!sault)for(let d=2;d<len-1;d+=4.5){
          part('box','stone',d,base+h*.43,.24,.68,h*.80,.60,stone);
          part('box','stone',d,base+h*.83,.24,.82,.22,.71,stone);
        }
        return;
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
    return {add,addRadome,finish};
  };
}
function clampLocal(x,a,b){return Math.max(a,Math.min(b,x));}
