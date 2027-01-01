// Shared weather inputs from the host, applied only to explicitly owned
// pavement/ground materials. The presentation keeps each authored dry base.
const DRY=Object.freeze({rough:1,tint:1,ground:1});
const unit=value=>Number.isFinite(value)&&value>=0&&value<=1;
const materialValid=material=>material?.isMeshStandardMaterial===true&&
 material.color?.isColor===true&&[material.color.r,material.color.g,material.color.b].every(v=>Number.isFinite(v)&&v>=0)&&
 unit(material.roughness)&&typeof material.addEventListener==='function'&&typeof material.removeEventListener==='function';
const roleValid=role=>role==='pavement'||role==='ground';
const weatherValid=weather=>weather!=null&&unit(weather.rough)&&unit(weather.tint)&&unit(weather.ground);

export function createSharedSceneSurfaceWeather(){
 const entries=new Map();
 let weather=DRY,valid=true;
 function paint(entry){
  const {material,role,baseColor,baseRoughness}=entry;
  const scale=role==='pavement'?weather.tint:weather.ground;
  material.color.setRGB(baseColor[0]*scale,baseColor[1]*scale,baseColor[2]*scale);
  // Host target roughness is absolute. Never make an already smoother authored
  // surface rougher, and exact dry (rough=1) restores its original roughness.
  material.roughness=role==='pavement'?Math.min(baseRoughness,weather.rough):baseRoughness;
 }
 function unregister(material){
  const entry=entries.get(material);
  if(!entry)return false;
  entries.delete(material);
  material.removeEventListener('dispose',entry.onDispose);
  material.color.setRGB(...entry.baseColor);material.roughness=entry.baseRoughness;
  return true;
 }
 function register(material,role,{baseMaterial=null}={}){
  if(!roleValid(role)||!materialValid(material)||entries.has(material))return false;
  // A streamed mesh can clone a registered, already-wet template. Capture its
  // pristine source baseline instead of making the wet clone doubly dark.
  const source=baseMaterial===null?null:entries.get(baseMaterial);
  if(baseMaterial!==null&&(!source||source.role!==role))return false;
  const baseColor=source?source.baseColor:Object.freeze(material.color.toArray());
  const baseRoughness=source?source.baseRoughness:material.roughness;
  const entry={material,role,baseColor,baseRoughness,onDispose:()=>unregister(material)};
  entries.set(material,entry);material.addEventListener('dispose',entry.onDispose);
  paint(entry);
  return true;
 }
 function apply(profile){
  const nextValid=weatherValid(profile);
  if(valid&&nextValid&&profile.rough===weather.rough&&profile.tint===weather.tint&&profile.ground===weather.ground)return true;
  valid=nextValid;
  weather=valid?{rough:profile.rough,tint:profile.tint,ground:profile.ground}:DRY;
  for(const entry of entries.values())paint(entry);
  return valid;
 }
 function snapshot(){
  const materials=Array.from(entries.values(),({material,role,baseColor,baseRoughness})=>({
   uuid:material.uuid,role,baseColor:[...baseColor],baseRoughness,
   color:material.color.toArray(),roughness:material.roughness
  }));
  const pavement=materials.filter(row=>row.role==='pavement').length;
  return {count:materials.length,pavement,ground:materials.length-pavement,weather:{...weather},valid,materials};
 }
 return {register,unregister,apply,snapshot};
}
