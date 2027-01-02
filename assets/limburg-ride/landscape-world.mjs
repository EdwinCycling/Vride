import {planMonuments,resolveMonumentTerraces} from './monument-placements.mjs';
import {mappedMonumentStyles,streamMonuments,createMonumentFacades} from './preview-monuments.mjs';
import * as T from '../../assets/vendor/three/0.160.0/build/three.module.js';
import {createMatrixModel} from './model.mjs';
import {unpackTerrain,createTerrainStore} from './preview-model.mjs';
import {terrainGeometry,mainRibbon,sideRibbon,buildingsGeometry,villagePavements,instances,randomAt} from './preview-geometry.mjs';
import {createSurfaceMaps} from '../../assets/ventoux-runtime/surface-materials.mjs';
import {floraLibrary} from '../../assets/flora-library.mjs';
import {plantGeometry} from '../../assets/scenic-foreground.mjs';
import {planPreviewPlacement} from './preview-placement.mjs';
import {createPlacementStream} from '../../assets/landscape-objects/placement-stream.mjs';
import {buildNearTreeGeometry} from '../../assets/near-tree-lod.mjs';
import {createPreviewSky,createPreviewCanopySprays} from './preview-sky.mjs';
import {createPreviewBark,treeBranches} from './preview-tree-assets.mjs';
import {createPreviewMasonry} from './preview-masonry.mjs';
import {vineyardLayout} from './preview-vineyard.mjs';
import {createVineSprays,createVineLeafTexture} from './preview-vine-assets.mjs';
import {planCafeTerraces,terraceFurniture,cafeFacadeLayout,createCafeSigns,terracePaving} from './preview-cafes.mjs';
import {createCafeFurnitureLibrary} from '../../assets/landscape-cafe-furniture.mjs';
import {createVillageKit} from '../../assets/landscape-objects/village-kit.mjs';
import {createRoadSurfacePlanner} from './road-surfaces.mjs';
import {readTerrainRefinement} from './terrain-refinement.mjs';
import {createShadowCadence} from './shadow-cadence.mjs';
import {mountDesignedBridges,mountDesignedBanks} from '../limburg-matrix/designed-bridges.mjs';

