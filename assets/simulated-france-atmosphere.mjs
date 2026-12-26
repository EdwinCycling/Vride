// The vRide renderer uses Three r160 ACESFilmicToneMapping. Its direct shader
// fog mix occurs after output tone mapping / colour conversion, while its
// EffectComposer mixes physical HDR fog before OutputPass. Convert only the
// temporarily supplied direct-render FogExp2 uniform to display-linear RGB.
// This is the ACES fit from the existing vendored Three r160 MIT source
// (assets/vendor/three/0.160.0/build/three.module.js, tonemapping_pars_fragment).
// Leave all weather presets, physics, source terrain and HDR scene state intact.
const input = [[.59719,.35458,.04823],[.07600,.90834,.01566],[.02840,.13383,.83777]];
const output = [[1.60475,-.53108,-.07367],[-.10208,1.10813,-.00605],[-.00327,-.07276,1.07602]];
const mul=(matrix,v)=>matrix.map(row=>row[0]*v[0]+row[1]*v[1]+row[2]*v[2]);
const fit=v=>(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);
export function acesDisplayLinearFog(rgb,exposure){
 if(!Array.isArray(rgb)||rgb.length!==3||!rgb.every(v=>Number.isFinite(v)&&v>=0)||!Number.isFinite(exposure)||exposure<0)return null;
 const mapped=mul(output,mul(input,rgb.map(v=>v*exposure/.6)).map(fit));
 return mapped.map(v=>Math.max(0,Math.min(1,v)));
}
const mappedFogColors=new WeakMap();
// Caller chooses this only for the actual direct-frame path, never composer.
// A temporary fog colour is restored even if WebGL render throws.
export function renderDirectWithDisplayFog(THREE,renderer,scene,camera){
 const fog=scene?.fog,color=fog?.color;
 if(!fog?.isFogExp2||!color||renderer.toneMapping!==THREE.ACESFilmicToneMapping)return renderer.render(scene,camera);
 const original=color.toArray(),mapped=acesDisplayLinearFog(original,renderer.toneMappingExposure);
 if(!mapped)return renderer.render(scene,camera);
 let display=mappedFogColors.get(fog);if(!display){display=color.clone();mappedFogColors.set(fog,display);}display.fromArray(mapped);
 // The separate original Color object is retained by the sky and weather
 // shaders, which perform their own tone mapping and must not be changed.
 try{fog.color=display;return renderer.render(scene,camera);}finally{fog.color=color;}
}
