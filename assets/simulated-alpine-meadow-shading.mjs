// Standalone French/Sella SIM only. Same existing scanned grass and rock
// photos, fixed world coordinates, far meadow diffuse only. No geometry,
// near road textures, rock/snow maps/normals, haze, weather or route physics.
const SOURCE='rockAmt *= 1. - desert; snowAmt *= 1. - desert;';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export const simAlpineMeadowWeight=(distance,rock,snow,desert)=>smooth(22,105,distance)*(1-smooth(.10,.62,rock))*(1-smooth(.06,.55,snow))*(1-desert);
// Same stable phases as the independently verified Alpine Valley treatment,
// with two separately warped, noncommensurate grass sampling scales.
export function simAlpineMeadowCoords(x,z){const ax=.8*x-.6*z,az=.6*x+.8*z,bx=.358*x+.934*z,bz=-.934*x+.358*z;return [[(ax+23*Math.sin(az*.014+.7))/173,(az+19*Math.sin(ax*.011-.53))/173],[(bx+8*Math.sin(bz*.037+1.4))/47.3,(bz+7*Math.sin(bx*.029-.32))/47.3]];}
export function patchSimAlpineMeadowShader(shader,{enabled,uniform}){
 if(!enabled||!uniform||!Number.isFinite(uniform.value)||shader.fragmentShader.includes('uVrideSimAlpineMeadow')||!shader.fragmentShader.includes(SOURCE))return false;
 shader.uniforms.uVrideSimAlpineMeadow=uniform;
 shader.fragmentShader='uniform float uVrideSimAlpineMeadow;\n'+shader.fragmentShader.replace(SOURCE,`${SOURCE}
    float simAlpineBlend=uVrideSimAlpineMeadow*smoothstep(22.,105.,vTerrainDist)
      *(1.-smoothstep(.10,.62,rockAmt))*(1.-smoothstep(.06,.55,snowAmt))*(1.-desert);
    if(simAlpineBlend>.001){
      vec2 p=vTerrainWorld.xz;
      vec2 simA=mat2(.8,.6,-.6,.8)*p;
      vec2 simB=mat2(.358,-.934,.934,.358)*p;
      vec2 simUa=(simA+vec2(23.*sin(simA.y*.014+.7),19.*sin(simA.x*.011-.53)))/173.;
      vec2 simUb=(simB+vec2(8.*sin(simB.y*.037+1.4),7.*sin(simB.x*.029-.32)))/47.3;
      float simMeadowTexture=dot(texture2D(uRock,simUa).rgb,vec3(.30,.58,.12))*.68
        +dot(texture2D(uRock,simUb).rgb,vec3(.30,.58,.12))*.32;
      vec3 simOrganicGrass=mix(texture2D(map,simUb*2.7).rgb,texture2D(map,simUa*2.9).rgb,.24);
      simOrganicGrass=mix(simOrganicGrass,vec3(simOrganicGrass.g*.63,simOrganicGrass.g*1.20,simOrganicGrass.g*.47),.40);
      simOrganicGrass*=.91+.18*simMeadowTexture;
      gc=mix(gc,simOrganicGrass,simAlpineBlend*.90);
    }`);
 return true;
}
