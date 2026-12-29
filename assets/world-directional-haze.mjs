import {OPEN_SKY_SCATTERING_GLSL} from './landscape-sky.js?v=5';
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
// Only the explicit fair-weather clear sky can supply a directional haze.
// In all other weather, including transitional precipitation/night, retain
// the existing fog colour and all physical weather properties.
// Production world scenery may use the proven shader. The synthetic QA
// trainer alone may disable it for controlled A/B comparisons.
export function worldDirectionalHazeEnabled({world,xmas,testTrainer=false,qaMode=null}){
 return Boolean(world&&!xmas&&(!testTrainer||qaMode!=='off'));
}
export function worldDirectionalHazeStrength({enabled,world,xmas,fair,night,dome,paint,rain,snow,fog,insideReef=false}){
 if(!enabled||!world||xmas||insideReef||!fair||![night,dome,paint,rain,snow,fog].every(Number.isFinite)||night>.04||rain>.01||snow>.01||fog<0||fog>.00062)return 0;
 return (1-smooth(0,.04,night))*(1-smooth(.015,.10,dome))*(1-smooth(.01,.08,paint))*(1-smooth(.00048,.00062,fog));
}
export function worldDirectionalHazeWeight(depth,fogFactor,strength=1){
 return .76*Math.max(0,Math.min(1,strength))*smooth(2200,4800,depth)*smooth(.92,.995,fogFactor);
}
export function patchWorldDirectionalHaze(shader,{strength,sun,linearFog}){
 const s=shader.fragmentShader,marker='#include <fog_fragment>';
 if(!s.includes(marker)||!s.includes('varying vec3 vTerrainWorld;')||s.includes('uWorldDirectionalHaze'))return false;
 shader.uniforms.uWorldDirectionalHaze=strength;shader.uniforms.uWorldHazeSun={value:sun};shader.uniforms.uWorldHazeLinearFog={value:linearFog};
 shader.fragmentShader='uniform float uWorldDirectionalHaze;uniform vec3 uWorldHazeSun,uWorldHazeLinearFog;\n'+OPEN_SKY_SCATTERING_GLSL+s.replace(marker,`${marker}
 #if defined(USE_FOG) && defined(FOG_EXP2)
   // Existing exponential attenuation and real terrain geometry remain
   // unchanged. Only its saturated atmospheric destination is directional.
   float worldHazeWeight=.76*uWorldDirectionalHaze*smoothstep(2200.,4800.,vFogDepth)*smoothstep(.92,.995,fogFactor);
   if(worldHazeWeight>.0001){
     vec3 worldHazeDirection=normalize(vTerrainWorld-cameraPosition), worldHazeHorizon;
     vec3 worldHazeBase=vrideOpenSkyBase(worldHazeDirection,uWorldHazeSun,worldHazeHorizon);
     vec3 worldHazeSky=vrideOpenSkyNearGround(worldHazeDirection,worldHazeBase,uWorldHazeLinearFog);
     #ifdef TONE_MAPPING
       worldHazeSky=toneMapping(worldHazeSky);
     #endif
     worldHazeSky=linearToOutputTexel(vec4(worldHazeSky,1.)).rgb;
     gl_FragColor.rgb+=fogFactor*worldHazeWeight*(worldHazeSky-fogColor);
   }
 #endif`);
 return true;
}

// All existing physical ground owners that share this material must receive
// the same saturated airlight, including native/corridor terrain and the
// coarse mesh clone. The ground material is not used for road asphalt/props.
export function installWorldDirectionalHaze(material,options){
 const base=material.onBeforeCompile,key=material.customProgramCacheKey();
 const state={applied:false,compiles:0};
 material.onBeforeCompile=function(shader,renderer){base.call(this,shader,renderer);state.applied=patchWorldDirectionalHaze(shader,options)||state.applied;state.compiles++;};
 material.customProgramCacheKey=()=>key+'|world-directional-haze-v3';
 return state;
}
