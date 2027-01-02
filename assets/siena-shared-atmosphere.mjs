import {makeOpenSky} from './landscape-sky.js';
import {createRideCloudLayers} from './ride-cloud-layers.js';
// Use existing central vRide atmosphere only; no Siena-specific shader.
export async function createSienaSharedAtmosphere(T,scene){
 const sunDir=new T.Vector3(65,110,-75).normalize(),sky=await makeOpenSky(T,scene,sunDir),clouds=createRideCloudLayers(T,scene,sunDir,()=>.314159);const weather={cloud:.37,dome:.43,paint:0,rain:0,snow:0,fog:.0009};
 return {update(time,camera){sky.update(.36,weather,time);clouds.update(time,camera,weather,0,'west',1,55);},dispose(){const nodes=new Set([sky.layer,clouds.owner]);for(const n of nodes){if(!n?.isObject3D)continue;n.removeFromParent();n.traverse(o=>{if(o.isMesh){o.geometry?.dispose();const mats=Array.isArray(o.material)?o.material:[o.material];for(const m of mats){for(const u of Object.values(m?.uniforms??{}))if(u?.value?.isTexture)u.value.dispose();m?.dispose();}}});}}};
}
