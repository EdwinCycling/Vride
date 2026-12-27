// Survey owner: OSM source contains coordinates only, not tree heights/species.
// This is authored Cotswold vegetation diversity on those existing positions.
const kinds=Object.freeze({oak:[1.159,22],beech:[1.055,22],birch:[.614,18],ash:[.885,22],maple:[1.033,18],alder:[.872,15]});
function random(x,z,salt=0){let a=Math.imul(Math.round(x*13),0x9e3779b1)^Math.imul(Math.round(z*17),0x85ebca77)^Math.imul(salt,0xc2b2ae3d);a=Math.imul(a^(a>>>16),0x21f0aaad);a=Math.imul(a^(a>>>15),0x735a2d97);return ((a^(a>>>15))>>>0)/4294967296;}
export function leckTreeRecipe(row,{nearest,buildings=[]}){
 const {x,y,z,source}=row;if(!Number.isFinite(x+y+z))return null;
 const r=(salt)=>random(x,z,salt),mapped=source==='mapped',pick=r(501),pool=mapped?['oak','beech','birch','ash','maple','alder']:['beech','oak','ash','birch','maple','alder'];let type=pool[Math.floor(pick*pool.length)],ageP=r(510),age=ageP<(mapped?.20:.28)?'young':ageP<(mapped?.62:.75)?'medium':'mature';
 const road=nearest(x,z,48),roadLimit=road?road.d-(road.kind==='trail'?1.15:road.kind==='track'?4.5:3.5)-.65:Infinity;
 let buildingLimit=Infinity;
 for(const b of buildings){if(Math.abs(b.x-x)>35+Math.max(b.w,b.d)||Math.abs(b.z-z)>35+Math.max(b.w,b.d))continue;const c=Math.cos(b.a),s=Math.sin(b.a),dx=x-b.x,dz=z-b.z,u=dx*c+dz*s,v=-dx*s+dz*c;buildingLimit=Math.min(buildingLimit,Math.hypot(Math.max(0,Math.abs(u)-b.w/2),Math.max(0,Math.abs(v)-b.d/2))-.6);}
 const limit=Math.min(roadLimit,buildingLimit);if(limit<.75)return null;
 if(limit<3.4&&kinds[type][0]>.7)type='birch';
 const [aspect,max]=kinds[type],band=age==='young'?[3,6]:age==='medium'?[7,12]:[13,max];
 const height=Math.max(3,Math.min(max,(band[0]+r(511)*(band[1]-band[0]))));
 // The source point is fixed. Near a building or road the authored crown
 // is slimmer, instead of moving a mapped tree or creating a second layer.
 const width=Math.min(height*aspect*(.91+.08*r(512)),2*limit);
 if(width<height*.20)return null;
 return Object.freeze({type,sourceKind:'exact-broadleaf',region:'leckhampton',height,width,age,yaw:r(513)*Math.PI*2,rootY:y-.22});
}
export function applyLeckTreeInventory(rows,{nearest,buildings=[]}){
 const kept=[],cells=new Map(),cell=3,key=(i,j)=>`${i},${j}`,counts={input:rows.length,retained:0,duplicate:0,protected:0,bySpecies:{},byAge:{}};
 for(const row of rows){const recipe=leckTreeRecipe(row,{nearest,buildings});if(!recipe){counts.protected++;continue;}const i=Math.floor(row.x/cell),j=Math.floor(row.z/cell);let duplicate=false;
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const p of cells.get(key(i+a,j+b))??[])if(Math.hypot(p.x-row.x,p.z-row.z)<1.5)duplicate=true;
  if(duplicate){counts.duplicate++;continue;}const k=key(i,j);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(row);kept.push({...row,recipe});counts.retained++;counts.bySpecies[recipe.type]=(counts.bySpecies[recipe.type]??0)+1;counts.byAge[recipe.age]=(counts.byAge[recipe.age]??0)+1;
 }
 return {trees:kept,counts};
}
