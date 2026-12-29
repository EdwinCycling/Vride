const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
// The Mountain of Death is an authored virtual spiral whose high mountain
// reaches only 417 m in the original route profile. Its rock faces are real
// steep terrain in the simulation. Use that actual slope and rock ownership,
// never the global geographical 720–900 m alpine projection threshold.
export function mountainDeathCliffWeight(normalY,faceY,sourceRock){
 return (1-smooth(.35,.96,Math.abs(normalY)*.45+Math.abs(faceY)*.55))*smooth(.4,.72,sourceRock);
}
export function mountainDeathRockDetail(fine,low,distance){
 const ratio=Math.max(.55,Math.min(1.55,1+1.25*(fine-low)/(low+.10)));
 return 1+(ratio-1)*(1-smooth(60,270,distance));
}
export function patchMountainDeathCliff(shader){
 const marker='diffuseColor.rgb *= mix(mix(gc, rc, rockAmt),';
 const s=shader.fragmentShader;
 if(!s.includes(marker)||!s.includes('vec3 ridgeRead=')||!s.includes('vec3 blendAxes=')||!s.includes('vec3 rockN=')||s.includes('float deathCliffMask='))return false;
 shader.fragmentShader=s.replace(marker,`
    vec3 deathFace=cross(dFdx(vTerrainWorld),dFdy(vTerrainWorld));
    float deathLength=length(deathFace);
    float deathFaceY=deathLength>.000001?abs(deathFace.y)/deathLength:rockN.y;
    float deathCliffMask=(1.-smoothstep(.35,.96,mix(rockN.y,deathFaceY,.55)))*smoothstep(.40,.72,vMix.x);
    // Mip-filter the same projected photo, not a second invented pattern.
    // Sample before divergent branches so implicit derivatives remain valid.
    vec3 deathLow=texture2D(uRock,vTerrainWorld.zy*.45,2.0).rgb*blendAxes.x
                 +texture2D(uRock,vTerrainWorld.xz*.45,2.0).rgb*blendAxes.y
                 +texture2D(uRock,vTerrainWorld.xy*.45,2.0).rgb*blendAxes.z;
    if(deathCliffMask>.001){
      // Same source rock RGB, broad weathered colour and altitude tint as
      // the parent. Replace only the high-frequency projected sample: no
      // separate gray band or palette switch across the steepness break.
      vec3 deathMineral=mix(ridgeRead,r2,.4)*(.35+1.2*l2+1.6*l3);
      deathMineral*=mix(vec3(1.04,.99,.94),vec3(.92,.96,1.05),smoothstep(140.,680.,vTerrainWorld.y));
      // Preserve source chromaticity and broad albedo; only strengthen real
      // high-frequency mineral contrast. Distance fades the added contrast.
      float deathLum=dot(ridgeRead,vec3(.2126,.7152,.0722)),deathLowLum=dot(deathLow,vec3(.2126,.7152,.0722));
      float deathDetail=clamp(1.+1.25*(deathLum-deathLowLum)/(deathLowLum+.10),.55,1.55);
      deathMineral*=mix(1.,deathDetail,1.-smoothstep(60.,270.,vTerrainDist));
      rc=mix(rc,deathMineral,deathCliffMask*.94);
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
 material.customProgramCacheKey=()=>key+'|native-death-mineral-v3';
 // Keep the actual changing wet-ground tint shared with the parent.
 material.color=parent.color;
 material.name='Mountain of Death projected mineral rock';
 for(const mesh of meshes)mesh.material=material;
 return {material,meshes:meshes.length,owner};
}
