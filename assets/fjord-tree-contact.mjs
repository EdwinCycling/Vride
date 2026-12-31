// Seven existing deterministic tree owners on one real emitted Fjord snow/cliff
// bend, canonical source 3396–3428 m. Never create or move an X/Z owner. The
// recorded relative terrain witness is derived from the exact source meshes.
import {expeditionRibbonGround} from './expedition-ground-sampling.mjs';
export const FJORD_TREE_CONTACT_BOUNDS=Object.freeze({minX:640,maxX:704,minZ:-6607,maxZ:-6558});
export const FJORD_TREE_CONTACT_SITES=Object.freeze([
 [665.7510375976562,-6569.13037109375,1.0338024098019043,1.7262520937865133,3396],
 [650.9375,-6597.98291015625,1.176627291802611,.6211173770332721,3404],
 [691.3722534179688,-6590.390625,.6368019799427905,1.4958696463214665,3428],
 [671.3333129882812,-6574.59765625,.6903619517507924,1.4773904747124789,3404],
 [666.9560546875,-6574.67333984375,.765581586681116,.4616027681600485,3400],
 [692.1524047851562,-6591.54052734375,1.1433417956244796,1.3706123505339747,3428],
 [673.1759033203125,-6578.462890625,1.1421754710563237,.8367451094674152,3408]
].map(([x,z,scale,delta,station])=>Object.freeze({x,z,scale,delta,station})));
const inside=(b,x,z)=>x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ;
export function createFjordTreeContact({groundAt,groundSurface,staticMeshes,clearance}){
 if(![groundAt,groundSurface,clearance].every(f=>typeof f==='function'))return {resolve:()=>null,audit:()=>[]};
 const caches=new Map(),parts=[];
 for(const o of staticMeshes){const g=o.geometry;if(!g?.index)continue;if(!g.boundingBox)g.computeBoundingBox();const b=g.boundingBox;if(!b||b.max.x<FJORD_TREE_CONTACT_BOUNDS.minX||b.min.x>FJORD_TREE_CONTACT_BOUNDS.maxX||b.max.z<FJORD_TREE_CONTACT_BOUNDS.minZ||b.min.z>FJORD_TREE_CONTACT_BOUNDS.maxZ)continue;parts.push({b,ground:expeditionRibbonGround(g,12,FJORD_TREE_CONTACT_BOUNDS)});}
 function top(x,z){let y=groundAt(x,z);for(const q of parts)if(x>=q.b.min.x&&x<=q.b.max.x&&z>=q.b.min.z&&z<=q.b.max.z){const h=q.ground(x,z);if(Number.isFinite(h)&&(!Number.isFinite(y)||h>y))y=h;}return y;}
 function validate(site,x,z,oldRoot,scale){
  const y=top(x,z),g=groundSurface(x,z);if(!Number.isFinite(y)||!Number.isFinite(g)||g>y+.02||Math.abs((y-oldRoot)-site.delta)>.035||clearance(x,z)<10)return null;
  const base=[[0,0],[.35,0],[-.35,0],[0,.35],[0,-.35]].map(([dx,dz])=>top(x+dx,z+dz));if(base.some(h=>!Number.isFinite(h))||Math.max(...base)-Math.min(...base)>.24)return null;
  // The actual owned snow/cliff is the support, never a hidden or later-added
  // ground surface over it. Verify the whole unchanged crown footprint against
  // the existing underlying world terrain. Its source mesh shape and full crown
  // vertex clearance are independently pinned in the actual source tests.
  const radius=2.85*scale+.12;let count=0,minGap=Infinity;
  for(let dx=-radius;dx<=radius+.001;dx+=.3)for(let dz=-radius;dz<=radius+.001;dz+=.3){
   if(Math.hypot(dx,dz)>radius)continue;const xx=x+dx,zz=z+dz,h=top(xx,zz),under=groundSurface(xx,zz);
   if(!Number.isFinite(h)||!Number.isFinite(under)||under>h+.02||clearance(xx,zz)<7)return null;
   minGap=Math.min(minGap,h-under);count++;
  }
  return {x,z,station:site.station,sourceY:oldRoot,ground:y,relief:Math.max(...base)-Math.min(...base),minUnderGap:minGap,samples:count,richY:y-.04,fallbackY:y+.3*scale-.04};
 }
 return {resolve(x,z,oldRoot,scale,variant){
  if(variant!==2||!inside(FJORD_TREE_CONTACT_BOUNDS,x,z))return null;
  const site=FJORD_TREE_CONTACT_SITES.find(s=>Math.hypot(s.x-x,s.z-z)<.003&&Math.abs(s.scale-scale)<.00001);if(!site)return null;
  if(!caches.has(site))caches.set(site,validate(site,x,z,oldRoot,scale));return caches.get(site);
 },audit:()=>FJORD_TREE_CONTACT_SITES.map(s=>({station:s.station,x:s.x,z:s.z,contact:caches.get(s)??null,checked:caches.has(s)}))};
}
