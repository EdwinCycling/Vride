// Use the wall's surface axes instead of stretching top-down textures.
export function addSteepRockProjection(material,{alpineOnly=false}={}){
 const base=material.onBeforeCompile;
 material.onBeforeCompile=function(s,renderer){
  base.call(this,s,renderer);
  s.vertexShader='varying vec3 vRockWallNormal;\n'+s.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n vRockWallNormal=normalize(mat3(modelMatrix)*normal);');
  s.fragmentShader='varying vec3 vRockWallNormal;\n'+s.fragmentShader.replace(/(vec3 r1\s*=.*?;[^\n]*\n)/, `$1
   vec3 rockN=abs(normalize(vRockWallNormal));
   float cliffBlend=1.-smoothstep(.42,.82,rockN.y);
   cliffBlend *= ${alpineOnly?'smoothstep(720.,900.,vTerrainWorld.y)':'1.'};
   vec3 blendAxes=rockN*rockN*rockN;
   blendAxes /= max(.0001,dot(blendAxes,vec3(1.)));
   vec3 ridgeRead=texture2D(uRock,vTerrainWorld.zy*.45).rgb*blendAxes.x
                 +texture2D(uRock,vTerrainWorld.xz*.45).rgb*blendAxes.y
                 +texture2D(uRock,vTerrainWorld.xy*.45).rgb*blendAxes.z;
   float crosscut=dot(vTerrainWorld.xz,vec2(.047,-.021));
   float ridgeStrata=sin(vTerrainWorld.y*.80+crosscut+.43*sin(crosscut*2.7));
   float scree=dot(ridgeRead,vec3(.21,.72,.07));
   vec3 granite=mix(ridgeRead,vec3(scree)*vec3(.91,.97,1.04),.68);
   granite*=.94+.14*ridgeStrata;
   r1=mix(r1,granite,cliffBlend);
  `);
 };
 material.customProgramCacheKey=()=> alpineOnly?'ride-alpine-terrain-rock-v2':'ride-steep-triplanar-v2';
}
