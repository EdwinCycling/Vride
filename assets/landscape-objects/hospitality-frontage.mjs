const amenities=new Set(['restaurant','cafe','bar','pub','fast_food','biergarten']);
const allowedBuildings=new Set(['yes','commercial','retail','apartments','residential','hotel']);
function strictInterior(point,ring,margin=.12){
 const [x,z]=point;let inside=false;
 for(let i=0;i<ring.length;i++){
  const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length],dx=c-a,dz=d-b,den=dx*dx+dz*dz;
  if(den===0)continue;
  const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/den));
  if(Math.hypot(x-a-dx*t,z-b-dz*t)<=Math.abs(margin))return margin<0;
  if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
 }
 return inside;
}
function bounds(ring){let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;for(const [x,z] of ring){x0=Math.min(x,x0);x1=Math.max(x,x1);z0=Math.min(z,z0);z1=Math.max(z,z1);}return [x0,z0,x1,z1];}
function identity(p){
 const t=p.tags??{},kind=amenities.has(t.amenity)?t.amenity:t.tourism==='hotel'?'hotel':null;
 const name=typeof t.name==='string'?t.name.trim():'';
 return (t.amenity||t.tourism||t.shop||t.office||t.leisure||t.historic)&&name&&p.osmId!=null&&Array.isArray(p.point)&&p.point.length===2&&p.point.every(Number.isFinite)?{poiId:String(p.osmId),kind,name,point:[...p.point]}:null;
}
function unknownBusiness(tags){return allowedBuildings.has(tags.building)&&!tags.name&&!tags.amenity&&!tags.tourism&&!tags.shop&&!tags.office&&!tags.historic&&!tags.leisure;}
// A named POI is not proof of an exterior terrace, awning or actual logo.
// Only one unambiguous point strictly inside one mapped building footprint
// can furnish a modest illustrative name plaque and existing storefront parts.
export function mappedHospitalityFrontages(features,pois){
 const buildings=features.filter(f=>f.kind==='building'&&f.osmId!=null&&Array.isArray(f.ring)&&f.ring.length>=3).map(f=>({f,b:f.box??bounds(f.ring)}));
 const perBuilding=new Map(),seen=new Set();
 for(const poi of pois??[]){
  const p=identity(poi);if(!p||seen.has(p.poiId))continue;seen.add(p.poiId);
  const [x,z]=p.point,owners=buildings.filter(({f,b})=>x>=b[0]&&x<=b[2]&&z>=b[1]&&z<=b[3]&&strictInterior(p.point,f.ring,-1e-8));
  if(owners.length!==1)continue;
  const f=owners[0].f;if(!strictInterior(p.point,f.ring)||!unknownBusiness(f.tags??{}))continue;
  const id=String(f.osmId),items=perBuilding.get(id)??[];items.push({...p,buildingId:id});perBuilding.set(id,items);
 }
 return new Map([...perBuilding].filter(([,items])=>items.length===1&&items[0].kind).map(([id,[p]])=>[id,p]));
}
export function frontageFacesRoad(x,z,nx,nz,road){
 const dx=(road?.x??NaN)-x,dz=(road?.z??NaN)-z,d=Math.hypot(dx,dz);
 return Number.isFinite(d)&&d>3.5&&d<35&&(dx*nx+dz*nz)/d>.30;
}
const defaultPalette=Object.freeze({id:'default',background:'#283e37',border:'#c9ac71',text:'#f0e2bf'});
const palettes=Object.freeze({
 restaurant:Object.freeze({id:'restaurant',background:'#5d3329',border:'#debb81',text:'#fff1d2'}),
 cafe:Object.freeze({id:'cafe',background:'#264848',border:'#d7b87d',text:'#fff2d6'}),
 bar:Object.freeze({id:'bar',background:'#283958',border:'#d1b681',text:'#f7e9c8'}),
 hotel:Object.freeze({id:'hotel',background:'#e7d8b8',border:'#6e4b31',text:'#503b2e'})
});
export function hospitalityFrontagePalette(kind){return palettes[kind]??(kind==='pub'?palettes.bar:kind==='fast_food'||kind==='biergarten'?palettes.restaurant:defaultPalette);}
