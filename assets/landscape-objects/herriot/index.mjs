import {bindCollie} from './collie-gait.mjs';
import {bindResidentGait} from './resident-gait.mjs';
import {bindBird} from './bird-rig.mjs';
import {T,V,random,workshop,iron,ivory} from './workshop.mjs';
import {facades,building} from './buildings.mjs';
import {landscape,wallPath} from './land.mjs';
import {village,goods} from './village.mjs';
import {trees,flora} from './flora.mjs';
import {motors,transport} from './transport.mjs';
import {roles,breeds,birds,livestock,resident,fauna} from './residents.mjs';
import {scenes} from './scenes.mjs';
export const prefix='yorkshire.1940.';
export const families={
 building:Object.keys(facades),part:['door','window','chimney','slateRoof','pubSign'],
 village:['lamp','postbox','bench','table','pot','flowerbox','stall','crate','sack','basket',...goods,'churn','barrow','hay','bag'],
 land:['wallLow','wallHigh','wallCurve','wallT','gate','gardenGate','estateGate','bridgeBeck','bridgeRiver','bank','cliff','pavement','boulder','waterfall','drive','setts'],
 vehicle:motors,animal:[...Object.keys(breeds),'collie','squirrel',...birds],plant:[...trees,'hedge','fern','heather','meadow','grass','shrub','lichen'],
 resident:roles,scene:Object.keys(scenes)
};
export const ids=Object.values(families).flat();
export const category=id=>Object.keys(families).find(k=>families[k].includes(id));
export {scenes,breeds};
export function createHerriot(){
 const tools=workshop(),sources=new Map(),templates=new Map(),extra=new Set();
 let closed=false;
 function load(animal){
   if(!sources.has(animal))sources.set(animal,import('three/addons/loaders/GLTFLoader.js').then(async({GLTFLoader})=>{
     const root=(await new GLTFLoader().loadAsync(new URL('../../wildlife/'+animal+'.glb',import.meta.url).href)).scene;
     root.traverse(o=>{if(o.isMesh){extra.add(o.geometry);extra.add(o.material);for(const v of Object.values(o.material))if(v?.isTexture)extra.add(v)}});
     return root;
   }));
   return sources.get(animal);
 }
 async function assemble(id,i,season,far,articulated=false){
   const key=[id,i,season,far,articulated].join('/'),type=category(id);
   if(!type)throw RangeError('Unknown Herriot asset '+id);
   if(!templates.has(key))templates.set(key,(async()=>{
     const r=random([id,i,season].join('/')),root=new T.Group();
     root.name=prefix+id;
     if(type==='scene'){
       for(const [name,x,z,yaw=0,y=0,style] of scenes[id]){
         const item=(await assemble(name,style??i,season,far)).clone();
         item.position.set(x,y,z);item.rotation.y=yaw;root.add(item);
       }
     }else if(breeds[id]&&!far){
       const rig=await livestock(id,load,tools,r,far);
       rig.traverse(o=>{if(o.isMesh&&!o.userData.sharedGeometry)extra.add(o.material)});
       root.add(rig);
     }else{
       const parent=articulated&&(id==='collie'||type==='resident')?new T.Group():root;
       if(parent!==root){parent.name=id==='collie'?'CollieBody':'ResidentGaitBody';root.add(parent);}
       const b=tools.build(parent,r,far);
       if(breeds[id]){
         const [kind,size]=breeds[id],h=size*(kind==='sheep'?.78:kind==='horse'?1.56:1.41),l=h*.64;
         const c=kind==='sheep'||id==='friesian'?ivory:0x814624;
         b.ball(c,0,h*.72,0,h*.318,h*.34,l);
         b.ball(id==='swaledale'||id==='friesian'?iron:c,0,h*.93,l*.92,h*.194,h*.216,h*.222);
         for(const s of [-1,1])for(const a of [-1,1])b.rod(iron,[s*h*.16,0,a*l*.58],[s*h*.16,h*.62,a*l*.58],h*.049);
       }else ({building,part:building,land:landscape,vehicle:transport,resident,animal:fauna,plant:flora,village})[type](b,id,i,season,articulated);
       b.finish();
     }
     return root;
   })());
   return templates.get(key);
 }
 async function make(name,{seed=0,variant,season='summer',lod='near',articulated=false}={}){
   if(closed)throw Error('Disposed');
   const id=name.startsWith(prefix)?name.slice(prefix.length):name;
   const i=variant??Math.floor(random(seed)()*4);
   if(!Number.isInteger(i)||i<0||i>3||!['spring','summer','autumn'].includes(season)||!['near','far'].includes(lod))throw RangeError('Design options');
   const item=(await assemble(id,i,category(id)==='plant'||category(id)==='scene'?season:'summer',lod==='far',articulated===true&&(birds.includes(id)||id==='collie'||roles.includes(id)))).clone();
   if(closed)throw Error('Disposed');
   const phase=random('timing:'+seed),motions=[];
   item.traverse(o=>{
     const a=phase()*10,rate=.74+.48*phase(),p=o.name,sign=p.endsWith('L')?1:-1;
     if(p==='Head'){
       const breed=o.userData.browse,base=o.position.clone(),neck=o.parent.getObjectByName('browseNeck');
       const shoulder=base.clone().add(V(0,breed==='cow'?-.21:-.099,breed==='cow'?-.19:-.124));
       const up=V(0,1,0),v=V();
       motions.push((t,d,mode)=>{
       const grazing=mode==='graze'&&o.parent.name!=='yorkshire.1940.collie';
       const amount=grazing&&breed?T.MathUtils.smoothstep(Math.sin(t*.48*rate+a),-.82,.13):0;
       o.rotation.x=.04+amount*.85+.039*Math.sin(t*rate+a);
       if(neck){
         o.position.copy(base);o.position.y-=amount*(breed==='cow'?.755:.477);
         o.position.z+=amount*(breed==='cow'?.344:.172);
         neck.visible=amount>.05;
         neck.position.copy(shoulder);v.subVectors(o.position,shoulder);
         neck.scale.y=v.length();neck.quaternion.setFromUnitVectors(up,v.normalize());
       }
       o.rotation.y=.199*Math.sin(t*.53*rate+a);
     });
     }
     if(p.startsWith('ResidentArm_')){
       // Stable per actor and limb, independent of geometry traversal/LOD. In-place only:
       // the placement reservation is never moved, even for an animated crowd.
       const ancestry=[];for(let n=o;n&&n!==item;n=n.parent)ancestry.push(n.name+':'+n.position.toArray().join(','));
       const jitter=random(seed+':resident:'+ancestry.join('/')),offset=jitter()*6.283,tempo=.62+jitter()*.43;
       const role=o.parent.name.slice(prefix.length),amplitude=role==='vet'&&p.endsWith('L')?.035:role==='shopkeeper'||role==='farmer'?.10:.075;
       motions.push((t,d,mode)=>{const rest=Math.sin(t*tempo+offset),wave=Math.sin(t*tempo*.51+offset);o.rotation.x=amplitude*rest+(mode==='walk'?.13*Math.sin(d*5.2)*sign:0);o.rotation.z=sign*(.018*wave);});
     }
     if(p==='Tail')motions.push(t=>o.rotation.z=.257*Math.sin(t*2.9+a));
     if(p.startsWith('ear'))motions.push(t=>o.rotation.z=.141*Math.sin(1.47*t+a));
     if(p.startsWith('Leg_')||p.startsWith('Shin_')){
       const leg=(p.includes('_F')?1:-1)*sign,collie=o.parent.name===prefix+'collie';
       motions.push((t,d,mode)=>{const stride=collie&&id==='flock'&&mode!=='rest'?t*1.0045:d;const u=Math.sin(stride*5.2)*leg;o.rotation.x=p.startsWith('Leg')?u*.27:Math.max(0,-u)*.3});
     }
     if(p.startsWith('wheel:'))motions.push((t,d)=>o.rotation.x=d/Number(p.split(':')[1]));
     if(p===prefix+'collie'&&id==='flock')motions.push((t,d,mode)=>{
       const theta=mode==='rest'?0:t*.245;
       o.position.set(4.1*Math.sin(theta),0,4.1*Math.cos(theta));o.rotation.y=Math.PI/2+theta;
     });
   });
   if(articulated===true&&birds.includes(id)){
     const pose=bindBird(item,id,random(seed+':bird-wing')()*2*Math.PI);
     pose(0,0,'perch');motions.push(pose);
   }
   const dogPose=articulated===true&&id==='collie'?bindCollie(item):null;
   const gaitPose=articulated===true&&roles.includes(id)?bindResidentGait(item,id):null;
   dogPose?.(0,0,'rest');gaitPose?.(0,0,'rest');
   item.userData.update=(seconds,distance=0,mode='rest',options)=>{
     for(const fn of motions)fn(seconds,distance,mode);
     dogPose?.(seconds,distance,mode,options);
     gaitPose?.(seconds,distance,mode,options);
   };
   return item;
 }
 function wall(points,{seed=0,high=false,lod='near'}={}){
   if(closed)throw Error('Disposed');
   const root=new T.Group(),b=tools.build(root,random(seed),lod==='far');
   wallPath(b,points,high);b.finish();
   root.userData.release=()=>root.children.forEach(o=>tools.release(o.geometry));
   return root;
 }
 async function dispose(){
   closed=true;await Promise.allSettled(templates.values());
   tools.dispose();for(const x of extra)x.dispose();extra.clear();templates.clear();sources.clear();
 }
 // The route owner supplies a measured, reserved path in the parent coordinate frame.
 function follow(item,sample,seconds,metres){
   const f=sample(metres);
   if(!f||f.reserved!==true||![f.x,f.y,f.z,f.yaw,f.pitch,f.roll,seconds,metres].every(Number.isFinite))return false;
   item.position.set(f.x,f.y,f.z);item.rotation.set(f.pitch,f.yaw,f.roll,'YXZ');
   item.userData.update(seconds,metres,'walk');return true;
 }
 return {make,wall,follow,dispose};
}
