import {COAST_CITY_SOURCE as source} from './simulated-coast-city-source.mjs?v=1';
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;};
// Same reviewed source BuildingParts are available in all six coast routes.
// Lift source-relative building shapes on the existing virtual ground; never
// copy source absolute height, change the road mesh or mount collision objects.
export function planSimulatedCoastCity({id,origin,nearest,ground,clearance,sourceData=source,minimumRoadM=24}){
 const source=sourceData;
 if(!source.routeIds.includes(id)||!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite)||typeof nearest!=='function'||typeof ground!=='function'||typeof clearance!=='function')return null;
 const center=[source.regionOriginRD[0]-origin[0],origin[1]-source.regionOriginRD[1]],near=nearest(...center,450);if(!near)return null;
 const buildings=[];let minRoad=Infinity,maxFoundation=0;
 for(const m of source.models){
  const [a,b,c,e]=m.bboxRD,box={x0:a-origin[0],x1:c-origin[0],z0:origin[1]-e,z1:origin[1]-b},cx=m.originRD[0]-origin[0],cz=origin[1]-m.originRD[1];
  const nx=Math.max(1,Math.ceil((box.x1-box.x0)/1.5)),nz=Math.max(1,Math.ceil((box.z1-box.z0)/1.5));let lo=Infinity,hi=-Infinity,minD=Infinity,valid=true;
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){const x=box.x0+(box.x1-box.x0)*i/nx,z=box.z0+(box.z1-box.z0)*j/nz,h=ground(x,z),d=nearest(x,z,500)?.d??Infinity;lo=Math.min(lo,h);hi=Math.max(hi,h);minD=Math.min(minD,d);if(!Number.isFinite(h)||h<1.3||d<minimumRoadM||!clearance(x,z,2))valid=false;}
  if(!valid||hi-lo>3.5)continue;
  const lift=hi+.025,foundation=[],supports=[];let maxM=0;
  for(const [a,b] of m.foundationEdges){const steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])));let prior=null;for(let i=0;i<=steps;i++){const t=i/steps,x=cx+a[0]+(b[0]-a[0])*t,z=cz+a[2]+(b[2]-a[2])*t,y=lift+a[1]+(b[1]-a[1])*t,h=ground(x,z);if(!Number.isFinite(h)||h>y+.001||h<1.3||!clearance(x,z,2)){valid=false;break;}maxM=Math.max(maxM,y-h);supports.push([x,z,h,y]);const q={x,z,y,b:h-.12};if(prior)foundation.push(prior.x,prior.b,prior.z,q.x,q.b,q.z,prior.x,prior.y,prior.z,q.x,q.b,q.z,q.x,q.y,q.z,prior.x,prior.y,prior.z);prior=q;}if(!valid)break;}
  if(!valid||!foundation.length||maxM>3.65)continue;
  minRoad=Math.min(minRoad,minD);maxFoundation=Math.max(maxFoundation,maxM);buildings.push({id:m.id,box,cx,cz,lift,wall:m.wall,roof:m.roof,roofType:m.roofType,foundation,supports,minRoadM:minD,maxFoundationM:maxM,seed:hash(m.id)});
 }
 if(!buildings.length)return null;
 const excludes=(x,z)=>Math.hypot(x-center[0],z-center[1])<800&&buildings.some(b=>x>=b.box.x0-7&&x<=b.box.x1+7&&z>=b.box.z0-7&&z<=b.box.z1+7);
 return {center,anchorM:near.segmentProgressMeters,buildings,excludes,stats:{sourceModels:source.models.length,mountedBuildings:buildings.length,minRoadM:minRoad,maxFoundationM:maxFoundation,sourceShapes:true,visualOnly:true,absoluteSourceHeight:false,collision:false}};
}
function facadeTexture(THREE,doc,index){if(!doc)return null;const c=doc.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');const colors=[['#a27558','#6d463b','#8b6553'],['#e3dbcc','#bcb7ac','#d4cbb9'],['#a69b83','#786d5a','#bcb49f']][index];x.fillStyle=colors[0];x.fillRect(0,0,256,256);
 for(let r=0;r<17;r++)for(let k=-1;k<7;k++){const a=k*43+(r%2)*21,y=r*15;const n=((r*23+k*31+97)%13+13)%13;x.globalAlpha=.13+n*.012;x.fillStyle=(r+k)%3===0?colors[1]:colors[2];x.fillRect(a+1,y+1,41,13);}
 x.globalAlpha=1;x.fillStyle='#817967';x.fillRect(73,45,110,158);x.fillStyle='#e2d9c8';x.fillRect(77,47,102,150);x.fillStyle='#39454b';x.fillRect(82,53,92,139);const g=x.createLinearGradient(84,58,170,188);g.addColorStop(0,'#a4b7c1');g.addColorStop(.55,'#495f6b');g.addColorStop(1,'#293a43');x.fillStyle=g;x.fillRect(86,57,84,131);x.fillStyle='rgba(236,245,247,.35)';x.beginPath();x.moveTo(88,58);x.lineTo(120,58);x.lineTo(88,120);x.closePath();x.fill();x.fillStyle='#d5ccbb';x.fillRect(126,55,5,134);x.fillRect(85,104,86,4);x.fillStyle='#d6cdbd';x.fillRect(69,197,118,5);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=4;return tex;}
