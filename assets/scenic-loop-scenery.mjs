import {azureBridgeRailMidpoint} from './azure-rail-clearance.mjs?v=1';
import {createScenicForeground} from './scenic-foreground.mjs?v=6';
import {MATURE_CONIFER_ROADSIDE_METERS} from './flora-library.mjs?v=2';
import {mountScenicLandforms,applyScenicSurface} from './scenic-landforms.mjs?v=10';
import {mountScenicRoadDetails} from './scenic-road-details.mjs?v=14';
import {crownForkWalkActorAllowed} from './crown-fork-sidewalk.mjs?v=1';
import {SCENIC_LOOPS,scenicLoopPoint,scenicLandmarkSites,scenicWaterAreas} from './scenic-loop-world.mjs?v=9';
import {isSwiftUrban,createSwiftJunctionWalkGuard} from './swift-street-layout.mjs?v=2';
import {mountSwiftDistricts} from './swift-district-render.mjs?v=8';
import {makeSwiftFactory} from './swift-factory.mjs?v=1';
const TAU=2*Math.PI;
const rand=n=>{let v=Math.imul(n^0x9e3779b9,0x85ebca6b);v=Math.imul(v^(v>>>13),0xc2b2ae35);return ((v^(v>>>16))>>>0)/4294967296;};
const radii={snowridge:78,mirage:40,redstone:57,neon:57,crown:58,sakura:32,azure:25,arches:58,
 cactus:1.6,torii:8,cityfront:11,stonefront:11,neonarcade:11,neonmarket:11,neonhall:11,crownterrace:11,crowncorner:11,crownshops:11,pine:3.5,leaf:4.2,cherry:4.2,palm:4.8,rock:4,sandrock:4,basalt:5,cityblock:31,stoneblock:27,village:23};