const read=async path=>{const r=await fetch(new URL(path,import.meta.url));if(!r.ok)throw Error(path+' · '+r.status);return r.json();};
const binary=async path=>{const r=await fetch(new URL(path,import.meta.url));if(!r.ok)throw Error(path+' · '+r.status);return r.arrayBuffer();};
async function readTerrainPack(path){
  const r=await fetch(new URL(path,import.meta.url));if(!r.ok||!r.body)throw Error(path+' · '+r.status);
  if(typeof DecompressionStream!=='function')throw Error('Deze browser ondersteunt geen terreinbundel');
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
const scenePath='./scene/';
const decimal=(v,d=1)=>v.toFixed(d).replace('.',',');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function indexFeatures(list,coordinates){
  const cells=new Map(),size=250;
  for(const item of list){
    const p=coordinates(item);if(!p.length)continue;
    const xs=p.map(q=>q[0]),zs=p.map(q=>-q[1]);
    for(let i=Math.floor(Math.min(...xs)/size);i<=Math.floor(Math.max(...xs)/size);i++)
      for(let j=Math.floor(Math.min(...zs)/size);j<=Math.floor(Math.max(...zs)/size);j++){
        const k=i+','+j;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(item);
      }
  }
  return (x,z,r)=>{
    const found=new Set();
    for(let i=Math.floor((x-r)/size);i<=Math.floor((x+r)/size);i++)
      for(let j=Math.floor((z-r)/size);j<=Math.floor((z+r)/size);j++)
        for(const p of cells.get(i+','+j)??[])found.add(p);
    return [...found];
  };
}
export async function createLimburgWorld({matrixBase=null,adaptMatrix=null}={}){
  const ownerRead=async path=>{
    const r=await fetch(new URL(path,matrixBase));if(!r.ok)throw Error(path+' · '+r.status);return r.json();
  };
  const ownerPack=async path=>{
    const r=await fetch(new URL(path,matrixBase));if(!r.ok||!r.body)throw Error(path+' · '+r.status);
    return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  };
  const get=matrixBase?ownerRead:read,pack=matrixBase?ownerPack:readTerrainPack;
  const [data,manifest,buildings,fences,sideRoads,vineyards,cafes,understory,descents,sharedRoads]=await Promise.all([
    get('./matrix.json'),get(scenePath+'manifest.json'),get(scenePath+'buildings.json'),
    get(scenePath+'fences.json'),get(scenePath+'side-roads.json'),get(scenePath+'vineyards.json'),get(scenePath+'cafes.json'),
    binary('../../assets/flora-understory.bin'),get('./descents.json'),get('./shared-roads.json')
  ]);
  const model=createMatrixModel(adaptMatrix?adaptMatrix(data):data),sourceTerrain=createTerrainStore();
  for(const tile of unpackTerrain(await pack(scenePath+'terrain.bin.gz'),manifest))sourceTerrain.add(tile);
  const terrain=matrixBase?sourceTerrain:readTerrainRefinement(await pack(scenePath+'terrain-refined.bin.gz'),sourceTerrain);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(67,1,.15,2600);
  scene.background=new T.Color(0xd0e3e5);scene.fog=new T.FogExp2(0xd0e3e5,.00088);
  const sky=createPreviewSky(T,scene);
  scene.add(new T.HemisphereLight(0xd7ebff,0xa9a48a,1.75));
  const sun=new T.DirectionalLight(0xffe6c6,2.1);sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true;
  const shadowDue=createShadowCadence();
  sun.shadow.camera.left=sun.shadow.camera.bottom=-85;
  sun.shadow.camera.right=sun.shadow.camera.top=85;sun.shadow.camera.near=1;sun.shadow.camera.far=500;
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00015;sun.shadow.normalBias=.06;scene.add(sun,sun.target);
  const maps=createSurfaceMaps(T);
  const standard=opts=>new T.MeshStandardMaterial({roughness:.9,side:T.DoubleSide,...opts});
  const landMat=standard({map:maps.terrain,vertexColors:true});
  const asphalt=standard({color:0x57595a,map:maps.asphalt});
  const verge=standard({color:0x827c58,map:maps.terrain});
  const paint=standard({color:0xe6e1ca,roughness:.8});
  const wallMat=standard({vertexColors:true,map:maps.plaster});
  const masonryMat=standard({vertexColors:true,map:createPreviewMasonry(T),color:matrixBase?0xffead5:0xffffff});
  const roofMat=standard({vertexColors:true,map:maps.roof});
  const windowMat=standard({color:0x344c53,roughness:.35});
  const trimMat=standard({color:0xc2b59b});
  const shutterMat=standard({color:0x466653});
  const doorMat=standard({color:0x514333});
  const brickMat=standard({color:0x966049,map:maps.plaster});
  const foliageMat=standard({vertexColors:true});
  const leafSpray=new T.TextureLoader().load(new URL('../../assets/near-tree-broadleaf-spray.png',import.meta.url).href);
  leafSpray.anisotropy=4;
  const leafMat=standard({vertexColors:true,map:leafSpray,alphaTest:.4});
  const woodMat=standard({color:0x665342});
  const barkMat=standard({map:createPreviewBark(T)});
  const hedgeMat=standard({color:0x496b32,map:maps.terrain});
  const fenceMat=standard({color:0x6a6454});
  const stoneMat=standard({color:0x938777,map:maps.limestoneWall});
  const pavingMat=standard({color:0xb5a490,map:maps.paving});
  const shopWood=standard({color:0x39584a}),shopGlass=standard({color:0x425c60,roughness:.27});
  const grassMat=standard({vertexColors:true,side:T.DoubleSide});
  const boxGeo=new T.BoxGeometry(1,1,1),crownGeo=createPreviewCanopySprays(T);
  const trunkGeo=new T.CylinderGeometry(.40,.64,1,7,1),branchGeo=new T.CylinderGeometry(.18,.5,1,5,1);
  const vineGeo=createVineSprays(T),grapeGeo=new T.IcosahedronGeometry(1,0);
  const vineMat=standard({color:0xffffff,map:createVineLeafTexture(T),alphaTest:.38,side:T.DoubleSide});
  const grapeMat=standard({color:0xffffff,roughness:.65});
  const shrubPack=floraLibrary(T,understory,14);
  const treeModels=[0,1,2].map(i=>buildNearTreeGeometry(T,'broadleaf',i));
  const shrubModels=[0,2,5,6].map(shrubPack);
  const flowerGeo=plantGeometry(T,'flower'),grassGeo=plantGeometry(T,'grass');
  const addMesh=(g,m,parent=scene,shadow=false)=>{
    if(!g)return null;const o=new T.Mesh(g,m);o.receiveShadow=true;o.castShadow=shadow;parent.add(o);return o;
  };
  const streets=manifest.streets,ground=(x,z)=>terrain.ground(x,z);
  const streetAt=s=>{
    let l=0,r=streets.length;
    while(l+1<r){const m=(l+r)>>1;if(streets[m].start<=s)l=m;else r=m;}
    return streets[l]??{name:'',status:'ontworpen'};
  };
  const roadSurfaces=createRoadSurfacePlanner(T,model,ground,sharedRoads.windows);
  if(matrixBase){
    mountDesignedBridges(T,scene,model,stoneMat,fenceMat);
    mountDesignedBanks(T,scene,model,terrain,landMat);
  }
  // The full road is divided into independently culled kilometre sections.
  for(let i=0;i<model.stations.length-1;i+=2000){
    const s=model.stations[i],end=model.stations[Math.min(i+2000,model.stations.length-1)];
    addMesh(roadSurfaces.mesh(s,end,'verge'),verge);
    addMesh(roadSurfaces.mesh(s,end,'road'),asphalt);
    const parts=[];
    for(let d=Math.ceil(s/12)*12;d+3<end;d+=12){
      if(!/Rijksweg|Daalhemerweg|N\d{2,3}/i.test(streetAt(d).name))continue;
      parts.push(mainRibbon(T,model,d,d+3,-.055,.055,.052));
    }
    // Merge the short road markings into one geometry per section.
    if(parts.length){
      const pos=[],norm=[],uv=[],ix=[];
      for(const g of parts){
        const off=pos.length/3;
        pos.push(...g.attributes.position.array);norm.push(...g.attributes.normal.array);uv.push(...g.attributes.uv.array);
        for(const i of g.index.array)ix.push(i+off);g.dispose();
      }
      const g=new T.BufferGeometry();g.setIndex(ix);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      addMesh(g,paint);
    }
  }
  const buildingAt=indexFeatures(buildings,b=>b.ring);
  const fenceAt=indexFeatures(fences,b=>b.points);
  const roadAt=indexFeatures(sideRoads,b=>b.points);
  const {items:placed,obstacles,roadDistance}=planPreviewPlacement({data,model,terrain,buildings,fences,sideRoads,routeId:matrixBase?'limburgs-mooiste':'agr-heiweg-bemelerberg'});
  const plans=planMonuments({buildings,cafes,model,terrain,roadDistance,obstacles});
  const terraces=planCafeTerraces(cafes,{model,terrain,obstacles,roadDistance,buildings});
  const monuments=resolveMonumentTerraces(plans,terraces);
  const replaced=new Set(monuments.filter(p=>p.mode==='kit').map(p=>p.buildingId));
  const styles=new Map(monuments.filter(p=>p.mode==='mapped')
    .map(p=>[p.id,{...(mappedMonumentStyles.get(p.id)??{}),feature:'unverified'}]));
  const designs=monuments.filter(p=>p.mode!=='facade').map(p=>({x:p.x,z:p.z,station:p.station,label:p.label}));
  const drawMonuments=streamMonuments(scene,monuments);
  const monumentFacades=createMonumentFacades(T);
  const views=designs.flatMap(p=>[-15,15].map(d=>{
    const a=model.position(p.station+d),dx=p.x-a.x,dz=p.z-a.z;
    return {x:a.x+dx/2,z:a.z+dz/2,yaw:Math.atan2(dx,dz),width:5,depth:Math.hypot(dx,dz)};
  }));
  const cafeFurniture=createCafeFurnitureLibrary(T),villageKit=createVillageKit(T);
  const cafeFacades=cafeFacadeLayout(terraces,buildings,ground),cafeSigns=createCafeSigns(T);
  const stream=createPlacementStream(T,scene,placed);
  const terrainGroup=new T.Group();let detailGroup=new T.Group();scene.add(terrainGroup,detailGroup);
  const terrainMeshes=new Map();let terrainPending=0;
  function updateTerrain(x,z){
    const needed=[],initial=terrainMeshes.size===0;
    for(const [tx,n] of manifest.tiles)for(let cz=0;cz<2;cz++)for(let cx=0;cx<2;cx++){
      const xx=tx+cx*500,zz=-n-cz*500,dx=Math.max(0,Math.abs(xx+250-x)-250),
        dz=Math.max(0,Math.abs(zz-250-z)-250),distance=Math.hypot(dx,dz);
      if(distance>1150)continue;
      const key=[tx,n,cx,cz].join('_');
      if(!terrainMeshes.has(key))needed.push({key,tx,n,cx,cz,distance});
    }
    needed.sort((a,b)=>a.distance-b.distance);
    let budget=2,created=0;
    for(const {key,tx,n,cx,cz,distance} of needed){
      if(!initial&&distance>300&&budget--<=0)break;
      const tile=terrain.get(tx,n);if(!tile)continue;
      const group=new T.Group();terrainGroup.add(group);
      addMesh(terrainGeometry(T,tile,matrixBase?null:terrain,[cx*50,(cx+1)*50,cz*50,(cz+1)*50]),landMat,group);
      if(terrain.geometry)addMesh(terrain.geometry(T,tx,n,cx,cz),landMat,group);
      terrainMeshes.set(key,group);created++;
    }
    terrainPending=needed.length-created;
    for(const [key,o] of terrainMeshes){
      const [tx,n,cx,cz]=key.split('_').map(Number),xx=tx+cx*500,zz=-n-cz*500;
      const distance=Math.hypot(Math.max(0,Math.abs(xx+250-x)-250),Math.max(0,Math.abs(zz-250-z)-250));
      if(distance>1400){terrainGroup.remove(o);o.traverse(m=>m.geometry?.dispose());terrainMeshes.delete(key);}
    }
  }
  let disposable=new Set(),detailCategory='buildings';
  function generated(g,m,shadow=false){
    if(!g)return;disposable.add(g);const mesh=addMesh(g,m,detailGroup,shadow);mesh.userData.costCategory=detailCategory;
  }
  function inst(g,m,list,fn,shadow=false){
    const mesh=instances(T,g,m,list,fn);if(mesh){mesh.castShadow=shadow;mesh.receiveShadow=true;mesh.userData.costCategory=detailCategory;detailGroup.add(mesh);}
  }
  // Keep distant vegetation in spatial batches so the camera and shadow
  // frusta can reject whole groups behind or beside the rider.
  function instSpatial(g,m,list,fn,shadow=false){
    const cells=new Map(),size=160;
    for(const p of list){
      const key=Math.floor(p.x/size)+','+Math.floor(p.z/size);
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push(p);
    }
    for(const items of cells.values())inst(g,m,items,fn,shadow);
  }
  const boxTransform=(o,p)=>{o.position.set(p.x,p.y,p.z);o.rotation.y=p.yaw||0;o.scale.set(p.w,p.h,p.d);};
  const frontDistances=new Map();
  function frontDistance(x,z){
    const key=x+','+z;
    if(!frontDistances.has(key))frontDistances.set(key,model.nearest(x,z,100)?.distance??Infinity);
    return frontDistances.get(key);
  }
  let detailX=Infinity,detailZ=Infinity,profiling=false,pendingDetails=null;
  const profile={terrainMs:0,detailsMs:0,streamMs:0,detailRebuilds:0,slices:{}};
  function mergeParts(parts){
    if(!parts.length)return null;
    if(parts.length===1)return parts[0];
    const names=Object.keys(parts[0].attributes),out=new T.BufferGeometry();
    let vertices=0,indices=0;
    for(const g of parts){vertices+=g.attributes.position.count;indices+=g.index.count;}
    const arrays=Object.fromEntries(names.map(name=>[name,new Float32Array(vertices*parts[0].attributes[name].itemSize)]));
    const ix=new Uint32Array(indices);let v=0,k=0;
    for(const g of parts){
      for(const name of names)arrays[name].set(g.attributes[name].array,v*g.attributes[name].itemSize);
      for(const i of g.index.array)ix[k++]=v+i;
      v+=g.attributes.position.count;g.dispose();
    }
    for(const name of names)out.setAttribute(name,new T.BufferAttribute(arrays[name],parts[0].attributes[name].itemSize));
    out.setIndex(new T.BufferAttribute(ix,1));return out;
  }
  function* buildDetails(x,z){
    detailCategory='buildings';
    const near=buildingAt(x,z,850);
    const buildingsToDraw=near.filter(b=>!replaced.has(b.id));
    const batches=[],bg={windows:[],doors:[],chimneys:[],gutters:[],archPanels:[]};
    for(let i=0;i<buildingsToDraw.length;i+=8){
      const part=buildingsGeometry(T,buildingsToDraw.slice(i,i+8),ground,frontDistance,styles,Boolean(matrixBase));
      batches.push(part);
      for(const name of ['windows','doors','chimneys','gutters','archPanels'])bg[name].push(...part[name]);
      yield 'building-batch';
    }
    if(!batches.length)batches.push(buildingsGeometry(T,[],ground,frontDistance,styles));
    for(const name of ['geometry','masonryGeometry','roofGeometry'])bg[name]=mergeParts(batches.map(b=>b[name]));
    generated(bg.geometry,wallMat,true);generated(bg.masonryGeometry,masonryMat,true);generated(bg.roofGeometry,roofMat,true);
    yield 'building-mesh';
    monumentFacades.add(detailGroup,bg.archPanels.filter(p=>Math.hypot(p.x-x,p.z-z)<300));
    const win=bg.windows.filter(p=>Math.hypot(p.x-x,p.z-z)<300);
    inst(boxGeo,trimMat,win.map(p=>({...p,w:p.w+.16,h:p.h+.16,d:.11})),boxTransform);
    inst(boxGeo,windowMat,win.map(p=>({...p,x:p.x+Math.sin(p.yaw)*.075,z:p.z+Math.cos(p.yaw)*.075,w:p.w,h:p.h,d:.08})),boxTransform);
    const close=win.filter(p=>Math.hypot(p.x-x,p.z-z)<160),shutters=[];
    for(const p of close.filter(p=>p.shutters))for(const side of [-1,1]){
      const d=side*(p.w/2+.18);
      shutters.push({...p,x:p.x+Math.cos(p.yaw)*d,z:p.z-Math.sin(p.yaw)*d,w:.27,h:p.h+.07,d:.09});
    }
    inst(boxGeo,shutterMat,shutters,boxTransform,true);
    inst(boxGeo,trimMat,close.map(p=>({...p,x:p.x+Math.sin(p.yaw)*.10,z:p.z+Math.cos(p.yaw)*.10,
      w:p.w+.19,h:.09,d:.29,y:p.y-p.h/2-.07})),boxTransform);
    inst(boxGeo,trimMat,close.map(p=>({...p,x:p.x+Math.sin(p.yaw)*.11,z:p.z+Math.cos(p.yaw)*.11,
      w:.045,h:p.h,d:.045})),boxTransform);
    inst(boxGeo,trimMat,close.map(p=>({...p,x:p.x+Math.sin(p.yaw)*.11,z:p.z+Math.cos(p.yaw)*.11,
      w:p.w,h:.045,d:.045})),boxTransform);
    if(matrixBase){
      inst(boxGeo,trimMat,close.map(p=>({...p,x:p.x+Math.sin(p.yaw)*.09,z:p.z+Math.cos(p.yaw)*.09,
        w:p.w+.24,h:.13,d:.18,y:p.y+p.h/2+.12})),boxTransform);
    }
    const doors=bg.doors.filter(p=>Math.hypot(p.x-x,p.z-z)<300);
    inst(boxGeo,trimMat,doors.map(p=>({...p,w:1.28,h:2.24,d:.13})),boxTransform);
    inst(boxGeo,doorMat,doors.map(p=>({...p,x:p.x+Math.sin(p.yaw)*.09,z:p.z+Math.cos(p.yaw)*.09,
      w:1.06,h:2.08,d:.10})),boxTransform);
    const nearDoors=doors.filter(p=>Math.hypot(p.x-x,p.z-z)<120);
    inst(boxGeo,trimMat,nearDoors.map(p=>({...p,x:p.x+Math.sin(p.yaw)*.32,z:p.z+Math.cos(p.yaw)*.32,
      y:p.y-1.10,w:1.45,h:.18,d:.65})),boxTransform);
    inst(boxGeo,trimMat,nearDoors.map(p=>({...p,x:p.x+Math.cos(p.yaw)*.34+Math.sin(p.yaw)*.16,
      z:p.z-Math.sin(p.yaw)*.34+Math.cos(p.yaw)*.16,y:p.y-.08,w:.11,h:.08,d:.10})),boxTransform);
    const chimneys=bg.chimneys.filter(p=>Math.hypot(p.x-x,p.z-z)<400);
    inst(boxGeo,brickMat,chimneys.map(p=>({...p,w:.72,h:1.7,d:.80})),boxTransform,true);
    inst(boxGeo,trimMat,chimneys.map(p=>({...p,y:p.y+.83,w:.88,h:.16,d:.96})),boxTransform);
    inst(boxGeo,fenceMat,bg.gutters.filter(p=>Math.hypot(p.x-x,p.z-z)<160),boxTransform);
    yield 'building-fixtures';
    const storefronts=cafeFacades.filter(p=>Math.hypot(p.x-x,p.z-z)<260);
    const onFace=(p,u,depth,y,w,h,d)=>({...p,x:p.x+Math.cos(p.yaw)*u+Math.sin(p.yaw)*depth,
      z:p.z-Math.sin(p.yaw)*u+Math.cos(p.yaw)*depth,y:p.y+y,w,h,d});
    inst(boxGeo,shopWood,storefronts.map(p=>onFace(p,0,.025,1.42,p.width,2.84,.12)),boxTransform,true);
    const panes=[],frames=[],shopDoors=[];
    for(const p of storefronts){
      const sideWidth=(p.width-1.10)/2;
      for(const side of [-1,1]){
        const u=side*(.55+sideWidth/2);
        frames.push(onFace(p,u,.105,1.40,sideWidth-.07,1.72,.10));
        panes.push(onFace(p,u,.17,1.43,sideWidth-.22,1.49,.07));
        frames.push(onFace(p,u,.215,1.79,sideWidth-.20,.045,.045));
      }
      shopDoors.push(onFace(p,0,.13,1.13,.91,2.22,.13));
      cafeSigns.add(detailGroup,p);
    }
    inst(boxGeo,trimMat,frames,boxTransform);
    inst(boxGeo,shopGlass,panes,boxTransform);
    inst(boxGeo,doorMat,shopDoors,boxTransform);
    generated(terracePaving(T,terraces,ground,x,z),pavingMat);
    detailCategory='roads-and-paving';
    const here=model.nearest(x,z,40);
    if(here){
      const start=Math.max(0,Math.floor((here.station-600)/4)*4),end=Math.min(model.length-4,here.station+600);
      const paving=[],curbs=[];
      for(let s=start;s<end;s+=100){
        const paths=villagePavements(T,model,here.station,buildingAt,roadDistance,obstacles,s,Math.min(end,s+100));
        if(paths.paving)paving.push(paths.paving);if(paths.curb)curbs.push(paths.curb);
        yield 'pavement-batch';
      }
      generated(mergeParts(paving),pavingMat);generated(mergeParts(curbs),trimMat);
    }
    for(const road of roadAt(x,z,800)){
      generated(sideRibbon(T,road.points,road.width,ground),asphalt);
    }
    yield 'roads';
    detailCategory='boundaries-and-vines';
    const hedge=[],rails=[],walls=[];
    for(const fence of fenceAt(x,z,720)){
      const p=fence.points;
      for(let i=1;i<p.length;i++){
        const a=p[i-1],b=p[i],xx=(a[0]+b[0])/2,zz=-(a[1]+b[1])/2;
        if(Math.hypot(xx-x,zz-z)>720)continue;
        const y=ground(xx,zz),dx=b[0]-a[0],dz=a[1]-b[1],len=Math.hypot(dx,dz);
        if(!Number.isFinite(y)||len<.2)continue;
        const yaw=Math.atan2(dx,dz);
        if(fence.kind==='hedge')hedge.push({x:xx,y:y+.65,z:zz,w:1.15,h:1.6,d:len+.2,yaw});
        else if(fence.kind==='wall')walls.push({x:xx,y:y+.55,z:zz,w:.48,h:1.3,d:len+.1,yaw});
        else{
          rails.push({x:xx,y:y+.65,z:zz,w:.09,h:.10,d:len+.1,yaw});
          rails.push({x:a[0],y:ground(a[0],-a[1])+.55,z:-a[1],w:.13,h:1.3,d:.13,yaw:0});
        }
      }
    }
    inst(boxGeo,hedgeMat,hedge,boxTransform,true);inst(boxGeo,stoneMat,walls,boxTransform,true);
    inst(boxGeo,fenceMat,rails,boxTransform,true);
    const vines=vineyardLayout(vineyards,{x,z,ground,roadDistance,obstacles});
    inst(vineGeo,vineMat,vines.leaves,boxTransform,true);
    inst(vineGeo,vineMat,vines.farLeaves,boxTransform);
    inst(boxGeo,woodMat,vines.stems,boxTransform);
    inst(boxGeo,woodMat,vines.cordons,boxTransform);
    inst(boxGeo,woodMat,vines.posts,boxTransform,true);
    inst(boxGeo,fenceMat,vines.wires,(o,p)=>{boxTransform(o,p);o.rotation.order='YXZ';o.rotation.x=p.pitch;});
    inst(grapeGeo,grapeMat,vines.grapes,boxTransform);
    const cafe=terraceFurniture(terraces,ground,x,z,300);
    cafeFurniture.add(detailGroup,cafe.tables);
    for(const p of cafe.shades){
      const shade=villageKit.make('shade',p.variant);
      shade.position.set(p.x,p.y,p.z);shade.rotation.y=p.yaw;detailGroup.add(shade);
    }
    yield 'fences-vines-cafes';
    detailCategory='trees';
    const treeSets=treeModels.map(()=>[]),nearTrees=[],far=[],trunks=[],branches=[],shrubs=shrubModels.map(()=>[]),grass=[],flowers=[];
    const spacing=9,r=620;
    for(let gx=Math.floor((x-r)/spacing);gx<=Math.ceil((x+r)/spacing);gx++){
      for(let gz=Math.floor((z-r)/spacing);gz<=Math.ceil((z+r)/spacing);gz++){
        const xx=(gx+.15+.7*randomAt(gx,gz,1))*spacing,zz=(gz+.15+.7*randomAt(gx,gz,2))*spacing;
        const dist=Math.hypot(xx-x,zz-z);if(dist>r)continue;
        const cell=terrain.sample(xx,zz);if(!cell||cell.cover===5)continue;
        const chance=cell.cover===1?.94:cell.cover===4?.72:cell.cover===6?.47:cell.cover===3?.025:.014;
        if(randomAt(gx,gz,3)>chance||roadDistance(xx,zz,4)<4)continue;
        if(views.some(v=>Math.abs(xx-v.x)<24&&Math.abs(zz-v.z)<24&&
          Math.abs((xx-v.x)*Math.cos(v.yaw)-(zz-v.z)*Math.sin(v.yaw))<v.width&&
          Math.abs((xx-v.x)*Math.sin(v.yaw)+(zz-v.z)*Math.cos(v.yaw))<v.depth/2+3))continue;
        if(obstacles.conflict({x:xx,z:zz,width:4,depth:4,yaw:0},.5))continue;
        const scale=.75+randomAt(gx,gz,4)*.65,yaw=randomAt(gx,gz,5)*Math.PI*2;
        const item={x:xx,y:cell.height-.18,z:zz,scale,yaw};
        const type=Math.floor(randomAt(gx,gz,6)*treeModels.length);
        if(cell.cover===6&&dist<210)shrubs[type%shrubs.length].push(item);
        else if(dist<90)nearTrees.push({...item,dist,type});
        else addFar(item,gx,gz);
      }
      yield 'tree-grid';
    }
    function addFar(item,gx,gz){
      const {scale}=item,palette=[0xdce9c7,0xe5edcf,0xc8dfba,0xe6eac0];
      far.push({...item,y:item.y+7*scale,w:3.0*scale,h:2.9*scale,d:3.0*scale,
        color:palette[Math.floor(randomAt(gx,gz,17)*palette.length)]});
      const variation=randomAt(gx,gz,20),height=(6.3+variation*.6)*scale;
      trunks.push({...item,y:item.y+height/2,w:.55*scale,h:height,d:.55*scale});
      if(Math.hypot(item.x-x,item.z-z)<170)branches.push(...treeBranches(item,variation));
    }
    nearTrees.sort((a,b)=>a.dist-b.dist).forEach((item,i)=>{
      if(i<20)treeSets[item.type%treeSets.length].push(item);
      else addFar(item,Math.round(item.x),Math.round(item.z));
    });
    const floraTransform=(o,p)=>{o.position.set(p.x,p.y,p.z);o.rotation.y=p.yaw;o.scale.setScalar(p.scale);};
    treeModels.forEach((g,i)=>{inst(g.trunk,foliageMat,treeSets[i],floraTransform,true);inst(g.crown,leafMat,treeSets[i],floraTransform,true);});
    shrubModels.forEach((g,i)=>{inst(g.trunk,foliageMat,shrubs[i],floraTransform,true);inst(g.crown,foliageMat,shrubs[i],floraTransform,true);});
    instSpatial(crownGeo,leafMat,far,boxTransform,true);instSpatial(trunkGeo,barkMat,trunks,boxTransform);
    inst(branchGeo,barkMat,branches,(o,p)=>{
      const a=new T.Vector3(...p.a),b=new T.Vector3(...p.b),d=b.clone().sub(a),length=d.length();
      o.position.copy(a).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());
      o.scale.set(p.radius*2,length,p.radius*2);
    });
    // Small plants follow the road shoulders in stable world-space.
    detailCategory='ground-flora';
    const cell=1.8;
    for(let gx=Math.floor((x-55)/cell);gx<=Math.ceil((x+55)/cell);gx++){
      for(let gz=Math.floor((z-55)/cell);gz<=Math.ceil((z+55)/cell);gz++){
        const xx=(gx+randomAt(gx,gz,9))*cell,zz=(gz+randomAt(gx,gz,10))*cell;
        if(Math.hypot(xx-x,zz-z)>55)continue;
        const d=roadDistance(xx,zz,7);
        if(d<.75||d>6)continue;
        const y=ground(xx,zz);if(!Number.isFinite(y))continue;
        const item={x:xx,y:y-.06,z:zz,scale:.7+randomAt(gx,gz,11)*.7,yaw:randomAt(gx,gz,12)*6.28};
        (randomAt(gx,gz,13)>.89?flowers:grass).push(item);
      }
      yield 'grass-grid';
    }
    inst(grassGeo,grassMat,grass,floraTransform);inst(flowerGeo,grassMat,flowers,floraTransform);
  }
  function updateDetails(x,z){
    if(!pendingDetails&&Math.hypot(x-detailX,z-detailZ)<100)return;
    if(!pendingDetails){
      const previous=detailGroup,oldGeometry=disposable,initial=!Number.isFinite(detailX);
      detailX=x;detailZ=z;detailGroup=new T.Group();disposable=new Set();
      pendingDetails={iterator:buildDetails(x,z),previous,oldGeometry,initial};
      if(profiling)profile.detailRebuilds++;
    }
    // Keep the previous complete scene visible while the next one is built.
    const until=performance.now()+4;
    do{
      const stepAt=profiling?performance.now():0,step=pendingDetails.iterator.next();
      if(profiling){
        const key=step.value??'finish',ms=performance.now()-stepAt,slot=profile.slices[key]??={count:0,maxMs:0,totalMs:0};
        slot.count++;slot.maxMs=Math.max(slot.maxMs,ms);slot.totalMs+=ms;
      }
      if(step.done){
        const {previous,oldGeometry}=pendingDetails;
        scene.remove(previous);previous.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
        for(const g of oldGeometry)g.dispose();
        scene.add(detailGroup);pendingDetails=null;return;
      }
    }while(pendingDetails.initial||performance.now()<until);
  }
  function update(s,direction,time,activeCamera){
    const f=model.position(s);
    sky.position.copy(activeCamera.position);
    if(shadowDue(f.x,f.z,time)){
      sun.position.set(f.x+100,f.y+210,f.z-100);sun.target.position.set(f.x,f.y,f.z);
      sun.shadow.needsUpdate=true;
    }
    drawMonuments(f.x,f.z);
    if(profiling){
      let t=performance.now();updateTerrain(f.x,f.z);profile.terrainMs=performance.now()-t;
      t=performance.now();updateDetails(f.x,f.z);profile.detailsMs=performance.now()-t;
      t=performance.now();stream.update({x:f.x,z:f.z},s,100,time/1000,1,activeCamera);profile.streamMs=performance.now()-t;
      return;
    }
    updateTerrain(f.x,f.z);updateDetails(f.x,f.z);
    stream.update({x:f.x,z:f.z},s,100,time/1000,1,activeCamera);
  }
  // Explicit CPU diagnostic, never run in the animation loop.
  function renderCost(activeCamera){
    activeCamera.updateMatrixWorld();scene.updateMatrixWorld();
    const projection=new T.Matrix4().multiplyMatrices(activeCamera.projectionMatrix,activeCamera.matrixWorldInverse);
    const frustum=new T.Frustum().setFromProjectionMatrix(projection),groups={};
    scene.traverseVisible(o=>{
      if(!o.isMesh||o.frustumCulled&&!frustum.intersectsObject(o))return;
      let parent=o,kind='road-and-scene';
      while(parent&&parent!==scene){
        if(parent===terrainGroup){kind='terrain';break;}
        if(parent===detailGroup){kind='details/'+(o.userData.costCategory??'other');break;}
        if(parent.userData.placementDynamic){kind='placed-objects';break;}
        parent=parent.parent;
      }
      const g=o.geometry,triangles=(g.index?.count??g.attributes.position?.count??0)/3*(o.isInstancedMesh?o.count:1);
      const slot=groups[kind]??={draws:0,triangles:0,shadowCasters:0};
      slot.draws+=Array.isArray(o.material)?Math.max(1,g.groups.length):1;
      slot.triangles+=triangles;if(o.castShadow)slot.shadowCasters++;
    });
    return groups;
  }
  return {scene,camera,model,data,manifest,terraces,vineyards,descents,streetAt,update,designs,monuments,
    setProfiling:value=>{profiling=!!value;},profile,renderCost,
    detailsReadyAt:s=>{const f=model.position(s);return !pendingDetails&&!terrainPending&&Math.hypot(f.x-detailX,f.z-detailZ)<100;},
    sampleContact:roadSurfaces.sample,roadHeightAt:roadSurfaces.heightAt};
}
