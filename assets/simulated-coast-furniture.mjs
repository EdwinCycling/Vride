import {COAST_EXTRA_FURNITURE_POINTS as extraPoints} from './simulated-coast-extra-furniture-source.mjs';
import {COAST_FURNITURE_META as source,COAST_FURNITURE_KINDS as kinds,COAST_FURNITURE_POINTS as points} from './simulated-coast-furniture-source.mjs';
const dims={bench:[1.86,.70,.85],rack:[.68,.22,.85],bollard:[.34,.34,.62],lamp:[.40,.40,4.7],meter:[.36,.30,1.31],picnic:[1.85,1.55,.80],shelter:[3.5,1.48,2.38],mailbox:[.66,.44,1.43],posterColumn:[.88,.88,2.24]};
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;};
function cornerPoints(x,z,yaw,w,d){const c=Math.cos(yaw),s=Math.sin(yaw);return [[0,0],[-w/2,-d/2],[-w/2,d/2],[w/2,-d/2],[w/2,d/2]].map(([a,b])=>[x+a*c+b*s,z-a*s+b*c]);}
export function planCoastFurniture({origin,ground,nearest,clearance,excluded=()=>false,habitat=null}){
 if(!Array.isArray(origin)||!origin.every(Number.isFinite))return {items:[],stats:{count:0}};const [E,N]=origin,items=[],occupied=new Map(),stats={count:0,types:{},rejected:{distance:0,clearance:0,habitat:0,ground:0,overlap:0},sourcePointCount:source.pointCount,additionalSourcePointCount:extraPoints.length,additionalAccepted:0};
 function neighbours(x,z){const a=Math.floor(x/4),b=Math.floor(z/4),out=[];for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)out.push(...(occupied.get(a+dx+':'+(b+dz))??[]));return out;}
 // Stable by source identity, not route direction. Known point is a location;
 // direction and physical design are representative, never source asserted.
 for(const row of [...points,...extraPoints]){const [e,n,k,id]=row,additional=typeof k==='string',type=additional?k:kinds[k],x=e-E,z=N-n,[w,d,h]=dims[type],near=nearest(x,z,90);if(!near||near.d<5||near.d>90){stats.rejected.distance++;continue;}const yaw=Math.atan2(near.x-x,near.z-z),radius=Math.hypot(w/2,d/2),corners=cornerPoints(x,z,yaw,w,d);
  if(excluded(x,z)||!corners.every(([a,b])=>clearance(a,b,.30)&&(!additional||!excluded(a,b)))){stats.rejected.clearance++;continue;}const c=habitat?.at(x,z)??0;if(c===8||c===10||(additional&&!corners.every(([a,b])=>habitat?.at(a,b)===9))){stats.rejected.habitat++;continue;}
  const ys=corners.map(([a,b])=>ground(a,b)),y=Math.min(...ys)-.018;if(!ys.every(Number.isFinite)||ys[0]<.35||ys[0]>35||Math.max(...ys)-Math.min(...ys)>(type==='shelter'?.16:.23)){stats.rejected.ground++;continue;}
  if(neighbours(x,z).some(p=>Math.hypot(x-p.x,z-p.z)<Math.min(1.75,radius+p.radius)*.86)){stats.rejected.overlap++;continue;}
  const item={id,type,x,y,z,yaw,radius,width:w,depth:d,height:h,groundY:ys[0],sourceRD:[e,n],d:near.d,station:near.segmentProgressMeters,tint:.86+.24*(hash(id)%1000)/1000};items.push(item);stats.count++;if(additional)stats.additionalAccepted++;stats.types[type]=(stats.types[type]??0)+1;const key=Math.floor(x/4)+':'+Math.floor(z/4);if(!occupied.has(key))occupied.set(key,[]);occupied.get(key).push(item);
 }
 return {items,stats,excludes:(x,z,padding=0)=>neighbours(x,z).some(p=>Math.hypot(x-p.x,z-p.z)<p.radius+padding)};
}
function furnitureModels(T,merge){const wood=0x9b7651,wood2=0xb48c62,steel=0x586365,dark=0x39464a,chrome=0x9aafb3,stone=0x818b87,models={};
 function part(g,color){const a=g.index?g.toNonIndexed():g;for(const k of Object.keys(a.attributes))if(!['position','normal','uv'].includes(k))a.deleteAttribute(k);const c=new T.Color(color),colors=new Float32Array(a.attributes.position.count*3);for(let i=0;i<colors.length;i+=3)colors.set([c.r,c.g,c.b],i);a.setAttribute('color',new T.BufferAttribute(colors,3));return a;}
 const box=(x,y,z,w,h,d,c,rot=0)=>{const g=new T.BoxGeometry(w,h,d);if(rot)g.rotateX(rot);g.translate(x,y,z);return part(g,c);};
 function pole(x,y,z,r,h,c,r2=r){const g=new T.CylinderGeometry(r2,r,h,10,1);g.translate(x,y,z);return part(g,c);}
 function tube(coords,r,c){const curve=new T.CatmullRomCurve3(coords.map(p=>new T.Vector3(...p))),g=new T.TubeGeometry(curve,Math.max(9,coords.length*3),r,6,false);return part(g,c);}
 // One shared, BGT-anchored coastal seat model, not an asserted exact
 // manufacturer. Weathered hardwood and salt-resistant satin grey frames.
 // Keep the original plan dimensions, locations, chunking and single instance batch.
 const bench=[],timber=[0x75634f,0x897660,0x7d6b56,0x927c64,0x6f604f],marine=0x6c7878,marineDark=0x4e5b5c;
 function easedBoard(x,y,z,w,h,d,c,rot=0){
   // Chamfer the long wooden edges; compact eight-sided section plus caps.
   // Narrow bevel reads as real timber rather than toy-orange flat squares.
   const by=Math.min(.006,h*.15),bz=Math.min(.007,d*.16);
   const p=[[-h/2+by,-d/2],[-h/2,-d/2+bz],[-h/2,d/2-bz],[-h/2+by,d/2],[h/2-by,d/2],[h/2,d/2-bz],[h/2,-d/2+bz],[h/2-by,-d/2]];
   const v=[],ix=[],n=p.length;
   for(const a of [-w/2,w/2])for(const [b,z0] of p)v.push(a,b,z0);
   for(let j=0;j<n;j++){const k=(j+1)%n;ix.push(j,k+n,k,j,j+n,k+n);}
   for(let j=1;j<n-1;j++)ix.push(0,j,j+1,n,n+j+1,n+j);
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();
   g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(v.length/3*2),2));
   g.rotateX(rot);g.translate(x,y,z);
   return part(g,c);
 }
 for(const x of [-.68,.68]){
   // Tapered open supports: separate front/rear legs instead of oversized
   // solid black feet. Base plates remain on original ground datum.
   bench.push(box(x,.037,.155,.13,.074,.13,marineDark),box(x,.037,-.183,.13,.074,.13,marineDark));
   bench.push(box(x,.218,.14,.055,.375,.061,marine,-.075),box(x,.218,-.154,.055,.375,.06,marine,.115));
   bench.push(box(x,.414,-.005,.074,.055,.45,marineDark),box(x,.617,-.237,.058,.413,.055,marine,-.14));
 }
 // Slight drainage slant, open gaps, shallow bevels. Same plan footprint.
 for(let j=0;j<5;j++)bench.push(easedBoard(0,.465,-.19+j*.095,1.83,.052,.082,timber[j],-.025));
 for(let j=0;j<3;j++)bench.push(easedBoard(0,.645+j*.082,-.247-j*.010,1.83,.064,.053,timber[[2,1,3][j]],-.12));
 for(const x of [-.79,.79]){
   // Armrest open shape with flattened, comfortable upper rail.
   const curve=new T.CatmullRomCurve3([[x,.475,.13],[x,.64,.105],[x,.675,.075],[x,.685,-.15]].map(p=>new T.Vector3(...p)));
   bench.push(part(new T.TubeGeometry(curve,6,.023,5,false),marineDark));
 }
 models.bench=merge(bench);
 const rack=[];rack.push(tube([[-.31,0,0],[-.31,.67,0],[-.245,.82,0],[.245,.82,0],[.31,.67,0],[.31,0,0]],.035,chrome));for(const x of [-.31,.31])rack.push(pole(x,.021,0,.075,.04,steel));models.rack=merge(rack);
 const bollard=[pole(0,.07,0,.17,.14,stone),pole(0,.34,0,.115,.50,dark,.123),pole(0,.60,0,.16,.085,steel)];models.bollard=merge(bollard);
 const lamp=[pole(0,.09,0,.17,.16,stone),pole(0,2.3,0,.072,4.5,steel,.038),tube([[0,4.49,0],[0,4.62,.12],[0,4.66,.45]],.033,steel),box(0,4.63,.65,.25,.085,.45,dark),box(0,4.579,.65,.19,.018,.37,0xe5e2ce)];models.lamp=merge(lamp);
 const meter=[box(0,.48,0,.14,.95,.16,steel),box(0,1.10,0,.31,.35,.27,0x405e6e),box(0,1.16,.145,.20,.105,.018,0x22292c),box(0,1.01,.145,.14,.022,.015,dark),box(0,1.27,0,.35,.035,.28,steel)];models.meter=merge(meter);
 const picnic=[];for(const x of [-.63,.63]){for(const z of [-.43,.43])picnic.push(box(x,.36,z*.72,.085,.72,.10,dark,z>0?-.28:.28));picnic.push(box(x,.48,0,.09,.065,1.49,dark));}for(let j=0;j<6;j++)picnic.push(box(0,.76,-.38+j*.15,1.8,.07,.128,j%2?wood2:wood));for(const z of [-.68,.68])for(const x of [-.045,.045])picnic.push(box(0,.49,z+x,1.82,.065,.082,wood));models.picnic=merge(picnic);
 const shelter=[];for(const x of [-1.6,1.6])for(const z of [-.60,.60])shelter.push(box(x,1.16,z,.07,2.32,.07,dark));shelter.push(box(0,2.35,0,3.54,.12,1.5,0x43585f),box(0,.10,-.62,3.25,.18,.07,steel),box(0,1.1,-.60,3.25,.075,.07,dark),box(0,.50,-.35,2.0,.07,.30,wood),box(0,.42,-.35,.10,.85,.10,dark));models.shelter=merge(shelter);const glass=[box(0,1.23,-.61,3.16,2.18,.025,0x829fa8),box(-1.60,1.23,0,.025,2.18,1.13,0x829fa8),box(1.60,1.23,0,.025,2.18,1.13,0x829fa8)];models.glass=merge(glass);
 // Actual BGT brievenbus / reclamezuil class at exact source point;
 // illustrative common Dutch forms, no postal/company logo or fake message.
 const mail=[],mailOrange=0xc86b2e,mailEdge=0xa95528;
 mail.push(box(0,.035,0,.46,.07,.29,steel),box(0,.385,0,.14,.70,.14,steel));
 mail.push(box(0,1.065,0,.60,.69,.36,mailOrange),box(0,1.407,0,.57,.046,.33,mailEdge));
 for(const x of [-.145,.145]){
   mail.push(box(x,1.246,.185,.235,.055,.014,0x513f38),box(x,1.274,.189,.245,.023,.014,mailEdge),box(x,1.0,.186,.205,.048,.008,0xd1c6b1));
 }
 mail.push(box(0,.93,.185,.009,.38,.008,mailEdge));models.mailbox=merge(mail);
 const poster=[pole(0,.065,0,.42,.13,stone),pole(0,.275,0,.372,.30,steel),pole(0,1.19,0,.372,1.53,0x677577),pole(0,1.993,0,.414,.082,marineDark),pole(0,2.074,0,.40,.078,steel),pole(0,2.143,0,.34,.06,steel,.24)];
 // Three neutral coastal graphic panels on a round column; no copied adverts,
 // text, event names or directional assertions. Low detail remains legible as color blocks.
 for(let j=0;j<3;j++){
   const yaw=j*Math.PI*2/3,c=Math.cos(yaw),s=Math.sin(yaw);
   const panel=(x,y,w,h,depth,color)=>{
     const g=new T.BoxGeometry(w,h,.012);g.translate(x,y,.374+depth);g.rotateY(yaw);return part(g,color);
   };
   poster.push(panel(0,1.23,.36,1.28,0,0xd4c9ad),panel(0,1.72,.33,.22,.009,0x4d7888),panel(0,1.30,.33,.40,.009,0xb7b9a2),panel(-.085,1.23,.135,.21,.019,0x80969a),panel(.085,1.18,.135,.13,.019,0xc0ad81));
   for(let i=0;i<4;i++)poster.push(panel(-.04,.98-i*.072,.27-(i%2)*.06,.025,.009,0x7d8477));
 }
 models.posterColumn=merge(poster);
 return models;
}
export function mountCoastFurniture(T,merge,scene,plan,{registerDensity}={}){const group=new T.Group();group.name='Public BGT anchored representative coast furniture';group.userData={visualOnly:true,collision:false};scene.add(group);const models=furnitureModels(T,merge),mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.72}),glassMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.19,transparent:true,opacity:.32,depthWrite:false,side:T.DoubleSide}),dummy=new T.Object3D(),color=new T.Color(),chapters=new Map(),chunks=[];for(const item of plan.items){const x=Math.floor(item.x/220),z=Math.floor(item.z/220),key=x+':'+z;if(!chapters.has(key))chapters.set(key,{cx:(x+.5)*220,cz:(z+.5)*220,types:new Map()});const t=chapters.get(key).types;if(!t.has(item.type))t.set(item.type,[]);t.get(item.type).push(item);}
 for(const {cx,cz,types} of chapters.values()){const chunk=new T.Group();chunk.position.set(cx,0,cz);for(const [type,rows] of types){rows.sort((a,b)=>hash(a.id)-hash(b.id));for(const shape of type==='shelter'?['shelter','glass']:[type]){const mesh=new T.InstancedMesh(models[shape],shape==='glass'?glassMat:mat,rows.length);mesh.name='BGT anchored '+shape;for(let i=0;i<rows.length;i++){const p=rows[i];dummy.position.set(p.x-cx,p.y,p.z-cz);dummy.rotation.set(0,p.yaw,0);dummy.scale.set(1,1,1);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);color.setScalar(p.tint);mesh.setColorAt(i,color);}mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;mesh.castShadow=shape!=='glass';mesh.computeBoundingSphere();registerDensity?.(mesh,'scenery');chunk.add(mesh);}}group.add(chunk);chunks.push({chunk,cx,cz});}
 let lastX=Infinity,lastZ=Infinity;const update=(x,z)=>{if(Math.hypot(x-lastX,z-lastZ)<60)return;lastX=x;lastZ=z;for(const {chunk,cx,cz} of chunks)chunk.visible=Math.hypot(x-cx,z-cz)<650;};return{group,update,stats:{...plan.stats,chunks:chunks.length}};
}
