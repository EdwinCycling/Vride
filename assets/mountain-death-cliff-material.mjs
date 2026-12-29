const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
// The Mountain of Death is an authored virtual spiral whose high mountain
// reaches only 417 m in the original route profile. Its rock faces are real
// steep terrain in the simulation. Use that actual slope and rock ownership,
// never the global geographical 720–900 m alpine projection threshold.
export function mountainDeathCliffWeight(normalY,faceY,sourceRock){
 return (1-smooth(.35,.8,Math.abs(normalY)*.45+Math.abs(faceY)*.55))*smooth(.4,.72,sourceRock);
}
export function patchMountainDeathCliff(shader){
 const marker='diffuseColor.rgb *= mix(mix(gc, rc, rockAmt),';
 const s=shader.fragmentShader;
 if(!s.includes(marker)||!s.includes('vec3 ridgeRead=')||!s.includes('vec3 blendAxes=')||!s.includes('vec3 rockN=')||s.includes('float deathCliffMask='))return false;
 shader.fragmentShader=s.replace(marker,`
    vec3 deathFace=cross(dFdx(vTerrainWorld),dFdy(vTerrainWorld));
    float deathLength=length(deathFace);
    float deathFaceY=deathLength>.000001?abs(deathFace.y)/deathLength:rockN.y;
    float deathCliffMask=(1.-smoothstep(.35,.8,mix(rockN.y,deathFaceY,.55)))*smoothstep(.40,.72,vMix.x);
    if(deathCliffMask>.001){
      // Real existing rock texture on world-space face axes at two physical
      // scales. Mineral tint is luma-preserving, not invented periodic strata.
      vec3 deathMacro=texture2D(uRock,vTerrainWorld.zy*.036).rgb*blendAxes.x
                     +texture2D(uRock,vTerrainWorld.xz*.036).rgb*blendAxes.y
                     +texture2D(uRock,vTerrainWorld.xy*.036).rgb*blendAxes.z;
      float deathLum=dot(ridgeRead,vec3(.2126,.7152,.0722)),deathBroad=dot(deathMacro,vec3(.2126,.7152,.0722));
      vec3 deathMineral=mix(ridgeRead,vec3(deathLum)*vec3(.94,.99,1.04),.72)*(.66+1.16*deathBroad);
      rc=mix(rc,deathMineral,deathCliffMask*.96);
    }
    ${marker}`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    // The inherited overhead grass detail normal is not a rock-face normal.
    if(deathCliffMask>.001)normal=normalize(mix(normal,nonPerturbedNormal,deathCliffMask*.82));`);
 return true;
}
export function mountMountainDeathCliffMaterial(terrain,parent){
 const owner=terrain.getObjectByName('Tuesday spiral source-aligned fine ground');
 if(!owner)return null;
 const meshes=[];owner.traverse(o=>{if(o.isMesh&&o.material===parent)meshes.push(o);});if(!meshes.length)return null;
 const material=parent.clone(),compile=parent.onBeforeCompile,key=parent.customProgramCacheKey();
 material.onBeforeCompile=function(shader,renderer){compile.call(this,shader,renderer);material.userData.deathCliffApplied=patchMountainDeathCliff(shader);};
 material.customProgramCacheKey=()=>key+'|native-death-mineral-v1';
 material.name='Mountain of Death projected mineral rock';
 for(const mesh of meshes)mesh.material=material;
 return {material,meshes:meshes.length,owner};
}