// Representative Dutch coastal facade families, not surveyed individual windows.
function regionalFacadeTexture(THREE,doc,index){
 if(!doc)return null;const c=doc.createElement('canvas');c.width=c.height=320;const ctx=c.getContext('2d'),colors=[['#9b6b57','#744c3c','#dbc5aa'],['#c6ad90','#9a826b','#e2d5bf'],['#ddd7c8','#a69c89','#ece7db'],['#8d7465','#665247','#cfc0a4'],['#bcb8ae','#8f8b80','#e5e0d5'],['#a77a57','#80604a','#d2b798']][index];ctx.fillStyle=colors[0];ctx.fillRect(0,0,320,320);
 if(index!==2&&index!==4){for(let r=0;r<20;r++)for(let k=-1;k<8;k++){const a=k*45+(r%2)*22,y=r*16;ctx.globalAlpha=.13+((r*19+k*17+57)%11+11)%11*.016;ctx.fillStyle=(r+k)%4===0?colors[1]:colors[2];ctx.fillRect(a+1,y+1,43,14);}}else{ctx.globalAlpha=.16;ctx.fillStyle=colors[1];ctx.fillRect(0,0,320,2);ctx.fillRect(0,313,320,7);}
 ctx.globalAlpha=1;const modern=index===2||index===4,bay=index===3?{x:106,w:110,y:45,h:216}:modern?{x:55,w:210,y:54,h:172}:{x:84,w:152,y:42,h:182};const {x,w,y,h}=bay;
 ctx.fillStyle=colors[1];ctx.fillRect(x-9,y-9,w+18,h+18);ctx.fillStyle=colors[2];ctx.fillRect(x-3,y-3,w+6,h+6);const g=ctx.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,'#a1b6c0');g.addColorStop(.42,index===4?'#6c7f87':'#57666a');g.addColorStop(.8,'#3f5055');g.addColorStop(1,'#34414a');ctx.fillStyle=g;ctx.fillRect(x+5,y+5,w-10,h-10);
 ctx.fillStyle='rgba(236,245,248,.27)';ctx.beginPath();ctx.moveTo(x+7,y+5);ctx.lineTo(x+w*.59,y+5);ctx.lineTo(x+7,y+h*.63);ctx.closePath();ctx.fill();ctx.fillStyle=colors[2];ctx.fillRect(x+w/2-2,y+5,4,h-10);if(!modern)ctx.fillRect(x+5,y+h*.46,w-10,4);ctx.fillRect(x-10,y+h+5,w+20,7);
 if(modern){ctx.fillStyle='rgba(25,27,27,.27)';ctx.fillRect(14,202,292,57);ctx.fillStyle=colors[1];ctx.fillRect(9,256,302,9);ctx.fillStyle='#625f58';ctx.fillRect(18,204,284,4);for(let t=22;t<304;t+=30)ctx.fillRect(t,205,2,47);}
 if(index===3){ctx.fillStyle=colors[1];ctx.fillRect(72,35,176,6);ctx.fillRect(72,266,176,5);}const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=4;return tex;
}
export function mountSimulatedCoastCity(THREE,scene,plan,document,{name='Scheveningen shared source skyline',regionalStyle=false}={}){
 const group=new THREE.Group();group.name=name;group.userData={visualOnly:true,collision:false};scene.add(group);const styles=regionalStyle?6:3,textures=Array.from({length:styles},(_,i)=>regionalStyle?regionalFacadeTexture(THREE,document,i):facadeTexture(THREE,document,i));const materials=textures.map((map,i)=>new THREE.MeshStandardMaterial({map,color:map?0xffffff:[0xa27558,0xd4cbb9,0xa69b83,0x806c59,0xd9d3c7,0xb68b71][i],roughness:.9,side:THREE.DoubleSide}));materials.push(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95,side:THREE.DoubleSide}),new THREE.MeshStandardMaterial({color:0x9b9486,roughness:.98,side:THREE.DoubleSide}));const batches=materials.map(()=>({positions:[],uv:[],colors:[]}));
 for(const b of plan.buildings){const dest=batches[b.seed%styles];for(let i=0;i<b.wall.length;i+=9){const [ax,ay,az,bx,by,bz,cx,cy,cz]=b.wall.slice(i,i+9),nx=(by-ay)*(cz-az)-(bz-az)*(cy-ay),nz=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax),len=Math.hypot(nx,nz)||1;for(let j=i;j<i+9;j+=3){const x=b.wall[j],y=b.wall[j+1],z=b.wall[j+2];dest.positions.push(x+b.cx,y+b.lift,z+b.cz);dest.uv.push((x*nz-z*nx)/len/3.2,(y+.15)/3.1);}}
  const roof=batches[styles],col=new THREE.Color(b.roofType==='slanted'?(b.seed%3===0?0x765040:0x6a6b69):0x89857e);for(let i=0;i<b.roof.length;i+=3){roof.positions.push(b.roof[i]+b.cx,b.roof[i+1]+b.lift,b.roof[i+2]+b.cz);roof.colors.push(col.r,col.g,col.b);}for(const n of b.foundation)batches[styles+1].positions.push(n);
 }
 for(let i=0;i<batches.length;i++){const b=batches[i];if(!b.positions.length)continue;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(b.positions,3));if(b.uv.length)g.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));if(b.colors.length)g.setAttribute('color',new THREE.Float32BufferAttribute(b.colors,3));g.computeVertexNormals();const mesh=new THREE.Mesh(g,materials[i]);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);}
 return {group,stats:{...plan.stats,batches:group.children.length},update(x,z){group.visible=Math.hypot(x-plan.center[0],z-plan.center[1])<1200;},dispose(){scene.remove(group);group.traverse(o=>o.geometry?.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t?.dispose());}};
}
