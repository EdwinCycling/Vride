import {SIMULATED_SELLA_VALLEY_SOURCE as source} from './simulated-sella-valley-source.mjs?v=1';
import {planSellaBuilding,planSellaPlant} from './simulated-sella-valley-fit.mjs?v=1';
import {makeSimulatedSellaPine} from './simulated-sella-conifer.mjs?v=1';
export {makeSimulatedSellaPine};
const finite=Number.isFinite;
const inBounds=(x,z,b,pad=0)=>x>=b.minX-pad&&x<=b.maxX+pad&&z>=b.minZ-pad&&z<=b.maxZ+pad;
const EXCLUSION_CELL_M=32;
function exclusionIndex(buildings,plants){const cells=new Map(),cell=EXCLUSION_CELL_M,key=(i,j)=>i+':'+j;const add=(x0,z0,x1,z1,row)=>{for(let i=Math.floor(x0/cell);i<=Math.floor(x1/cell);i++)for(let j=Math.floor(z0/cell);j<=Math.floor(z1/cell);j++){const k=key(i,j);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(row);}};for(const b of buildings){const q=b.bounds;add(q.minX-6,q.minZ-6,q.maxX+6,q.maxZ+6,{b:q});}for(const p of plants){const r=p.radius+2;add(p.x-r,p.z-r,p.x+r,p.z+r,{p,r2:r*r});}return (x,z)=>(cells.get(key(Math.floor(x/cell),Math.floor(z/cell)))??[]).some(row=>row.b?inBounds(x,z,row.b,6):(x-row.p.x)**2+(z-row.p.z)**2<row.r2);}
// Only the existing simulated Sella frame is accepted. Exact source horizontal
// position is retained; no private QA, held geometry or physical road enabled.
export function planSimulatedSellaValley({origin,nearest,ground,clearance,detail=75}){
 if(source.sourceHeld!==true||source.roadPhysicsEnabled!==false||source.authoritativeHeights!==false)return null;
 if(!Array.isArray(origin)||origin.length!==2||!origin.every(finite)||Math.hypot(origin[0]-716527.4756763623,origin[1]-5155429.7860590685)>.02||typeof nearest!=='function'||typeof ground!=='function'||typeof clearance!=='function')return null;
 const input={sourceOrigin:source.sourceOrigin,origin,nearest,ground,clearance},buildings=[],plants=[];
 for(const row of source.buildings){const plan=planSellaBuilding(row,input);if(plan)buildings.push(plan);}
 for(const row of source.plants){const p=planSellaPlant(row,input);if(p&&!buildings.some(b=>inBounds(p.x,p.z,b.bounds,p.radius+3)))plants.push(p);}
 const zones=Object.fromEntries(Object.keys(source.anchors).map(k=>[k,{buildings:buildings.filter(v=>v.zone===k).length,plants:plants.filter(v=>v.zone===k).length}]));
 return {buildings,plants,zones,detail,excludes:exclusionIndex(buildings,plants),stats:{exclusionIndexCellM:EXCLUSION_CELL_M,visualOnly:true,sourceRoadSupport:false,sourceHeld:true,sourceBuildingGroups:source.buildings.length,mountedBuildings:buildings.length,sourcePlants:source.plants.length,mountedPlants:plants.length,zones}};
}
// Representative architectural material variation; the source footprint and
// actual mesh stay unchanged. Align horizontal UV by building and floor UV by
// its actual mounted wall base rather than the absolute Alpine altitude.
const facadePalettes=[['#d5d0bd','#bdb6a4','#66715b','#6c5948'],['#c9b99b','#b6a48a','#62503d','#55483c'],['#ddd9ce','#c2beb0','#6c786d','#756651'],['#cfbca9','#bfa897','#785948','#665745']];
const roofPalettes=[['#665d53','#82786b'],['#53585a','#787b79'],['#72594a','#927565']];
function texture(THREE,doc,kind,variant=0){
 if(!doc)return null;const c=doc.createElement('canvas');c.width=256;c.height=256;const ctx=c.getContext('2d');let seed=4738+variant*379;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const palette=facadePalettes[variant%facadePalettes.length],roof=roofPalettes[variant%roofPalettes.length];
 if(kind==='plaster'||kind==='wood'){
  const base=kind==='wood'?'#8a7258':palette[0],tone=kind==='wood'?'#78644e':palette[1],grad=ctx.createLinearGradient(0,0,0,256);grad.addColorStop(0,base);grad.addColorStop(.85,base);grad.addColorStop(1,tone);ctx.fillStyle=grad;ctx.fillRect(0,0,256,256);
  if(kind==='wood'){for(let x=0;x<256;x+=12){ctx.fillStyle='rgba(53,39,28,.16)';ctx.fillRect(x,0,1.4,256);ctx.fillStyle='rgba(228,211,173,.075)';ctx.fillRect(x+2,0,1,256);}}
  const windows=kind==='wood'?[94]:[35+(variant%2)*5,162-(variant%2)*5];for(const x of windows){const y=65+(variant%2)*6,w=47,h=105;ctx.fillStyle='rgba(65,49,33,.21)';ctx.fillRect(x-5,y-7,w+12,h+15);ctx.fillStyle=palette[3];ctx.fillRect(x,y,w,h);ctx.fillStyle='#b9ac92';ctx.fillRect(x+3,y+3,w-6,h-6);const glass=ctx.createLinearGradient(x,y,x+w,y+h);glass.addColorStop(0,'#677f82');glass.addColorStop(.25,'#4b656a');glass.addColorStop(1,'#263b42');ctx.fillStyle=glass;ctx.fillRect(x+7,y+7,w-14,h-14);ctx.fillStyle='rgba(188,204,194,.35)';ctx.fillRect(x+10,y+10,w-20,21);ctx.fillStyle='#d5ccba';ctx.fillRect(x+w/2-2,y+5,4,h-10);ctx.fillRect(x+5,y+46,w-10,3);ctx.fillStyle='#6b6251';ctx.fillRect(x-4,y+h+1,w+8,5);ctx.fillStyle='rgba(54,48,42,.22)';ctx.fillRect(x-5,y+h+7,w+10,3);
   if(kind==='plaster'&&variant!==2){ctx.fillStyle=palette[2];ctx.fillRect(x-14,y+3,12,h-6);ctx.fillRect(x+w+2,y+3,12,h-6);ctx.fillStyle='rgba(37,34,27,.24)';for(let j=y+10;j<y+h-6;j+=7){ctx.fillRect(x-13,j,10,1.5);ctx.fillRect(x+w+3,j,10,1.5);}}
   if(kind==='plaster'&&variant===1){ctx.fillStyle='#86694e';ctx.fillRect(x-9,y+h+16,w+18,11);ctx.fillStyle='#65533f';ctx.fillRect(x-9,y+h+15,w+18,2);ctx.fillStyle='#67704c';for(let j=x-6;j<x+w+5;j+=9){ctx.beginPath();ctx.ellipse(j,y+h+13,5,4,0,0,Math.PI*2);ctx.fill();}}}
 }else if(kind==='roof'){
  ctx.fillStyle=roof[0];ctx.fillRect(0,0,256,256);for(let y=0;y<256;y+=18)for(let x=-(Math.floor(y/18)%2)*19;x<256;x+=38){ctx.fillStyle=roof[1];ctx.globalAlpha=.13+.22*rand();ctx.fillRect(x+1,y+1,36,15);ctx.fillStyle='#342c29';ctx.globalAlpha=.16;ctx.fillRect(x,y+17,38,1);}ctx.globalAlpha=1;
 }else{
  // Irregular shaded masonry/terrain wall, not a featureless tall pedestal.
  ctx.fillStyle='#888176';ctx.fillRect(0,0,256,256);const masonry=['#8c897e','#9a9488','#79796f','#a6a195','#817f74','#989186'];let y=0;while(y<256){const h=22+rand()*12;let x=-10-rand()*14;while(x<256){const w=24+rand()*36;ctx.fillStyle=masonry[Math.floor(rand()*masonry.length)];ctx.beginPath();ctx.moveTo(x+2,y+3);ctx.lineTo(x+w-4,y+2+rand()*3);ctx.lineTo(x+w-1,y+h-5);ctx.lineTo(x+2,y+h-2);ctx.closePath();ctx.fill();ctx.strokeStyle='rgba(70,67,61,.19)';ctx.stroke();x+=w;}y+=h;}
 }
 for(let i=0;i<1800;i++){ctx.fillStyle=rand()<.5?'rgba(0,0,0,.026)':'rgba(255,255,255,.045)';ctx.fillRect(rand()*256,rand()*256,1+rand()*2,1+rand()*2);}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t;
}
function triangleGeometry(THREE,positions,kind,baseY,bounds){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();const p=g.attributes.position,n=g.attributes.normal,uv=new Float32Array(p.count*2),roof=kind==='roof',stone=kind==='foundation';for(let i=0;i<p.count;i+=3){const useZ=!roof&&Math.abs(n.getX(i))>Math.abs(n.getZ(i));for(let j=i;j<i+3;j++){uv[j*2]=(useZ?p.getZ(j)-bounds.minZ:p.getX(j)-bounds.minX)/(roof?3:stone?2.1:5);uv[j*2+1]=(roof?p.getZ(j)-bounds.minZ:p.getY(j)-baseY)/(roof?3:stone?1.7:3.3);}}g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.computeBoundingSphere();return g;}
// Caller supplies the ride's existing near-tree layer. One pooled volumetric
// model per active tree replaces its far foliage/trunk; no new renderer.
export function mountSimulatedSellaValley(THREE,scene,plan,{document=null,nearTreeLOD=null}={}){
 if(!plan)return null;
 const group=new THREE.Group();group.name='Sellaronda source-aligned village and alpine forest context';group.userData={visualOnly:true,collision:false};scene.add(group);
 const owner=group,geos=new Set(),mats=new Set(),texs=new Set(),chunks=new Map();const keepG=g=>(geos.add(g),g),keepM=m=>(mats.add(m),m),chunkAt=(x,z)=>{const a=Math.floor(x/220),b=Math.floor(z/220),key=`${a}:${b}`;if(!chunks.has(key)){const g=new THREE.Group();group.add(g);chunks.set(key,{g,x:(a+.5)*220,z:(b+.5)*220,plants:[]});}return chunks.get(key);};
 const material=(kind,color,variant=0)=>{const map=texture(THREE,document,kind,variant);if(map)texs.add(map);return keepM(new THREE.MeshStandardMaterial({map,color:map?0xffffff:color,roughness:.96,side:THREE.DoubleSide}));};
 const walls={residential:facadePalettes.map((_,i)=>material('plaster',[0xd5d0bd,0xc9b99b,0xddd9ce,0xcfbca9][i],i)),commerceAndServices:[material('plaster',0xd1c4b1,1)],industrial:[material('stone',0x96948b)],agriculture:[material('wood',0x877057)]},roofs=roofPalettes.map((_,i)=>material('roof',[0x665d53,0x53585a,0x72594a][i],i)),foundation=material('stone',0x81796a);const usedWalls=new Set(),usedRoofs=new Set();
 for(const b of plan.buildings){const {g}=chunkAt(...b.center),n=parseInt(b.id.slice(3,10),16),options=walls[b.use]??walls.residential,wall=options[n%options.length],roof=roofs[(n>>>3)%roofs.length];usedWalls.add(wall);usedRoofs.add(roof);let baseY=Infinity;for(let i=1;i<b.wall.length;i+=3)baseY=Math.min(baseY,b.wall[i]);for(const [kind,positions,mat] of [['wall',b.wall,wall],['roof',b.roof,roof],['foundation',b.foundation,foundation]]){const m=new THREE.Mesh(keepG(triangleGeometry(THREE,positions,kind,baseY,b.bounds)),mat);m.name=`${b.id} ${b.zone} ${kind}`;m.castShadow=kind!=='foundation'&&plan.detail>=55;m.receiveShadow=true;g.add(m);}}
 for(const p of plan.plants)chunkAt(p.x,p.z).plants.push(p);
 const pine=keepG(makeSimulatedSellaPine(THREE,plan.detail,{includeTrunk:false})),stem=keepG(new THREE.CylinderGeometry(.065,.19,11,7).translate(0,5.3,0)),dwarf=keepG(new THREE.IcosahedronGeometry(1,1).translate(0,.42,0)),rock=keepG(new THREE.DodecahedronGeometry(1,0).translate(0,.4,0));
 const needles=keepM(new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:1})),bark=keepM(new THREE.MeshStandardMaterial({color:0x71614c,roughness:1})),scrub=keepM(new THREE.MeshStandardMaterial({color:0x617349,roughness:1})),scree=keepM(new THREE.MeshStandardMaterial({color:0xbcb8af,roughness:1}));const obj=new THREE.Object3D(),color=new THREE.Color();let lodRegistered=0;
 function inst(g,geometry,mat,items,name,scaleFor){if(!items.length)return null;const m=new THREE.InstancedMesh(geometry,mat,items.length);m.name=name;for(let i=0;i<items.length;i++){const p=items[i];obj.position.set(p.x,p.y-.04,p.z);obj.rotation.set(0,p.rotation,0);obj.scale.set(...scaleFor(p));obj.updateMatrix();m.setMatrixAt(i,obj.matrix);const shade=.87+(i*17%19)/100;color.setRGB(shade,shade,shade);m.setColorAt(i,color);}m.castShadow=plan.detail>=65;m.receiveShadow=true;m.computeBoundingSphere();g.add(m);return m;}
 for(const {g,plants:rows} of chunks.values()){const trees=rows.filter(p=>p.kind==='conifer'||p.kind==='tree-line'),shrub=rows.filter(p=>p.kind==='dwarf-pine'),stones=rows.filter(p=>p.kind==='rock'||p.kind==='scree'),treeScale=p=>[p.h/10.8,p.h/10.8,p.h/10.8],fol=inst(g,pine,needles,trees,'Source-class Sella conifer foliage',treeScale),trunk=inst(g,stem,bark,trees,'Source-class Sella conifer trunks',treeScale);if(fol&&trunk&&nearTreeLOD?.addEntry){for(let i=0;i<trees.length;i++){const p=trees[i],q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),p.rotation);if(nearTreeLOD.addEntry({mesh:fol,trunk,index:i,worldPosition:[p.x,p.y-.04,p.z],width:p.h*.58,height:p.h,rotation:q,biome:'alpine',region:'sellaronda',sourceKind:'exact-pine',owner}))lodRegistered++;}}
  inst(g,dwarf,scrub,shrub,'Source-class dwarf pine',p=>[p.h*.9,p.h*.63,p.h*.83]);inst(g,rock,scree,stones,'Source-class Dolomite scree',p=>[p.h*.75,p.h*.63,p.h*.65]);}
 let lastX=Infinity,lastZ=Infinity;const radius=plan.detail>=65?1100:800;
 function update(x,z){if(Math.hypot(x-lastX,z-lastZ)<60)return;lastX=x;lastZ=z;for(const c of chunks.values())c.g.visible=Math.hypot(x-c.x,z-c.z)<radius+156;}
 return {group,update,stats:{...plan.stats,lodRegistered,renderChunks:chunks.size,representativeFacades:!!document,facadeVariants:usedWalls.size,roofVariants:usedRoofs.size,sourceConiferTriangles:pine.attributes.position.count/3},dispose(){nearTreeLOD?.removeOwner?.(owner);scene.remove(group);group.traverse(o=>{if(o.isInstancedMesh)o.dispose?.();});for(const g of geos)g.dispose();for(const m of mats)m.dispose();for(const t of texs)t.dispose();}};
}
