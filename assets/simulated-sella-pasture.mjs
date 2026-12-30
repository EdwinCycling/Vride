import {SELLA_PASTURE_SOURCE as source} from './simulated-sella-pasture-source.mjs?v=1';
import {createSheepVisualKit} from './sheep-visual-kit.mjs?v=2';
import {createWildlifeStudio} from './wildlife-studio.mjs?v=2';
const O=source.originEPSG25832;const rnd=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
export const sourceSellaPastureScope=(real,sim,world,xmas)=>!!sim&&!world&&!xmas&&real?.simulation?.region==='sellaronda'&&Array.isArray(real.terrainOriginEPSG25832)&&real.terrainOriginEPSG25832.length===2&&real.terrainOriginEPSG25832.every((v,i)=>Number.isFinite(v)&&Math.abs(v-O[i])<.001);
export function planSellaPastureFlocks({origin,nearest,ground,clearance,excluded=()=>false}){if(!Array.isArray(origin)||origin.length!==2||origin.some((v,i)=>!Number.isFinite(v)||Math.abs(v-O[i])>.001)||typeof nearest!=='function'||typeof ground!=='function'||typeof clearance!=='function')return null;const flocks=[],roots=[],stats={mappedGrasslandAreas:source.sites.length,representativeAnimals:0,flocks:0,blockedRoad:0,blockedSource:0,blockedSlope:0,representativeOnly:true,currentAnimalsSurveyed:false,visualOnly:true};for(const site of source.sites){if(![32300,32400].includes(site.sourceLanduseCode))continue;const local=[];for(const [x,z,rotation,seed]of site.representativeRoots){const road=nearest(x,z,36);if(road&&road.d<32){stats.blockedRoad++;continue;}if(!clearance(x,z,2.4)||excluded(x,z,2.4)){stats.blockedSource++;continue;}const y=ground(x,z),dx=ground(x+.5,z)-ground(x-.5,z),dz=ground(x,z+.5)-ground(x,z-.5);if(![y,dx,dz].every(Number.isFinite)||y>2100||Math.hypot(dx,dz)>.28){stats.blockedSlope++;continue;}local.push({x,y,z,rotation,seed,sourceId:site.sourceID,sourceLanduseCode:site.sourceLanduseCode,dx,dz});}if(local.length<4)continue;roots.push(...local);flocks.push({id:site.sourceID,center:site.center,roots:local,sourceLanduseCode:site.sourceLanduseCode});}stats.flocks=flocks.length;stats.representativeAnimals=roots.length;return{flocks,roots,stats,excludes:(x,z,padding=2)=>roots.some(r=>Math.hypot(x-r.x,z-r.z)<padding+1.25)};}
export function mountSellaPastureFlocks(T,scene,plan){
 if(!plan)return null;
 const kit=createSheepVisualKit(T),studio=createWildlifeStudio(T),group=new T.Group();
 group.name='Representative grazing sheep in mapped Sella grassland';scene.add(group);
 const flocks=[],up=new T.Vector3(0,1,0),n=new T.Vector3(),q=new T.Quaternion(),yaw=new T.Quaternion();
 const geometry=new Set(),materials=new Set();
 for(const f of plan.flocks){
  const sub=new T.Group();sub.name=`Representative flock ${f.id}`;sub.visible=false;group.add(sub);
  const animals=[];
  for(const p of f.roots){
   const anchor=new T.Group(),simple=kit.mount(rnd(p.seed));
   simple.body.traverse(o=>{if(o.geometry)geometry.add(o.geometry);if(o.material)materials.add(o.material);});
   anchor.position.set(p.x,p.y-.008,p.z);n.set(-p.dx,1,-p.dz).normalize();q.setFromUnitVectors(up,n);yaw.setFromAxisAngle(up,p.rotation);
   anchor.quaternion.copy(q.multiply(yaw));anchor.add(simple.body);sub.add(anchor);
   animals.push({anchor,simple,current:simple,rich:null,seed:p.seed});
  }
  flocks.push({group:sub,center:f.center,animals});
 }
 function setDetailed(a,enabled){
  if(enabled&&!a.rich){
   a.rich=studio.mount('sheep',a.seed,85,()=>a.simple);
   a.current=a.rich;
   if(a.rich.body!==a.simple.body){a.anchor.remove(a.simple.body);a.anchor.add(a.rich.body);}
  }else if(!enabled&&a.rich){
   if(a.rich.body!==a.simple.body){a.anchor.remove(a.rich.body);a.anchor.add(a.simple.body);}
   a.rich.dispose?.();a.rich=null;a.current=a.simple;
  }
 }
 const stats={...plan.stats,visible:0,existingSheepKit:true};
 function update(x,z,time=0,detail=75){
  let visible=0;
  for(const f of flocks){
   const d=Math.hypot(x-f.center[0],z-f.center[1]),show=detail>=35&&d<(detail>=70?300:180);
   f.group.visible=show;
   for(const a of f.animals){
    setDetailed(a,show&&detail>=85&&d<120);
    if(show)a.current.animate(time);
   }
   if(show)visible+=f.animals.length;
  }
  stats.visible=visible;
 }
 function dispose(){
  scene.remove(group);
  for(const f of flocks)for(const a of f.animals)a.rich?.dispose?.();
  // Studio meshes and materials are shared across mounts and remain owned by the studio.
  for(const g of geometry)g.dispose();for(const m of materials)m.dispose();
 }
 return{group,stats,update,dispose};
}
