import {random} from './workshop.mjs';
export const manifestURL=new URL('./manifest.json',import.meta.url);
export function physicalKey(p){
 if(!p.segment||!p.anchor)throw Error('Missing physical anchor');
 return JSON.stringify([p.segment,p.anchor]);
}
// Synchronous adapter. Call after surveying all other reservations including other routes.
// reserve must atomically test the shared spatial index and claim the full rotated envelope.
export function planHerriot(manifest,candidates,{reserve,season='summer'}={}){
 if(!['spring','summer','autumn'].includes(season))throw RangeError('Season');
 if(typeof reserve!=='function')throw TypeError('Shared reservation callback required');
 const index=new Map(manifest.assets.map(a=>[a.id,a])),accepted=[],skipped=[],seen=new Set();
 const sorted=candidates.slice().sort((a,b)=>a.segment.localeCompare(b.segment)||a.station-b.station||a.anchor.localeCompare(b.anchor));
 for(const p of sorted){
   const key=physicalKey(p),a=index.get(p.id);
   const reject=reason=>skipped.push({key,id:p.id,reason});
   if(!a||seen.has(key)){reject(a?'duplicate':'unknown');continue}
   if(!a.habitat.includes(p.habitat)||p.region!==manifest.region||p.year!==1940){reject('context');continue}
   if(![p.x,p.y,p.z,p.yaw,p.station,p.slope,p.roadWidth,p.depth,p.width,p.headroom].every(Number.isFinite)||
     p.station<0||p.roadWidth<=0||Math.abs(p.slope)>a.maxSlopePct||p.depth<a.clearance[1]||p.width<a.clearance[0]||p.headroom<a.clearance[2]){
     reject('measurements');continue
   }
   if(!['grounded','sightClear','doorsClear','junctionClear','waterChecked','roadClear','accessClear'].every(k=>p[k]===true)||
      (a.water&&p.waterMatch!==true)||(a.bridge&&(p.banks!==true||p.roadWidth>a.bridge.clearWidth))||
      (p.moving&&(p.leftHand!==true||p.sweptClear!==true))||(a.id.endsWith('.flock')&&p.sweptClear!==true)||(a.attached&&p.hostChecked!==true)){
     reject('clearance');continue
   }
   const seed=key;
   let variant=Math.floor(random(key)()*4);
   if(a.category==='building'&&Number.isSafeInteger(p.facadeIndex)&&p.facadeIndex>=0)
     variant=(Math.floor(random(p.segment)()*4)+p.facadeIndex)%4;
   if(p.variant!==undefined)variant=p.variant;
   if(!Number.isInteger(variant)||variant<0||variant>3){reject('variant');continue}
   const item={key,id:p.id,x:p.x,y:p.y,z:p.z,yaw:p.yaw,seed,variant,season,distances:a.lod};
   if(a.category==='building'&&accepted.some(q=>q.id===p.id&&q.variant===variant&&Math.hypot(q.x-p.x,q.z-p.z)<a.size[0]+3)){reject('duplicate facade');continue}
   if(reserve(item,a,p)!==true){reject('occupied');continue}
   seen.add(key);accepted.push(item);
 }
 return {accepted,skipped};
}
export function detailAt(asset,metres){
 if(!Number.isFinite(metres)||metres<0||metres>asset.lod.hide)return null;
 return metres>asset.lod.near?'far':'near';
}
