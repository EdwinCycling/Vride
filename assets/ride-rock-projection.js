// Use the wall's surface axes instead of stretching top-down textures.
export function addSteepRockProjection(material){
 const base=material.onBeforeCompile;
 material.onBeforeCompile=function(s,renderer){
  base.call(this,s,renderer);
  s.vertexShader='varying vec3 vRockWallNormal;\n'+s.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n vRockWallNormal=normalize(mat3(modelMatrix)*normal);');
  s.fragmentShader='varying vec3 vRockWallNormal;\n'+s.fragmentShader.replace(/(vec3 r1\s*=.*?;[^\n]*\n)/, `$1
   vec3 rockN=abs(normalize(vRockWallNormal));
   float cliffBlend=1.-smoothstep(.42,.82,rockN.y);
   vec3 blendAxes=rockN*rockN*rockN;
   blendAxes /= max(.0001,dot(blendAxes,vec3(1.)));
   vec3 ridgeRead=texture2D(uRock,vTerrainWorld.zy*.45).rgb*blendAxes.x
                 +texture2D(uRock,vTerrainWorld.xz*.45).rgb*blendAxes.y
                 +texture2D(uRock,vTerrainWorld.xy*.45).rgb*blendAxes.z;
   r1=mix(r1,ridgeRead*vec3(.87,.91,.96),cliffBlend);
  `);
 };
 material.customProgramCacheKey=()=> 'ride-steep-triplanar-v1';
}
