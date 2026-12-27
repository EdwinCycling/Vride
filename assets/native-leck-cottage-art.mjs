// Authored regional Cotswold limestone / slate details on the existing mapped
// footprints. No claim that the source packet surveyed facade materials.
const randFor=p=>{let s=(Math.imul(Math.round(p.x*11),73856093)^Math.imul(Math.round(p.z*11),19349663))>>>0;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function leckCottageRecipe(p){
 const detail=(p.roadDistance??0)<=30?'near':(p.roadDistance??0)<=55?'middle':'far';
 const r=randFor(p),small=p.roof&&p.w<21&&p.d<23&&p.h>=2.7,coarse=p.w>26||p.d>26||p.h<2.8;
 const palette=small?Math.floor(r()*4):Math.floor(r()*3),urban=(p.settlementDensity??0)>=3,brick=urban&&palette!==2,frames=palette===3?'sage':palette===1?'warmwhite':'cream';
 const facade=[],sides=[{axis:'z',sign:-1,width:p.w},{axis:'z',sign:1,width:p.w},{axis:'x',sign:-1,width:p.d},{axis:'x',sign:1,width:p.d}];
 const front=sides[Math.floor(r()*2)],floors=clamp(Math.floor(p.h/2.65),1,2),entryLevels=p.entryGround??[],entryY=entryLevels[front.sign===-1?0:1],entrySide=small&&Number.isFinite(entryY)&&p.hi-entryY>=-.2&&p.hi-entryY<=.35?front:null;
 for(const side of sides){if(side.width<3.2)continue;
  const bays=clamp(Math.floor(side.width/(detail==='far'?5.4:coarse?4.8:3.1)),1,coarse?4:3),bay=side.width/(bays+1);
  for(let f=0;f<floors;f++)for(let n=0;n<bays;n++){
   const u=(n+1)*bay-side.width/2,width=clamp(bay*.44,.65,1.15),height=clamp(p.h/floors*.4,.65,1.20),y=.75+f*(p.h/floors),door=(side===entrySide&&f===0&&n===Math.floor(bays/2));
   if(door){facade.push({...side,u:0,y:entryY-p.hi,width:clamp(bay*.5,.82,1.12),height:Math.min(2.22,p.h-.18),kind:'door'});continue;}
   if(y+height+.14>p.h)continue;
   if(!small&&f===0&&r()<.12)continue;
   facade.push({...side,u,y,width,height,kind:'window'});
  }
 }
 return {small,coarse,detail,palette,brick,frames,facade,chimneys:small?(r()<.42?2:1):p.roof&&p.w<24&&p.d<24?1:0,roofTone:.25+r()*.13};
}
const COLOURS=[[1.03,.96,.80],[.93,.89,.79],[.96,.97,.91],[1.10,.99,.84]],FRAME={sage:0x9ca99a,warmwhite:0xd9d3c7,cream:0xc9bea5};
function surfaceMap(THREE,canvas2d,kind){const [c,g]=canvas2d(256,256),r=randFor({x:kind==='wall'?28:9,z:17});
 g.fillStyle=kind==='wall'?'#9e9279':kind==='brick'?'#b3a68e':'#444b4c';g.fillRect(0,0,256,256);
 const row=kind==='wall'?24:kind==='brick'?8:16,col=kind==='wall'?43:kind==='brick'?23:32;
 for(let y=-row;y<256+row;y+=row)for(let x=-col+((y/row)%2)*col*.5;x<256;x+=col){const l=(kind==='wall'?171:kind==='brick'?105:70)+r()*(kind==='wall'?33:kind==='brick'?24:20),a=x+1,b=y+1,w=col-2,h=row-2;g.fillStyle=kind==='wall'?`rgb(${l+14},${l+7},${l-10})`:kind==='brick'?`rgb(${l+35},${l-3},${l-25})`:`rgb(${l-3},${l+1},${l+3})`;g.fillRect(a,b,w,h);for(let n=0;n<16;n++){const q=l-12+r()*24;g.fillStyle=kind==='wall'?`rgb(${q+14},${q+7},${q-10})`:kind==='brick'?`rgb(${q+35},${q-3},${q-25})`:`rgb(${q-3},${q+1},${q+3})`;g.fillRect(a+r()*(w-1),b+r()*(h-1),1+r()*3,1+r()*2);}g.fillStyle=kind==='wall'?'#bfb39d':kind==='brick'?'#af9f8b':'#777a78';g.fillRect(a,b,w,.8);}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t;
}
// Mapped unit geometry is instanced, but UVs must retain metre-scale courses
// on each facade instead of stretching the same brick sheet across every box.
function physicalUv(mat,kind){mat.onBeforeCompile=s=>{const code=kind==='wall'?'vec2 leekScale=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz)); if(abs(normal.x)>.5)leekScale.x=length(instanceMatrix[2].xyz); if(abs(normal.y)>.5)leekScale.y=length(instanceMatrix[2].xyz);':'vec2 leekScale=vec2(length(instanceMatrix[2].xyz),length(instanceMatrix[0].xyz));';s.vertexShader=s.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>\n#if defined(USE_INSTANCING) && defined(USE_MAP)\n${code}\nvMapUv=uv*leekScale/${kind==='wall'?'2.35':'2.10'};\n#endif`);};mat.customProgramCacheKey=()=>`leck-physical-${kind}-1`;return mat;}
const roofVertices=[[-.5,0,-.5],[-.5,0,.5],[0,1,.5],[-.5,0,-.5],[0,1,.5],[0,1,-.5],[.5,0,-.5],[0,1,-.5],[0,1,.5],[.5,0,-.5],[0,1,.5],[.5,0,.5]];
const gableVertices=[[-.5,0,-.5],[0,1,-.5],[.5,0,-.5],[-.5,0,.5],[.5,0,.5],[0,1,.5]];
function meshGeometry(THREE,vertices,kind){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices.flat(),3));g.setAttribute('uv',new THREE.Float32BufferAttribute(vertices.flatMap(([x,y,z])=>kind==='gable'?[x+.5,y]:[z+.5,y]),2));g.computeVertexNormals();return g;}
export function mountLeckCottages(THREE,root,buildings,canvas2d){const box=new THREE.BoxGeometry(1,1,1).translate(0,.5,0),roofGeo=meshGeometry(THREE,roofVertices,'roof'),gableGeo=meshGeometry(THREE,gableVertices,'gable'),wallMap=surfaceMap(THREE,canvas2d,'wall'),brickMap=surfaceMap(THREE,canvas2d,'brick'),slate=surfaceMap(THREE,canvas2d,'roof');
 const wallMat=physicalUv(new THREE.MeshStandardMaterial({map:wallMap,roughness:.96}),'wall'),roofMat=physicalUv(new THREE.MeshStandardMaterial({map:slate,roughness:.92,side:THREE.DoubleSide}),'roof'),gableMat=physicalUv(new THREE.MeshStandardMaterial({map:wallMap,roughness:.96,side:THREE.DoubleSide}),'wall');
 const brickMat=physicalUv(new THREE.MeshStandardMaterial({map:brickMap,roughness:.96,side:THREE.DoubleSide}),'wall');
 const groups={walls:[box,wallMat],brickWalls:[box,brickMat],brickGables:[gableGeo,brickMat],brickChimney:[box,brickMat],roof:[roofGeo,roofMat],gables:[gableGeo,gableMat],flat:[box,roofMat],frame:[box,new THREE.MeshStandardMaterial({roughness:.86})],glass:[box,new THREE.MeshStandardMaterial({color:0x22343a,roughness:.37})],trim:[box,new THREE.MeshStandardMaterial({roughness:.92})],door:[box,new THREE.MeshStandardMaterial({roughness:.84})],mullion:[box,new THREE.MeshStandardMaterial({roughness:.86})],chimney:[box,wallMat]};
 const entries=Object.fromEntries(Object.keys(groups).map(k=>[k,[]])),add=(k,p,x,y,z,w,h,d,color)=>{entries[k].push({x:p.x+x*Math.cos(p.a)-z*Math.sin(p.a),y,z:p.z+x*Math.sin(p.a)+z*Math.cos(p.a),w,h,d,a:p.a,color});};
 const stats={recipes:{},materials:{stone:0,brick:0},detail:{},windows:0,doors:0,sourceFootprints:buildings.length,chimneys:0};
 for(const p of buildings){const neighborCount=buildings.reduce((n,q)=>n+(q!==p&&Math.hypot(p.x-q.x,p.z-q.z)<32?1:0),0),r=leckCottageRecipe({...p,settlementDensity:neighborCount}),wc=COLOURS[r.palette],rh=Math.min(3.2,p.w*.35),top=p.hi+p.h;stats.recipes[r.palette]=(stats.recipes[r.palette]||0)+1;stats.materials[r.brick?'brick':'stone']++;stats.detail[r.detail]=(stats.detail[r.detail]||0)+1;
  add(r.brick?'brickWalls':'walls',p,0,p.lo-.25,0,p.w,p.h+p.hi-p.lo+.25,p.d,wc);
  if(p.roof){add('roof',p,0,top,0,p.w+.35,rh,p.d+.35,[r.roofTone*2.35,r.roofTone*2.45,r.roofTone*2.5]);add(r.brick?'brickGables':'gables',p,0,top,0,p.w,rh,p.d,wc);}else add('flat',p,0,top,0,p.w+.30,.24,p.d+.3,[.9,.9,.9]);
  const entry=(kind,s,u,y,w,h,depth,offset,color)=>{const axis=s.axis,side=s.sign;if(axis==='z')add(kind,p,u,p.hi+y,side*(p.d/2+offset),w,h,depth,color);else add(kind,p,side*(p.w/2+offset),p.hi+y,u,depth,h,w,color);};
  for(const s of r.facade){const {u,y,width:w,height:h}=s;if(s.kind==='door'){entry('frame',s,u,y,w+.16,h+.11,.12,.02,FRAME[r.frames]);entry('door',s,u,y+.035,w*.85,h*.96,.10,.10,r.frames==='sage'?0x58675d:0x57443a);entry('trim',s,u,y+h+.04,w+.24,.13,.16,.08,wc);stats.doors++;continue;}
   entry('frame',s,u,y,w+.13,h+.13,.11,.02,FRAME[r.frames]);entry('glass',s,u,y+.06,w,h,.10,.10,null);if(r.detail!=='far'){entry('trim',s,u,y-.07,w+.22,.12,.17,.10,wc);entry('trim',s,u,y+h+.10,w+.22,.12,.14,.08,wc);}if(r.small&&r.detail==='near'){entry('mullion',s,u,y+.06,w*.055,h,.12,.16,FRAME[r.frames]);entry('mullion',s,u,y+h*.54,w,.055,.12,.16,FRAME[r.frames]);}stats.windows++;
  }
  for(let n=0;n<r.chimneys;n++){const z=(n===0?-.30:.30)*p.d;add(r.brick?'brickChimney':'chimney',p,0,top+rh*.67,z,.65,rh*.33+.67,.82,wc);add('trim',p,0,top+rh+.60,z,.79,.10,.95,wc);stats.chimneys++;}
 }
 const mat=new THREE.Matrix4(),ps=new THREE.Vector3(),q=new THREE.Quaternion(),sc=new THREE.Vector3(),axis=new THREE.Vector3(0,1,0),col=new THREE.Color(),meshes=[],detailMeshes=[];
 const mount=(k,geo,material,rows,bounded=false)=>{if(!rows.length)return;const m=new THREE.InstancedMesh(geo,material,rows.length);m.name=`Leck source cottages ${k}`;rows.forEach((v,i)=>{q.setFromAxisAngle(axis,-v.a);mat.compose(ps.set(v.x,v.y,v.z),q,sc.set(v.w,v.h,v.d));m.setMatrixAt(i,mat);if(v.color!==null&&v.color!==undefined){Array.isArray(v.color)?col.setRGB(...v.color):col.setHex(v.color);m.setColorAt(i,col);}});m.computeBoundingSphere();m.castShadow=!bounded;m.receiveShadow=true;m.visible=!bounded;root.add(m);meshes.push(m);if(bounded)detailMeshes.push(m);};
 for(const [k,[geo,material]] of Object.entries(groups)){const rows=entries[k];if(k!=='trim'&&k!=='mullion'){mount(k,geo,material,rows);continue;}const tiles=new Map();for(const v of rows){const key=`${Math.floor(v.x/100)},${Math.floor(v.z/100)}`;if(!tiles.has(key))tiles.set(key,[]);tiles.get(key).push(v);}for(const tile of tiles.values())mount(k,geo,material,tile,true);}
 const update=(x,z,detail=100)=>{for(const m of detailMeshes){const b=m.boundingSphere,d2=(x-b.center.x)**2+(z-b.center.z)**2,r=b.radius+(detail<50?45:detail<80?77:120);m.visible=d2<r*r;}};

 return {meshes,update,detailMeshes,stats:{...stats,roofCount:entries.roof.length,windowCount:stats.windows,chimneyCount:stats.chimneys,drawBatches:meshes.length,detailBatches:detailMeshes.length,baseTriangles:meshes.filter(m=>!detailMeshes.includes(m)).reduce((n,m)=>n+m.count*(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0),triangles:meshes.reduce((n,m)=>n+m.count*(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0)}};
}
