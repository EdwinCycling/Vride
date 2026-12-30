import {createHerriot,ids,category,prefix,scenes,breeds} from '../assets/landscape-objects/herriot/index.mjs';
import {facades} from '../assets/landscape-objects/herriot/buildings.mjs';
import {T} from '../assets/landscape-objects/herriot/workshop.mjs';
const water=['bridgeBeck','bridgeRiver','bank','riverbank','waterfall'],paths=['wallLow','wallHigh','wallT','wallCurve','gate','gardenGate','estateGate'];
const large=['building','scene'],nature=['land','plant','animal'];
function habitats(id,cat){
 if(water.includes(id))return ['stream'];
 if(['moorInn','isolatedInn','heather','pavement','cliff','grouse','curlew'].includes(id))return ['moor','fell'];
 if(['fieldBarn','barn','byre','farmhouse','fold','yard','churn','barrow','hay','call','repair','milkDelivery','tractor','wagon','cart'].includes(id))return ['pasture','farm'];
 if(['hall','estate','estateGate'].includes(id))return ['estate'];
 if(paths.includes(id)||id==='boulder'||id==='lichen')return ['farm','village','estate','pasture','moor','fell','stream'];
 if(['birch','oak','ash','beech','hedge','shrub','squirrel','fern'].includes(id))return ['valley','farm','village','estate','stream'];
 if(['grass','lapwing','skylark','meadow'].includes(id))return ['valley','pasture','farm','stream',...id==='grass'?['moor','fell']:[]];
 if(cat==='animal'||id==='flock')return ['pasture','farm',...['swaledale','sheep','lamb','collie'].includes(id)?['fell']:[]];
 if(cat==='vehicle'||cat==='resident')return ['village','market','farm','estate','inn'];
 return ['village','market','inn'];
}
function dependencies(name){
 if(breeds[name])return ['assets/wildlife/'+breeds[name][0]+'.glb'];
 if(['ash','beech','birch','oak','hedge','shrub'].includes(name))return ['assets/near-tree-broadleaf-spray.png'];
 return [...new Set((scenes[name]||[]).flatMap(([id])=>dependencies(id)))];
}
export function cost(obj){
 let triangles=0,draws=0;const mats=new Set();
 obj.traverse(o=>{if(o.isMesh){
   draws++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;mats.add(o.material)
 }});
 return {triangles,draws,materials:mats.size};
}
const round=n=>Math.ceil(n*1000)/1000;
export async function audit(){
 const kit=createHerriot(),assets=[];
 for(const id of ids){
   const cat=category(id),bounds=new T.Box3(),lod={},pivots=new Set();
   for(const level of ['near','far']){
     const max={triangles:0,materials:0,draws:0};
     for(let i=0;i<4;i++){
       const obj=await kit.make(id,{variant:i,lod:level});
       obj.traverse(o=>{if(o.name&&/^(wheel:|Head|Tail|Leg_|ear)/.test(o.name))pivots.add(o.name)});
       const c=cost(obj);
       for(const key of Object.keys(c))max[key]=Math.max(max[key],c[key]);
       for(const time of (pivots.size?[0,2,6.41,12.82,19.24]:[0])){
         obj.userData.update(time,time*.6,time?'graze':'rest');
         bounds.expandByObject(obj,true);
       }
     }
     lod[level]=max;
   }
   if(id==='flock')bounds.union(new T.Box3(new T.Vector3(-4.95,0,-4.95),new T.Vector3(4.95,1,4.95)));
   const size=bounds.getSize(new T.Vector3()).toArray().map(round),min=bounds.min.toArray().map(n=>-round(-n)),max=bounds.max.toArray().map(round);
   if(!size.every(n=>n>0&&Number.isFinite(n)))throw Error(id);
   const bridge=id==='bridgeBeck'?[2.57,3.74]:id==='bridgeRiver'?[10.41,5.65]:null;
   const sources=dependencies(id),gate=paths.includes(id)&&!id.startsWith('wall'),door=cat==='building'||['surgery','pub','yard','estate','isolatedInn'].includes(id);
   const margin=cat==='animal'||cat==='scene'?.58:cat==='vehicle'?.48:cat==='plant'?.12:.22;
   const footprint=[[min[0],min[2]],[max[0],min[2]],[max[0],max[2]],[min[0],max[2]]];
   const connections=(scenes[id]||[]).map(([name,x,z,yaw=0,y=0,variant])=>({id:prefix+name,at:[x,y,z],yaw,variant}));
   if(bridge)for(const side of [-1,1])connections.push({socket:'road',at:[bridge[0]*side,0,0]});
   if(door&&cat==='building'&&id!=='tower')connections.push({socket:'entrance',at:[0,0,facades[id][1]/2]});
   if(gate||id.startsWith('wall'))for(const side of [-1,1])connections.push({socket:'wall',at:[side*(gate?({gate:2.053,gardenGate:.958,estateGate:2.683}[id]):4),0,id==='wallCurve'?1.3*Math.cos(1.56):0]});
   if(id==='wallT')connections.push({socket:'wall',at:[0,0,4]});
   if(door&&cat==='scene')connections.push({socket:'keepFree',at:[0,0,max[2]]});
   const detailed=large.includes(cat)||bridge||['cliff','ash','beech','oak','birch'].includes(id);
   assets.push({id:prefix+id,module:({building:'buildings',part:'buildings',village:'village',land:'land',vehicle:'transport',animal:'residents',plant:'flora',resident:'residents',scene:'scenes'})[cat]+'.mjs',file:'assets/landscape-objects/herriot/index.mjs',region:'yorkshire-dales',year:1940,category:cat,size,min,max,
     pivot:bridge?'deck-centre':cat==='scene'?'assembly-origin':'local-origin',forward:bridge?'+X':'+Z',footprint,
     clearance:[round(size[0]+2*margin),round(size[2]+2*margin+(door?1.8:0)),round(Math.max(0,max[1])+.15)],
     maxSlopePct:bridge?2:cat==='plant'?45:id.startsWith('wall')?60:cat==='land'?18:cat==='animal'?12:3,
     connections,habitat:habitats(id,cat),water:water.includes(id),bridge:bridge?{clearWidth:round(bridge[1]-.9),span:bridge[0]*2}:null,
     attached:cat==='part'||['lichen','eggs','cheese','greens','bread','wool','fruit'].includes(id),
     lod:{near:id==='flock'?28:cat==='scene'?58:detailed?88:cat==='animal'?38:36,hide:id==='flock'?145:detailed?440:cat==='animal'?150:96},cost:lod,
     variants:[0,1,2,3],palette:cat==='vehicle'?['racing green','oxblood','navy','charcoal']:cat==='building'?['bottle green','burgundy','slate blue','olive']:['regional'],finishes:cat==='plant'?['spring','summer','autumn']:['seeded'],pivots:[...pivots],animations:[...pivots.size?['update']:[],...id==='flock'?['orbit']:[]],
     dependencies:sources,source:'vRide original'+(sources.length?' + existing vRide assets':''),license:'vRide repository'+(sources.some(f=>f.endsWith('.glb'))?' + vinish.dev CC BY 4.0':'')+(sources.some(f=>f.endsWith('.png'))?' + ambientCG CC0':'')});
 }
 await kit.dispose();
 return {schema:1,region:'yorkshire-dales',year:1940,units:'metres',up:'+Y',assets};
}