const tall=new Set(['snowridge','mirage','redstone','neon','crown','sakura','azure','arches','cityblock','stoneblock','village','cityfront','stonefront','neonarcade','neonmarket','neonhall','crownterrace','crowncorner','crownshops','torii']);
const colours={
 snowridge:'mix(vec3(.18,.27,.11),mix(vec3(.32,.33,.29),vec3(.76,.80,.78),smoothstep(750.,900.,vTerrainWorld.y)),clamp(vMix.x+smoothstep(650.,850.,vTerrainWorld.y),0.,1.))',
 mirage:'mix(vec3(.49,.30,.13),vec3(.72,.50,.25),grain)',
 redstone:'mix(vec3(.32,.115,.052),vec3(.62,.27,.11),clamp(grain*.68+.2+.14*sin(vTerrainWorld.y*.34),0.,1.))',
 neon:'mix(vec3(.095,.105,.115),vec3(.19,.18,.20),grain)',
 crown:'mix(vec3(.19,.20,.15),vec3(.32,.30,.23),grain)',
 sakura:'mix(vec3(.17,.28,.105),vec3(.32,.39,.17),grain)',
 azure:'mix(vec3(.15,.23,.12),mix(vec3(.19,.20,.21),vec3(.78,.83,.84),smoothstep(430.,590.,vTerrainWorld.y)),clamp(vMix.x+smoothstep(160.,480.,vTerrainWorld.y),0.,1.))',
 arches:'mix(vec3(.39,.20,.075),vec3(.69,.43,.20),clamp(grain*.75+.13+.12*sin(vTerrainWorld.y*.28),0.,1.))'
};
const gl=n=>Number(n).toFixed(2);
export function patchScenicLoopTerrain(shader){
 const surface={snowridge:'grass',mirage:'sand',redstone:'rock',neon:'pave',crown:'pave',sakura:'grass',azure:'grass',arches:'sand'};
 const blocks=SCENIC_LOOPS.map(s=>'{ vec2 uv=(sp-vec2('+gl(s.x)+','+gl(s.z)+'))/vec2('+gl(s.rx)+','+gl(s.rz)+'); float w=1.-smoothstep(1.06,1.42,length(uv)); if(w>0.){vec3 tone='+colours[s.id]+'; float tex='+surface[s.id]+'Detail; diffuseColor.rgb=mix(diffuseColor.rgb,tone*tex*mix(.83,1.13,grain),w);} }').join('\n');
 const needle='diffuseColor.rgb = mix(diffuseColor.rgb, uHazeCol';
 if(!shader.fragmentShader.includes(needle))return;
 shader.fragmentShader=shader.fragmentShader.replace(needle,
  `vec2 sp=vTerrainWorld.xz;
   float grain=dot(texture2D(uRock,sp*.015).rgb,vec3(.30,.58,.12));
   vec2 rp=mat2(.8,-.6,.6,.8)*sp;
   float grassFine=dot(texture2D(map,sp*.145).rgb,vec3(.30,.58,.12));
   float grassPatch=dot(texture2D(map,rp*.036+vec2(.31,.67)).rgb,vec3(.30,.58,.12));
   float rockFine=dot(texture2D(uRock,sp*.21).rgb,vec3(.30,.58,.12));
   float sandFine=dot(texture2D(uSand,rp*.16).rgb,vec3(.30,.58,.12));
   float grassDetail=mix(.73,1.26,smoothstep(.08,.38,grassFine))*(.86+.30*grassPatch);
   float rockDetail=mix(.74,1.24,smoothstep(.09,.40,rockFine));
   float sandDetail=mix(.85,1.16,smoothstep(.13,.48,sandFine));
   float paveDetail=mix(.85,1.14,smoothstep(.10,.39,rockFine));
   `+blocks+'\n  '+needle);
}
// Keep the general-purpose meadow out of sand, water and paved districts.
export function patchScenicMeadowShader(shader){
 const values={snowridge:.32,mirage:0,redstone:.20,neon:0,crown:0,sakura:.48,azure:0,arches:0};
 const blocks=SCENIC_LOOPS.map(s=>'{vec2 uv=(wxz-vec2('+gl(s.x)+','+gl(s.z)+'))/vec2('+gl(s.rx)+','+gl(s.rz)+'); float w=1.-smoothstep(1.05,1.35,length(uv)); meadowCover=mix(meadowCover,'+values[s.id].toFixed(2)+',w);}').join('\n');
 const needle='vec3 transformed = vec3(wxz.x, fl.x - 0.03, wxz.y) + loc * keep;';
 if(shader.vertexShader.includes(needle))shader.vertexShader=shader.vertexShader.replace(needle,
  'float meadowCover=1.;\n'+blocks+'\nfloat patchRank=fract(sin(dot(wxz,vec2(12.9898,78.233)))*43758.5453); keep*=smoothstep(patchRank-.04,patchRank+.04,meadowCover);\n'+needle);
}
// Only terrestrial trees and palms need dry root soil. Keep submerged rocks,
// bridge structure and other aquatic scenery unchanged. Use the same authored
// water extent as the visible water mesh and the actual supplied terrain.
export function scenicPlantHasDryRoot(p,ground,waterAreas){
 if(!['pine','leaf','cherry','palm'].includes(p.kind))return true;
 return !waterAreas.some(w=>((p.x-w.x)/w.rx)**2+((p.z-w.z)/w.rz)**2<1.05&&ground(p.x,p.z)<w.level+.2);
}
export function planScenicPlacements(s,ground,near){
 const result=[],occupied=new Map(),cell=32;
 function place(kind,x,z,scale,yaw,hero=false){
  const r=radii[kind]*scale,road=near(x,z,r+12);
  const heroDepth={snowridge:48,mirage:20,redstone:22,neon:24,crown:25,sakura:25,azure:16,arches:20};
  if(road&&road.d<(hero?(heroDepth[kind]*scale+9):r+6.5))return false;
  if(hero){
   const halfWidth=({snowridge:63,mirage:35,redstone:55,neon:57,crown:55,sakura:30,azure:24,arches:50})[kind]*scale;
   const depth=heroDepth[kind]*scale,co=Math.cos(yaw),si=Math.sin(yaw);
   for(const a of [-halfWidth,0,halfWidth])for(const b of [-depth,0,depth]){
    const nr=near(x+co*a+si*b,z-si*a+co*b,12);
    if(nr&&nr.d<7.5)return false;
   }
  }
  const ix=Math.floor(x/cell),iz=Math.floor(z/cell),n=Math.ceil((r+85)/cell);
  for(let a=-n;a<=n;a++)for(let b=-n;b<=n;b++)for(const p of occupied.get((ix+a)+':'+(iz+b))??[]){
   if(Math.hypot(x-p.x,z-p.z)<r+p.radius+1.5)return false;
  }
  const h=ground(x,z);if(!Number.isFinite(h))return false;
  const probe=hero?Math.min(r*.25,12):tall.has(kind)?r*.6:Math.min(r*.48,2.4);
  const hs=[ground(x+probe,z),ground(x-probe,z),ground(x,z+probe),ground(x,z-probe)];
  if(hs.some(v=>!Number.isFinite(v)))return false;
  const low=Math.min(h,...hs),high=Math.max(h,...hs);
  if(high-low>(hero?Math.max(8,r*.27):tall.has(kind)?Math.max(3,r*.13):2.5))return false;
  const p={kind,area:s.id,x,z,y:tall.has(kind)?low-.15:h-.18,scale,yaw,radius:r,hero};
  // Capture the nearest roadway once on the immutable placement, not per viewer/LOD.
  // No change to root position, spacing or the clearance gate.
  if(s.id==='snowridge'&&kind==='pine')p.roadsideDistance=near(x,z,MATURE_CONIFER_ROADSIDE_METERS)?.d??Infinity;
  result.push(p);const key=ix+':'+iz;if(!occupied.has(key))occupied.set(key,[]);occupied.get(key).push(p);return true;
 }
 const site=scenicLandmarkSites().find(p=>p.id===s.id);
 if(site)for(const d of [0,45,-45,85,-85,125,-125]){
  const x=site.x+Math.cos(site.yaw)*d,z=site.z-Math.sin(site.yaw)*d;
  if(place(s.id,x,z,1,site.yaw,true))break;
 }
 // Urban parcels are built by the district planner, including side streets.
 if(isSwiftUrban(s.id))return result;
 // A jittered distribution along both sides of the road creates varied foregrounds.
 const index=SCENIC_LOOPS.indexOf(s),N=760;
 for(let i=0;i<N;i++){
  const seed=index*100000+i*47,ang=TAU*(i+rand(seed+1)*.86)/N;
  const p=scenicLoopPoint(s,ang),q=scenicLoopPoint(s,ang+.0002),l=Math.hypot(q[0]-p[0],q[1]-p[1])||1;
  const nx=-(q[1]-p[1])/l,nz=(q[0]-p[0])/l,side=rand(seed+2)<.5?-1:1;
  let kind;
  switch(s.id){
   case 'snowridge':kind=i%17===0?'village':rand(seed+3)<.8?'pine':'leaf';break;
   case 'mirage':kind=i%18===0?'palm':i%7===0?'cactus':i%4===0?'sandrock':null;break;
   case 'redstone':kind=i%3===0?'rock':i%5===0?'cactus':null;break;
   case 'neon':kind=i%3===0?'cityblock':null;break;
   case 'crown':kind=i%3===0?'stoneblock':i%5===0?'leaf':null;break;
   case 'sakura':kind=i%19===0?'village':rand(seed+3)<.78?'cherry':'leaf';break;
   case 'azure':kind=i%4===0?'basalt':i%9===0?'palm':rand(seed+3)<.45?'leaf':null;break;
   case 'arches':kind=i%3===0?'sandrock':i%5===0?'cactus':null;break;
  }
  if(!kind)continue;
  const scale=tall.has(kind)?.78+rand(seed+4)*.35:.65+rand(seed+4)*.80;
  const urban=s.id==='neon'||s.id==='crown';
  const offset=(radii[kind]*scale+9+rand(seed+5)*(urban?15:tall.has(kind)?65:55))*side;
  const x=p[0]+nx*offset,z=p[1]+nz*offset,yaw=rand(seed+6)*TAU;
  place(kind,x,z,scale,yaw);
  if(!tall.has(kind)&&kind!=='rock'&&kind!=='sandrock'&&kind!=='basalt'&&rand(seed+7)<.67){
   for(let j=1;j<=2;j++){
    const a=rand(seed+8+j)*TAU,dx=Math.cos(a)*(5+j*3),dz=Math.sin(a)*(5+j*3);
    place(kind,x+dx,z+dz,scale*(.78+rand(seed+12+j)*.35),yaw+j*1.7);
   }
  }
 }
 // Filter after allocation so all dry placements retain their existing deterministic positions
 // and occupied slots; nothing is relocated onto a road or another object's space.
 const waterAreas=scenicWaterAreas();
 return result.filter(p=>scenicPlantHasDryRoot(p,ground,waterAreas));
}
const signStyles={
 snowridge:['SNOWRIDGE','VILLAGE','#493529','#e9dfc4'],
 mirage:['MIRAGE','SPRINGS','#994625','#ffe4a0'],
 redstone:['REDSTONE','NARROWS','#683d28','#f6dcb1'],
 neon:['NEON','DISTRICT','#151132','#69f2ff'],
 crown:['CROWN','RIVER','#253a44','#efe0b3'],
 sakura:['SAKURA','GARDENS','#452a3d','#ffe0e9'],
 azure:['AZURE','COAST','#1b4858','#d0f7f0'],
 arches:['SANDSTONE','ARCHES','#75492e','#ffe2ae']
};
function makeScenicSign(THREE,scene,p){
 const [title,sub,bg,fg]=signStyles[p.kind],canvas=document.createElement('canvas');
 canvas.width=1024;canvas.height=256;
 const c=canvas.getContext('2d');c.fillStyle=bg;c.fillRect(0,0,1024,256);
 c.strokeStyle=fg;c.lineWidth=4;c.strokeRect(13,13,998,230);c.lineWidth=1.5;c.strokeRect(24,24,976,208);
 c.textAlign='center';c.textBaseline='middle';c.fillStyle=fg;
 c.font='bold 92px Georgia, serif';c.fillText(title,512,100,940);
 c.font='500 38px Arial, sans-serif';c.fillText(sub.split('').join('  '),512,187,900);
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
 const mat=new THREE.MeshStandardMaterial({map:texture,roughness:.72,emissive:p.kind==='neon'?0x15353f:0x000000,emissiveIntensity:.7});
 const group=new THREE.Group(),depth=({snowridge:8,mirage:13.05,redstone:20,neon:15,crown:14,sakura:15,azure:11,arches:23})[p.kind];
 const w=(p.kind==='mirage'?32:10)*p.scale,h=w/4,co=Math.cos(p.yaw),si=Math.sin(p.yaw);
 const px=p.x+si*(depth+.15)*p.scale,pz=p.z+co*(depth+.15)*p.scale;
 const cy=p.y+(p.kind==='mirage'?10.1:4.3)*p.scale;
 const board=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);board.position.set(px,cy,pz);board.rotation.y=p.yaw;group.add(board);
 if(p.kind!=='mirage'){
  const steel=new THREE.MeshStandardMaterial({color:0x51483c,roughness:.75,metalness:.3});
  const geo=new THREE.CylinderGeometry(.075,.105,1,7);
  for(const side of [-.42,.42]){
   const pole=new THREE.Mesh(geo,steel);pole.position.set(px+co*w*side,(cy-h*.5+p.y)*.5,pz-si*w*side);
   pole.scale.y=cy-h*.5-p.y;pole.castShadow=true;group.add(pole);
  }
  group.userData.supports=[geo,steel];
 }
 group.userData.resources=[board.geometry,mat,texture];scene.add(group);return group;
}
function disposeScenicSign(scene,g){
 scene.remove(g);for(const r of [...(g.userData.resources??[]),...(g.userData.supports??[])])r.dispose();
}
function makeWater(THREE,scene,area){
 const geo=new THREE.CircleGeometry(1,96);geo.rotateX(-Math.PI/2);
 const mat=new THREE.MeshStandardMaterial({color:0x238b9a,roughness:.27,metalness:.18,transparent:true,opacity:.91,depthWrite:false,side:THREE.DoubleSide});
 mat.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 vScenicWater;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vScenicWater=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader='varying vec3 vScenicWater;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',
   '#include <normal_fragment_maps>\n float wv=sin(vScenicWater.x*.39+vScenicWater.z*.22)*.032+sin(vScenicWater.z*.74-vScenicWater.x*.16)*.023; normal=normalize(normal+vec3(wv,0.,-wv*.6)*(1.-smoothstep(100.,800.,length(vViewPosition))));');
 };
 const obj=new THREE.Mesh(geo,mat);obj.scale.set(area.rx*1.07,1,area.rz*1.07);obj.position.set(area.x,area.level,area.z);obj.renderOrder=1;scene.add(obj);return obj;
}
function bridgeFurniture(THREE,scene,graph,ground,surface){
 const batches=new Map(),dummy=new THREE.Object3D(),up=new THREE.Vector3(0,1,0);
 const box=(a,b,width,depth,col)=>{
  const p=new THREE.Vector3(...a),q=new THREE.Vector3(...b),v=q.clone().sub(p),len=v.length();if(len<.01)return;
  dummy.position.copy(p).addScaledVector(v,.5);dummy.quaternion.setFromUnitVectors(up,v.normalize());dummy.scale.set(width,len,depth);dummy.updateMatrix();
  const key=Math.floor(dummy.position.x/500)+':'+Math.floor(dummy.position.z/500);
  if(!batches.has(key))batches.set(key,[]);batches.get(key).push([dummy.matrix.clone(),col]);
 };
 for(const edge of graph.segments.filter(e=>e.scenicBridge||e.scenicOverpass)){
  // The atlas uses display coordinates. Sample the actual riding surface in world metres.
  const total=edge.lengthMeters,at=m=>{
   const p=surface?.({id:edge.id,ratio:Math.max(0,Math.min(1,m/total)),direction:1},0,{});
   return p?[p.x,p.y,p.z,-p.tz,p.tx]:null;
  };
  const end=edge.scenicOverpass?.to??total-36;
  for(let m=edge.scenicOverpass?.from??36;m<end;m+=12){
   const a=at(m),b=at(Math.min(end,m+12));if(!a||!b)continue;
   for(const side of [-1,1]){
    const railOffset=(edge.azureSupportedBridge||edge.crownSupportedBridge)?3.65:3.8;
    const x=a[0]+a[3]*railOffset*side,z=a[2]+a[4]*railOffset*side;
    box([x,a[1]+.05,z],[x,a[1]+1.18,z],.12,.12,0x727d7b);
    if(edge.crownSupportedBridge&&(m<90||m+12>total-90)){
     // The rail follows the corrected curved deck rather than cutting the
     // inner edge with a 12m chord. Posts retain their authored spacing.
     let prev=a;const stop=Math.min(end,m+12),parts=Math.ceil((stop-m)/3);
     for(let q=1;q<=parts;q++){const next=at(m+(stop-m)*q/parts);if(!next)continue;
      box([prev[0]+prev[3]*railOffset*side,prev[1]+1.08,prev[2]+prev[4]*railOffset*side],
       [next[0]+next[3]*railOffset*side,next[1]+1.08,next[2]+next[4]*railOffset*side],.14,.14,0xb5bcb9);prev=next;}
    }else{
     const begin=[x,a[1]+1.08,z],finish=[b[0]+b[3]*railOffset*side,b[1]+1.08,b[2]+b[4]*railOffset*side];
     const split=azureBridgeRailMidpoint(edge,m,side),mid=split===null?null:at(split);
     if(mid){const p=[mid[0]+mid[3]*railOffset*side,mid[1]+1.08,mid[2]+mid[4]*railOffset*side];box(begin,p,.14,.14,0xb5bcb9);box(p,finish,.14,.14,0xb5bcb9);}
     else box(begin,finish,.14,.14,0xb5bcb9);
    }
   }
   if(edge.scenicOverpass){
    box([a[0],a[1]-.65,a[2]],[b[0],b[1]-.65,b[2]],7.4,1.1,0x77766c);
   }
   if(!edge.azureSupportedBridge&&!edge.crownSupportedBridge&&Math.round(m/12)%4===0&&a[1]>2&&(!edge.scenicOverpass||!(edge.scenicOverpass.avoid??[3063]).some(c=>Math.abs(m-c)<65))){
    box([a[0],edge.scenicOverpass?Math.min(ground(a[0],a[2])-1,a[1]-1):-6,a[2]],[a[0],a[1]-.5,a[2]],1.5,2.2,0x77766c);
    box([a[0]-a[3]*4,a[1]-.8,a[2]-a[4]*4],[a[0]+a[3]*4,a[1]-.8,a[2]+a[4]*4],.9,1.1,0x77766c);
   }
  }
 }
 const geometry=new THREE.BoxGeometry(1,1,1),material=new THREE.MeshStandardMaterial({roughness:.77,metalness:.18}),meshes=[];
 for(const items of batches.values()){
  const mesh=new THREE.InstancedMesh(geometry,material,items.length);
  items.forEach(([matrix,col],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new THREE.Color(col));});
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.visible=false;scene.add(mesh);meshes.push(mesh);
 }
 return {update(x,z){for(const m of meshes){const c=m.boundingSphere.center;m.visible=Math.hypot(c.x-x,c.z-z)<1700+m.boundingSphere.radius;}},
  dispose(){for(const m of meshes){scene.remove(m);m.dispose();}geometry.dispose();material.dispose();}};
}
export function mountScenicLoopScenery({THREE,scene,ground,near,graph,surface,junctionFans,bankPlantContact,rockMap=null}){
 const walkOpen=createSwiftJunctionWalkGuard(graph,surface);
 const landforms=mountScenicLandforms({THREE,scene,ground,near,rockMap});
 const water=scenicWaterAreas().map(a=>makeWater(THREE,scene,a));
 let bridge;
 const plans=new Map(),assets=new Map(),signs=new Map();let disposed=false,lastX=Infinity,lastZ=Infinity,lastDetail=-1,dirty=true;
 let loaderPromise,roadDetails,foreground,districts;const waterAreas=scenicWaterAreas();
 function load(kind){
  if(assets.has(kind))return;
  assets.set(kind,{state:'loading'});
  loaderPromise??=import('three/addons/loaders/GLTFLoader.js').then(m=>new m.GLTFLoader());
  const asset=kind==='factory'?Promise.resolve({scene:makeSwiftFactory(THREE)}):
    loaderPromise.then(loader=>loader.loadAsync(kind.startsWith('animal-')?'/assets/wildlife/'+kind.slice(7)+'.glb':'/assets/scenic-loops/'+kind+'.glb'));
  asset.then(gltf=>{
   if(disposed){gltf.scene.traverse(o=>{if(o.isMesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});return;}
   gltf.scene.updateMatrixWorld(true);
   const parts=[];
   gltf.scene.traverse(o=>{
    if(!o.isMesh)return;
    for(const material of Array.isArray(o.material)?o.material:[o.material]){
     if(!material.userData.scenicSurface){applyScenicSurface(material,landforms.texture,rockMap);material.userData.scenicSurface=true;}
    }
    const mesh=new THREE.InstancedMesh(o.geometry,o.material,700);
    mesh.count=0;mesh.visible=false;mesh.castShadow=tall.has(kind)||['pine','leaf','cherry','palm'].includes(kind);mesh.receiveShadow=true;
    scene.add(mesh);parts.push({mesh,local:o.matrixWorld.clone()});
   });
   assets.set(kind,{state:'ready',parts});dirty=true;
  }).catch(error=>{assets.set(kind,{state:'failed'});console.warn('Scenic landscape asset',kind,error);});
 }
 const dummy=new THREE.Object3D(),matrix=new THREE.Matrix4();
 function update(x,z,detail=60){
  if(disposed)return;
  const close=SCENIC_LOOPS.some(s=>Math.hypot((x-s.x)/s.rx,(z-s.z)/s.rz)<1.55);
  if(!dirty&&Math.hypot(x-lastX,z-lastZ)<(close?18:70)&&detail===lastDetail)return;
  lastX=x;lastZ=z;lastDetail=detail;dirty=false;
  const active=SCENIC_LOOPS.some(s=>Math.hypot((x-s.x)/s.rx,(z-s.z)/s.rz)<1.9);
  landforms.update(x,z);
  if(active){foreground??=createScenicForeground({THREE,scene,ground,near,graph,surface,junctionFans,bankPlantContact,waterAreas:scenicWaterAreas(),invalidate:()=>{dirty=true;}});bridge??=bridgeFurniture(THREE,scene,graph,ground,surface);if(surface){roadDetails??=mountScenicRoadDetails({THREE,scene,graph,surface,ground,walkOpen,texture:landforms.texture});
   districts??=mountSwiftDistricts({THREE,scene,graph,surface,ground,near,existing:plans,texture:landforms.texture,
    water:(x,z)=>waterAreas.some(w=>((x-w.x)/w.rx)**2+((z-w.z)/w.rz)**2<1.05&&ground(x,z)<w.level+.2)});}}
  bridge?.update(x,z);roadDetails?.update(x,z);
  const visible=new Map();
  for(const s of SCENIC_LOOPS){
   const u=(x-s.x)/s.rx,v=(z-s.z)/s.rz;
   if(Math.hypot(u,v)>1.65)continue;
   if(!plans.has(s.id))plans.set(s.id,planScenicPlacements(s,ground,near));
   for(const p of plans.get(s.id)){
    const d=Math.hypot(p.x-x,p.z-z),limit=p.hero?3800:tall.has(p.kind)?1250:Math.max(420,850+detail*4);
    if(p.hero&&d<1600&&!signs.has(s.id))signs.set(s.id,makeScenicSign(THREE,scene,p));
    if(p.hero&&d>2200&&signs.has(s.id)){disposeScenicSign(scene,signs.get(s.id));signs.delete(s.id);}
    if(d>limit||(!p.hero&&!tall.has(p.kind)&&detail<55&&rand(Math.round(p.x*3+p.z*7))>.55))continue;
    // Full shopfronts are only needed at street distance. Keep the lighter
    // building model in the same position for distant views.
    const street=/^(neonarcade|neonmarket|neonhall|crownterrace|crowncorner|crownshops)$/.test(p.kind);
    const kind=street&&d>(detail>=85?260:130)?(p.area==='neon'?'cityfront':'stonefront'):p.kind;
    if(!visible.has(kind))visible.set(kind,[]);visible.get(kind).push(p);
   }
  }
  const district=districts?.update(x,z);
  for(const p of district?.buildings??[]){
   if(Math.hypot(p.x-x,p.z-z)>1250)continue;
   if(!visible.has(p.kind))visible.set(p.kind,[]);visible.get(p.kind).push(p);
  }
  for(const p of district?.animals??[]){
   if(Math.hypot(p.x-x,p.z-z)>650)continue;
   const kind='animal-'+p.kind;if(!visible.has(kind))visible.set(kind,[]);visible.get(kind).push(p);
  }
  for(const p of district?.plants??[]){
   if(Math.hypot(p.x-x,p.z-z)>900)continue;
   if(!visible.has(p.kind))visible.set(p.kind,[]);visible.get(p.kind).push(p);
  }
  // The gates are centred on the sampled road. Their posts sit outside the
  // carriageway, while the lintels leave ample bicycle clearance.
  if(surface)for(const edge of graph.segments.filter(e=>e.scenicArea==='sakura')){
   const p=surface({id:edge.id,ratio:.55,direction:1},0,{});
   if(!p||Math.hypot(p.x-x,p.z-z)>1400)continue;
   if(!visible.has('torii'))visible.set('torii',[]);
   visible.get('torii').push({x:p.x,z:p.z,y:p.y-.10,scale:1,yaw:Math.atan2(-p.tx,-p.tz)});
  }
  const closeTrees=foreground?.update(visible,x,z,detail)??new Set();
  for(const kind of visible.keys())if(!assets.has(kind))load(kind);
  for(const [kind,asset] of assets){
   if(asset.state!=='ready')continue;
   const points=(visible.get(kind)??[]).filter(p=>!closeTrees.has(p)).slice(0,700);
   for(const {mesh,local} of asset.parts){
    mesh.count=points.length;mesh.visible=points.length>0;
    for(let i=0;i<points.length;i++){
     const p=points[i];dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(0,p.yaw,0);dummy.scale.setScalar(p.scale);dummy.updateMatrix();
     matrix.multiplyMatrices(dummy.matrix,local);mesh.setMatrixAt(i,matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;if(points.length)mesh.computeBoundingSphere();
   }
  }
 }
 function dispose(){
  disposed=true;
  for(const w of water){scene.remove(w);w.geometry.dispose();w.material.dispose();}
  bridge?.dispose();roadDetails?.dispose();districts?.dispose();foreground?.dispose();landforms.dispose();for(const g of signs.values())disposeScenicSign(scene,g);signs.clear();
  for(const a of assets.values())if(a.state==='ready')for(const {mesh} of a.parts){scene.remove(mesh);mesh.dispose();mesh.geometry.dispose();for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material])m.dispose();}
  plans.clear();assets.clear();
 }
 const crownWalkLength=graph.segments.find(e=>e.id==='scenicloop-crown-3')?.lengthMeters;
 const actorWalkOpen=(id,m,side)=>walkOpen(id,m,side)&&crownForkWalkActorAllowed(id,crownWalkLength,side,m,walkOpen);
 return {update,dispose,walkOpen:actorWalkOpen};
}
