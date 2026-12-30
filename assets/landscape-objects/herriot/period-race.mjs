import {T,workshop,random,iron,ivory} from './workshop.mjs';

// A separate extension of the shared Herriot library. No extra residents or route state.
export const periodRacePrefix='yorkshire.1940.';
export const periodRaceIds=Object.freeze(['raceStartBoard','raceFinishBoard','raceMileBoard','raceRopeBarrier','raceTimberBarrier','raceClubNotice','raceBunting','raceFinishCloth','raceSpectator'].map(n=>periodRacePrefix+n));
export const periodRaceManifestURL=new URL('./period-race-manifest.json',import.meta.url);
const roles=['visitor','resident','farmer','farmwife'];
const colors=[0x435644,0x76504a,0x465b68,0x796c4b];
const timber=[0x85684b,0x72583e,0x9a784e,0x7d6953];
const cream=0xdccda8,ink=0x34362c;
const labelOptions=['CYCLE CLUB|MEETING','TEAS &|REFRESHMENTS','CYCLE REPAIRS|HERE','TIMEKEEPER|THIS WAY'];
// 1 international yard = 0.9144 m. These are temporary course markers, not public milestones.
const mile=1609.344;
const distances=Object.freeze([[100*.9144,'100 YDS'],[220*.9144,'220 YDS'],[mile/4,'¼ MILE'],[mile/2,'½ MILE'],...Array.from({length:5},(_,i)=>[(i+1)*mile,`${i+1} MILE${i?'S':''}`])]);
export function periodDistanceText(metres){
 if(!Number.isFinite(metres)||metres<=0)return null;
 return distances.find(([m])=>Math.abs(m-metres)<=.5)?.[1]??null;
}
export function periodDistanceMarkers(){return distances.map(([metres,text])=>({metres,text}));}
const closedOnly=new Set(['raceMileBoard','raceTimberBarrier','raceBunting','raceFinishCloth']);
const names=new Set(periodRaceIds.map(n=>n.slice(periodRacePrefix.length)));
// An asset predicate is NOT a physical placement approval. Route code still owns all clearance gates.
// A plain 1940 public road does not acquire signs or event clutter simply because an activity has a finish.
export function periodRaceAssetAllowed(name,context={}){
 if(typeof name!=='string'||!context||typeof context!=='object')return false;
 const n=name.startsWith(periodRacePrefix)?name.slice(periodRacePrefix.length):name;
 if(!names.has(n)||context.year!==1940||context.region!=='yorkshire-dales'||context.eventApproved!==true)return false;
 const closed=context.eventType==='closed-club-course'&&context.closedCourse===true;
 if(n==='raceFinishCloth')return closed; // its two separate supports are checked by a span owner
 if(context.offRoad!==true)return false;
 if(closedOnly.has(n))return closed;
 if(n==='raceClubNotice')return (closed||context.eventType==='individual-time-trial')&&context.privatePremises===true;
 // A supervised timekeeper/spectators stand off the travelling surface, never in the lane.
 return closed||context.eventType==='individual-time-trial';
}
// All orientation follows the Herriot convention: local +Z is the face seen on approach.
// Barrier rail runs along local X. The independent physical planner must rotate it parallel to its verge.
function drawBoard(b,id,variant,label){
 const {box,rod,label:letter,far}=b,w=id==='raceClubNotice'?1.08:id==='raceMileBoard'?.84:.88,h=id==='raceClubNotice'?.67:.42,top=id==='raceClubNotice'?1.27:1.04,rail=timber[variant],back=id==='raceClubNotice'?colors[variant]:cream,colour=id==='raceClubNotice'?cream:ink;
 const x=w*.33;
 for(const sign of [-1,1]){
  box(rail,sign*x,top/2,-.023,.065,top,.075,'grain');
  // Short ground pads rather than impossible unsupported posts; use both contacts in placement.
  box(rail,sign*x,.035,-.08,.22,.07,.29,'grain');
  box(rail,sign*x,top*.43,-.105,.065,top*.76,.055,'grain',-.16);
 }
 box(rail,0,top-h/2,0,w+.035,h+.035,.052,'grain');
 box(back,0,top-h/2,.031,w,h,.018,'plain');
 // An honest painted board at far LOD, detailed period lettering and nails only in near view.
 if(!far){
  letter(label,0,top-h/2,.042,w*.94,h*.9,back,colour);
  for(const s of [-1,1])for(const v of [-1,1])rod(iron,[s*(w*.46),top-h/2+v*h*.43,.040],[s*(w*.46),top-h/2+v*h*.43,.047],.008,'metal',6);
 }
}
function drawRope(b,variant){
 const {box,rod,hoop,far}=b,rail=timber[variant];
 for(const side of [-1,1]){
  box(rail,side*1.12,.49,0,.105,.98,.109,'grain');
  box(rail,side*1.12,.032,0,.27,.064,.30,'grain');
  box(0x433b32,side*1.12,.967,0,.116,.032,.119,'grain');
  if(!far)hoop(0x70624d,side*1.12,.84,0,.075,.011,'y');
 }
 // Distinct droop, no midair ends. A single side run with posts, not a road crossing.
 const N=far?4:14,P=i=>{const t=i/N;return [-1.12+2.24*t,.84-.13*4*t*(1-t),.025*Math.sin(Math.PI*t)];};
 for(let i=0;i<N;i++)rod(0x978465,P(i),P(i+1),.018,'grain',far?5:7);
}
function drawTimber(b,variant){
 const {box,rod,far}=b,rail=timber[variant];
 for(const side of [-1,1]){
  box(rail,side*.93,.53,0,.095,1.06,.105,'grain');
  box(rail,side*.93,.05,0,.16,.10,.70,'grain');
  for(const z of [-1,1])rod(rail,[side*.93,.07,z*.29],[side*.93,.62,0],.052,'grain',far?4:6);
 }
 for(const y of [.42,.91])box(rail,0,y,0,2.13,.14,.085,'grain');
 if(!far)for(const x of [-.89,.89])for(const y of [.42,.91])rod(iron,[x,y,.04],[x,y,.055],.012,'metal',6);
}
function drawBunting(b,variant){
 const {box,rod,put,far}=b,rail=timber[variant],N=far?6:9;
 for(const side of [-1,1]){
  box(rail,side*1.36,1.28,0,.105,2.56,.105,'grain');
  box(rail,side*1.36,.05,0,.26,.1,.36,'grain');
  for(const z of [-1,1])rod(rail,[side*1.36,.08,z*.13],[side*1.36,.48,0],.041,'grain',5);
 }
 const P=t=>[-1.36+2.72*t,2.46-.31*4*t*(1-t),0];
 for(let j=0;j<N;j++){
  const a=P(j/N),c=P((j+1)/N),m=P((j+.5)/N);rod(0x8e795b,a,c,.012,'grain',far?4:6);
  const left=[a[0]+.023,a[1]-.018,0],right=[c[0]-.023,c[1]-.018,0],end=[m[0]+.02,m[1]-.255,.035];
  // Two authored faces, both visible, no modern plastic/polyester specularity.
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([...left,...end,...right,...right,...end,...left],3));g.setAttribute('uv',new T.Float32BufferAttribute([0,1,.5,0,1,1,1,1,.5,0,0,1],2));g.computeVertexNormals();put(g,colors[(variant+j)%4],[0,0,0],[1,1,1]);g.dispose();
 }
}
// Authored woven cloth, not an inflatable arch. Fixed dimensions with independent support shoes.
// No wire below the stated clear height; lower cloth edge sags slightly between the poles.
const span=7.74,gateX=3.98;
function fabricMap(){
 if(typeof document==='undefined')return null;
 const cv=document.createElement('canvas');cv.width=1536;cv.height=160;const g=cv.getContext('2d');
 if(!g)return null;
 const r=random('1940-finish-linen');g.fillStyle='#dfcea4';g.fillRect(0,0,cv.width,cv.height);
 for(let i=0;i<4600;i++){g.fillStyle=`rgba(92,75,47,${.03+r()*.06})`;g.fillRect(r()*cv.width,r()*cv.height,1+r()*18,.7+r()*2);}
 g.strokeStyle='#7b6850';g.lineWidth=3;g.strokeRect(8,8,cv.width-16,cv.height-16);
 g.textBaseline='middle';g.textAlign='center';g.fillStyle='#3d3f32';g.font='bold 118px Georgia, serif';g.fillText('F I N I S H',cv.width/2,cv.height/2+2,cv.width-96);
 const texture=new T.CanvasTexture(cv);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;return texture;
}
function makeCloth(far){
 const N=far?10:48,K=far?1:6,positions=[],uv=[],indices=[];
 for(let j=0;j<=K;j++)for(let i=0;i<=N;i++){
  const t=i/N,v=j/K,q=Math.sin(Math.PI*t),x=-span/2+span*t,y=4.98+.57*v-.15*q,z=.019*q*Math.sin(5*Math.PI*t+v*1.2);
  positions.push(x,y,z);uv.push(t,v);
 }
 for(let j=0;j<K;j++)for(let i=0;i<N;i++){const a=j*(N+1)+i,b=a+1,c=a+N+1,d=c+1;indices.push(a,b,c,b,d,c);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
}
function drawFinish(b,variant){
 const rail=timber[variant],{box,rod,far}=b;
 for(const side of [-1,1]){
  const x=side*gateX;
  box(rail,x,2.82,0,.19,5.64,.18,'grain');
  box(rail,x,.095,0,.35,.19,1.48,'grain');
  for(const z of [-1,1])rod(rail,[x,.16,z*.64],[x,2.24,0],.064,'grain',far?4:6);
  for(const y of [5,5.54])rod(0x76674d,[x,y,0],[side*span/2,y,0],.022,'grain',far?4:8);
  if(!far)box(iron,x,5.57,0,.21,.068,.20,'metal');
 }
}

/** A small independent template cache; composites borrow the existing historical resident kit. */
export function createHerriotPeriodRaceKit({herriotKit}={}){
 const tools=workshop(),templates=new Map(),extras=new Set();let closed=false;
 const makeStatic=(id,variant,lod,text)=>{
  const key=JSON.stringify([id,variant,lod,text??'']);if(templates.has(key))return templates.get(key);
  const root=new T.Group();root.name=periodRacePrefix+id;const far=lod==='far',b=tools.build(root,random(key),far);
  if(['raceStartBoard','raceFinishBoard','raceMileBoard','raceClubNotice'].includes(id))drawBoard(b,id,variant,text);
  else if(id==='raceRopeBarrier')drawRope(b,variant);
  else if(id==='raceTimberBarrier')drawTimber(b,variant);
  else if(id==='raceBunting')drawBunting(b,variant);
  else if(id==='raceFinishCloth'){
   drawFinish(b,variant);const geo=makeCloth(far),map=far?null:fabricMap();
   const front=new T.MeshStandardMaterial({color:map?0xffffff:cream,map,roughness:.96,metalness:0,side:T.FrontSide}),back=new T.MeshStandardMaterial({color:cream,roughness:.96,metalness:0,side:T.BackSide});
   extras.add(geo);extras.add(front);extras.add(back);if(map)extras.add(map);
   for(const [name,mat] of [['periodLinenFront',front],['periodLinenBack',back]]){const mesh=new T.Mesh(geo,mat);mesh.name=name;mesh.castShadow=!far&&name==='periodLinenFront';mesh.receiveShadow=true;root.add(mesh);}
  }else throw RangeError('Unknown period object '+id);
  b.finish();root.userData.periodRaceAssetId=root.name;root.userData.label=text??null;templates.set(key,root);return root;
 };
 async function make(name,{seed=0,variant,lod='near',distanceMetres,context={},season='summer',wardrobeVariant}={}){
  if(closed)throw Error('Disposed');
  if(typeof name!=='string')throw TypeError('Asset name');
  const id=name.startsWith(periodRacePrefix)?name.slice(periodRacePrefix.length):name;
  if(!periodRaceAssetAllowed(id,context))throw RangeError('Historical event context not approved');
  const i=variant??Math.floor(random('period:'+seed)()*4);
  if(!Number.isInteger(i)||i<0||i>3||!['near','far'].includes(lod))throw RangeError('Design options');
  if(id==='raceSpectator'){
   if(!herriotKit||typeof herriotKit.make!=='function')throw TypeError('Existing Herriot kit required');
   const role=roles[i],wardrobe=wardrobeVariant??Math.floor(random('period-wardrobe:'+seed)()*4);
   if(!Number.isInteger(wardrobe)||wardrobe<0||wardrobe>3)throw RangeError('Historical wardrobe variant');
   const obj=await herriotKit.make(role,{seed,variant:wardrobe,lod,season});
   if(closed)throw Error('Disposed');
   // Reuse clothing, geometry, animation closures and shared cache; only local arm motion differs.
   const update=obj.userData.update,rr=random('spectator:'+seed),offset=rr()*Math.PI*2,tempo=.62+rr()*.38,waveSign=rr()<.5?-1:1,arm=obj.getObjectByName('ResidentArm_'+(waveSign>0?'L':'R'));
   obj.userData.periodRaceAssetId=periodRacePrefix+id;obj.userData.roleId=periodRacePrefix+role;obj.userData.wardrobeVariant=wardrobe;
   obj.userData.update=(seconds,_distance=0,mode='spectate')=>{
    if(!Number.isFinite(seconds))return;
    update(seconds,0,'rest');
    // Seen in passing: short, intermittent local wave. Never translate, no running into the lane.
    if(arm&&mode==='spectate'){
     const w=T.MathUtils.smoothstep(Math.sin(seconds*.38*tempo+offset),.25,.78);
     arm.rotation.z=waveSign*w*(.83+.24*Math.sin(seconds*2.35*tempo+offset));
     arm.rotation.x=-.24*w;
    }
   };
   return obj;
  }
  let label=id==='raceStartBoard'?'START':id==='raceFinishBoard'?'FINISH':id==='raceClubNotice'?labelOptions[i]:id==='raceMileBoard'?periodDistanceText(distanceMetres):id==='raceFinishCloth'?'FINISH':null;
  if(id==='raceMileBoard'&&!label)throw RangeError('Use an exact supported temporary imperial marker; never round kilometres');
  return makeStatic(id,i,lod,label).clone();
 }
 function dispose(){if(closed)return;closed=true;tools.dispose();for(const e of extras)e.dispose();extras.clear();templates.clear();}
 return {make,dispose};
}
